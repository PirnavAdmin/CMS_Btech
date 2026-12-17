using Dapper;
using MySqlConnector;

namespace BTech.MultiTenancy;

public sealed partial class TenantSchemaDeploymentService
{
    private sealed class TenantHistoryRow
    {
        public string ScriptName { get; set; } = "";
        public string Checksum { get; set; } = "";
        public string Status { get; set; } = "";
    }

    private sealed class SchemaTableRow { public string Name { get; set; } = ""; public string Engine { get; set; } = ""; }
    private sealed class SchemaColumnRow { public string TableName { get; set; } = ""; public string Name { get; set; } = ""; public string ColumnType { get; set; } = ""; public string IsNullable { get; set; } = ""; public string Extra { get; set; } = ""; }
    private sealed class SchemaIndexRow { public string TableName { get; set; } = ""; public string Name { get; set; } = ""; public int NonUnique { get; set; } public int SeqInIndex { get; set; } public string ColumnName { get; set; } = ""; }
    private sealed class SchemaForeignKeyRow { public string TableName { get; set; } = ""; public string Name { get; set; } = ""; public string ColumnName { get; set; } = ""; public string ReferencedTable { get; set; } = ""; public string ReferencedColumn { get; set; } = ""; public int OrdinalPosition { get; set; } }

    public async Task<SingleTenantSchemaDeploymentResult> DeploySingleTenantAsync(
        long collegeId,
        IReadOnlyList<string> scriptPaths,
        bool dryRun,
        CancellationToken cancellationToken = default)
    {
        if (collegeId <= 0) throw new ArgumentException("A positive college ID is required.");
        var scripts = SingleTenantSchemaDeploymentRules.ResolveScripts(scriptPaths, _environment.ContentRootPath);
        await using var masterConnection = await _masterFactory.OpenConnectionAsync(cancellationToken);
        if (!string.Equals(masterConnection.Database, _settings.MasterDatabase, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("The catalog connection is not connected to the configured master database.");

        var tenant = await ReadTenantAsync(masterConnection, collegeId, cancellationToken);
        SingleTenantSchemaDeploymentRules.ValidateTenantTarget(
            tenant, collegeId, _settings.TenantDatabasePrefix, _settings.MasterDatabase);
        var databaseName = tenant!.DatabaseName;

        var history = await ReadHistoryAsync(masterConnection, collegeId, scripts, cancellationToken);
        var plan = BuildPlan(scripts, history, dryRun);
        if (plan.Any(script => script.ChecksumConflict))
            return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, dryRun, false, plan,
                "A migration filename already has a different checksum in tenant_schema_history. No scripts were executed.");
        if (dryRun)
        {
            var dryRunConnectionBuilder = new MySqlConnectionStringBuilder(
                _masterFactory.BuildDatabaseConnectionString(databaseName, tenant.DatabaseHost, tenant.DatabasePort));
            await using var dryRunConnection = new MySqlConnection(dryRunConnectionBuilder.ConnectionString);
            await dryRunConnection.OpenAsync(cancellationToken);
            await VerifyCurrentDatabaseAsync(dryRunConnection, databaseName, cancellationToken);
            foreach (var script in scripts)
            {
                var tableNames = SingleTenantSchemaDeploymentRules.GetMigrationSchemaTableNames(script.ScriptName);
                if (tableNames.Count == 0) continue;
                var schema = await ReadMigrationSchemaAsync(dryRunConnection, tableNames, cancellationToken);
                var previouslyApplied = plan.Single(item => item.ScriptName.Equals(script.ScriptName, StringComparison.OrdinalIgnoreCase)).PreviouslyApplied;
                var errors = SingleTenantSchemaDeploymentRules.ValidateMigrationSchema(script.ScriptName, schema, previouslyApplied);
                if (errors.Count > 0)
                    return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, true, false, plan,
                        $"Read-only schema preflight failed for {script.ScriptName}. {string.Join(" ", errors)}");
            }
            return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, true, true, plan);
        }

        var lockName = $"tenant_schema_deploy_{collegeId}";
        var lockAcquired = await masterConnection.ExecuteScalarAsync<int?>(new CommandDefinition(
            "SELECT GET_LOCK(@lockName, 0);", new { lockName }, cancellationToken: cancellationToken));
        if (lockAcquired != 1)
            return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, false, false, plan,
                "Another single-tenant schema deployment holds the deployment lock.");

        try
        {
            // Recheck after taking the per-college lock so a competing deployment cannot race history checks.
            var currentTenant = await ReadTenantAsync(masterConnection, collegeId, cancellationToken);
            SingleTenantSchemaDeploymentRules.ValidateTenantTarget(
                currentTenant, collegeId, _settings.TenantDatabasePrefix, _settings.MasterDatabase);
            if (!string.Equals(currentTenant!.DatabaseName, databaseName, StringComparison.Ordinal))
                throw new InvalidOperationException("The tenant database changed in the master catalog during deployment preflight.");
            history = await ReadHistoryAsync(masterConnection, collegeId, scripts, cancellationToken);
            plan = BuildPlan(scripts, history, dryRun: false);
            if (plan.Any(script => script.ChecksumConflict))
                return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, false, false, plan,
                    "A migration filename has a conflicting checksum. No scripts were executed.");

            var connectionBuilder = new MySqlConnectionStringBuilder(
                _masterFactory.BuildDatabaseConnectionString(databaseName, currentTenant.DatabaseHost, currentTenant.DatabasePort))
            {
                AllowUserVariables = true
            };
            await using var tenantConnection = new MySqlConnection(connectionBuilder.ConnectionString);
            await tenantConnection.OpenAsync(cancellationToken);
            await VerifyCurrentDatabaseAsync(tenantConnection, databaseName, cancellationToken);
            var outcomes = plan.ToList();

            // MySQL DDL commits implicitly. Preflight every selected known schema before executing
            // any script so an incompatible later migration cannot be discovered after earlier DDL.
            for (var index = 0; index < scripts.Count; index++)
            {
                var tableNames = SingleTenantSchemaDeploymentRules.GetMigrationSchemaTableNames(scripts[index].ScriptName);
                if (tableNames.Count == 0) continue;
                var schema = await ReadMigrationSchemaAsync(tenantConnection, tableNames, cancellationToken);
                var requireAll = outcomes[index].PreviouslyApplied;
                var errors = SingleTenantSchemaDeploymentRules.ValidateMigrationSchema(scripts[index].ScriptName, schema, requireAll);
                if (errors.Count > 0)
                    return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, false, false, outcomes,
                        $"Schema preflight failed for {scripts[index].ScriptName}; no migration scripts were executed. {string.Join(" ", errors)}");
            }

            for (var index = 0; index < scripts.Count; index++)
            {
                if (outcomes[index].PreviouslyApplied)
                {
                    outcomes[index] = outcomes[index] with { Action = "ALREADY_APPLIED" };
                    continue;
                }

                var script = scripts[index];
                try
                {
                    var expectedBatches = SqlScriptExecutor.SplitBatches(script.Content, stripDatabaseSwitch: true).Count;
                    var executedBatches = await SqlScriptExecutor.ExecuteScriptAsync(
                        tenantConnection, script.Content, stripDatabaseSwitch: true, cancellationToken);
                    if (expectedBatches == 0 || executedBatches != expectedBatches)
                        throw new InvalidOperationException("Not all migration statements were executed.");

                    await VerifyCurrentDatabaseAsync(tenantConnection, databaseName, cancellationToken);
                    var expectedTables = SingleTenantSchemaDeploymentRules.GetMigrationSchemaTableNames(script.ScriptName);
                    if (expectedTables.Count > 0)
                    {
                        var schema = await ReadMigrationSchemaAsync(tenantConnection, expectedTables, cancellationToken);
                        var errors = SingleTenantSchemaDeploymentRules.ValidateMigrationSchema(script.ScriptName, schema, requireAllTables: true);
                        if (errors.Count > 0)
                            throw new InvalidOperationException($"Postflight schema verification failed: {string.Join(" ", errors)} No APPLIED history was recorded; inspect the partial DDL and repair manually.");
                    }
                    await masterConnection.ExecuteAsync(new CommandDefinition(
                        """
                        INSERT INTO tenant_schema_history
                            (college_id, database_name, script_name, checksum, status, applied_at)
                        VALUES (@collegeId, @databaseName, @scriptName, @checksum, 'APPLIED', UTC_TIMESTAMP());
                        """, new
                        {
                            collegeId,
                            databaseName,
                            scriptName = script.ScriptName,
                            checksum = script.Checksum
                        }, cancellationToken: cancellationToken));
                    outcomes[index] = outcomes[index] with { Action = "APPLIED" };
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex,
                        "Single-tenant schema script failed. CollegeId={CollegeId}, Database={DatabaseName}, Script={ScriptName}",
                        collegeId, databaseName, script.ScriptName);
                    outcomes[index] = outcomes[index] with { Action = "FAILED" };
                    return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, false, false, outcomes,
                        $"Script {script.ScriptName} failed; APPLIED was not recorded for that script. {ex.Message}");
                }
            }

            return new SingleTenantSchemaDeploymentResult(collegeId, databaseName, false, true, outcomes);
        }
        finally
        {
            await masterConnection.ExecuteScalarAsync<int?>(new CommandDefinition(
                "SELECT RELEASE_LOCK(@lockName);", new { lockName }, cancellationToken: CancellationToken.None));
        }
    }

    private static Task<TenantInfo?> ReadTenantAsync(MySqlConnection masterConnection, long collegeId, CancellationToken cancellationToken) =>
        masterConnection.QuerySingleOrDefaultAsync<TenantInfo>(new CommandDefinition(
            """
            SELECT tenant_id TenantId, college_id CollegeId, organization_id OrganizationId,
                   college_name CollegeName, college_code CollegeCode, database_name DatabaseName,
                   database_host DatabaseHost, database_port DatabasePort, status Status,
                   schema_version SchemaVersion, provisioned_at ProvisionedAt, last_migrated_at LastMigratedAt
            FROM tenants
            WHERE college_id=@collegeId
            LIMIT 1;
            """, new { collegeId }, cancellationToken: cancellationToken));

    private static async Task VerifyCurrentDatabaseAsync(MySqlConnection connection, string expectedDatabase, CancellationToken cancellationToken)
    {
        var actualDatabase = await connection.ExecuteScalarAsync<string>(new CommandDefinition(
            "SELECT DATABASE();", cancellationToken: cancellationToken));
        if (!string.Equals(actualDatabase, expectedDatabase, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("The tenant connection database changed during migration execution.");
    }

    private static async Task<IReadOnlyList<MigrationSchemaTable>> ReadMigrationSchemaAsync(
        MySqlConnection connection, IReadOnlyList<string> tableNames, CancellationToken cancellationToken)
    {
        var tables = (await connection.QueryAsync<SchemaTableRow>(new CommandDefinition(
            "SELECT TABLE_NAME Name, ENGINE Engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME IN @tableNames;",
            new { tableNames }, cancellationToken: cancellationToken))).ToDictionary(row => row.Name, StringComparer.OrdinalIgnoreCase);
        if (tables.Count == 0) return Array.Empty<MigrationSchemaTable>();

        var columns = await connection.QueryAsync<SchemaColumnRow>(new CommandDefinition(
            "SELECT TABLE_NAME TableName, COLUMN_NAME Name, COLUMN_TYPE ColumnType, IS_NULLABLE IsNullable, EXTRA Extra FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN @tableNames;",
            new { tableNames }, cancellationToken: cancellationToken));
        var indexes = await connection.QueryAsync<SchemaIndexRow>(new CommandDefinition(
            "SELECT TABLE_NAME TableName, INDEX_NAME Name, NON_UNIQUE NonUnique, SEQ_IN_INDEX SeqInIndex, COLUMN_NAME ColumnName FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN @tableNames ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;",
            new { tableNames }, cancellationToken: cancellationToken));
        var foreignKeys = await connection.QueryAsync<SchemaForeignKeyRow>(new CommandDefinition(
            "SELECT TABLE_NAME TableName, CONSTRAINT_NAME Name, COLUMN_NAME ColumnName, REFERENCED_TABLE_NAME ReferencedTable, REFERENCED_COLUMN_NAME ReferencedColumn, ORDINAL_POSITION OrdinalPosition FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN @tableNames AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION;",
            new { tableNames }, cancellationToken: cancellationToken));

        return tables.Values.Select(table => new MigrationSchemaTable(
            table.Name,
            table.Engine,
            columns.Where(row => row.TableName.Equals(table.Name, StringComparison.OrdinalIgnoreCase))
                .Select(row => new MigrationSchemaColumn(row.Name, row.ColumnType, row.IsNullable.Equals("YES", StringComparison.OrdinalIgnoreCase), row.Extra.Contains("auto_increment", StringComparison.OrdinalIgnoreCase))).ToArray(),
            indexes.Where(row => row.TableName.Equals(table.Name, StringComparison.OrdinalIgnoreCase))
                .GroupBy(row => row.Name, StringComparer.OrdinalIgnoreCase)
                .Select(group => new MigrationSchemaIndex(group.Key, group.First().NonUnique != 0, group.OrderBy(row => row.SeqInIndex).Select(row => row.ColumnName).ToArray())).ToArray(),
            foreignKeys.Where(row => row.TableName.Equals(table.Name, StringComparison.OrdinalIgnoreCase))
                .GroupBy(row => row.Name, StringComparer.OrdinalIgnoreCase)
                .Select(group => new MigrationSchemaForeignKey(group.Key, group.OrderBy(row => row.OrdinalPosition).Select(row => row.ColumnName).ToArray(), group.First().ReferencedTable, group.OrderBy(row => row.OrdinalPosition).Select(row => row.ReferencedColumn).ToArray())).ToArray()))
            .ToArray();
    }

    private static async Task<IReadOnlyDictionary<string, IReadOnlyList<TenantMigrationHistoryEntry>>> ReadHistoryAsync(
        MySqlConnection masterConnection,
        long collegeId,
        IReadOnlyList<TenantMigrationScript> scripts,
        CancellationToken cancellationToken)
    {
        var names = scripts.Select(script => script.ScriptName).ToArray();
        var rows = await masterConnection.QueryAsync<TenantHistoryRow>(new CommandDefinition(
            """
            SELECT script_name ScriptName, checksum Checksum, status Status
            FROM tenant_schema_history
            WHERE college_id=@collegeId AND script_name IN @names;
            """, new { collegeId, names }, cancellationToken: cancellationToken));

        return rows.GroupBy(row => row.ScriptName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(
                group => group.Key,
                group => (IReadOnlyList<TenantMigrationHistoryEntry>)group
                    .Select(row => new TenantMigrationHistoryEntry(row.Checksum, row.Status)).ToArray(),
                StringComparer.OrdinalIgnoreCase);
    }

    private static List<TenantMigrationScriptPlan> BuildPlan(
        IReadOnlyList<TenantMigrationScript> scripts,
        IReadOnlyDictionary<string, IReadOnlyList<TenantMigrationHistoryEntry>> history,
        bool dryRun) => scripts.Select(script => SingleTenantSchemaDeploymentRules.BuildScriptPlan(
            script.ScriptName,
            script.Checksum,
            history.TryGetValue(script.ScriptName, out var entries) ? entries : Array.Empty<TenantMigrationHistoryEntry>(),
            dryRun)).ToList();
}
