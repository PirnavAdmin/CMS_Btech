using Dapper;
using Microsoft.Extensions.Options;
using MySqlConnector;

namespace BTech.MultiTenancy;

public sealed record TableMigrationOutcome(
    string TableName,
    long SourceRows,
    long CopiedRows,
    string Status,
    string? ErrorMessage = null);

public sealed record CollegeMigrationReport(
    long CollegeId,
    string CollegeName,
    string TargetDatabase,
    bool DryRun,
    bool Success,
    int TablesProcessed,
    long TotalRowsCopied,
    IReadOnlyList<TableMigrationOutcome> Tables,
    string? ErrorMessage = null);

public sealed class TenantMigrationService
{
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly ITenantProvisioningService _provisioningService;
    private readonly ITenantCatalogService _catalogService;
    private readonly IConfiguration _configuration;
    private readonly MultiTenancySettings _settings;
    private readonly ILogger<TenantMigrationService> _logger;

    private static readonly HashSet<string> MasterOnlyOrSkipTables = new(StringComparer.OrdinalIgnoreCase)
    {
        "__efmigrationshistory",
        "organizations",
        "organization_subscriptions",
        "subscription_payments",
        "demo_requests"
    };

    private static readonly HashSet<string> GlobalSystemSeedTables = new(StringComparer.OrdinalIgnoreCase)
    {
        "permission_modules",
        "academic_levels",
        "semesters",
        "exam_types",
        "country_codes"
    };

    public TenantMigrationService(
        IMasterConnectionFactory masterFactory,
        ITenantProvisioningService provisioningService,
        ITenantCatalogService catalogService,
        IConfiguration configuration,
        IOptions<MultiTenancySettings> settings,
        ILogger<TenantMigrationService> logger)
    {
        _masterFactory = masterFactory;
        _provisioningService = provisioningService;
        _catalogService = catalogService;
        _configuration = configuration;
        _settings = settings.Value;
        _logger = logger;
    }

    public async Task<IReadOnlyList<CollegeMigrationReport>> MigrateAsync(
        long? collegeId,
        bool allColleges,
        bool dryRun,
        CancellationToken cancellationToken = default)
    {
        var sourceConnStr = _configuration.GetConnectionString("MigrationSourceConnection")
            ?? throw new InvalidOperationException("ConnectionStrings:MigrationSourceConnection is required as migration source.");
        var sourceDb = new MySqlConnectionStringBuilder(sourceConnStr).Database;

        await using var sourceConn = new MySqlConnection(sourceConnStr);
        await sourceConn.OpenAsync(cancellationToken);

        var targetColleges = await LoadSourceCollegesAsync(sourceConn, collegeId, allColleges, cancellationToken);
        var reports = new List<CollegeMigrationReport>();

        foreach (var college in targetColleges)
        {
            var report = await MigrateSingleCollegeAsync(sourceConn, sourceDb, college, dryRun, cancellationToken);
            reports.Add(report);
        }

        return reports;
    }

    private async Task<CollegeMigrationReport> MigrateSingleCollegeAsync(
        MySqlConnection sourceConn,
        string sourceDb,
        SourceCollegeRow college,
        bool dryRun,
        CancellationToken cancellationToken)
    {
        var targetDb = $"{_settings.TenantDatabasePrefix}{college.CollegeId}";
        var outcomes = new List<TableMigrationOutcome>();
        long totalCopied = 0;

        try
        {
            if (!dryRun)
            {
                var prov = await _provisioningService.ProvisionTenantAsync(
                    college.CollegeId,
                    college.CollegeName,
                    college.CollegeCode,
                    college.OrganizationId,
                    "migration-cli",
                    cancellationToken);

                if (!prov.Success)
                {
                    return new CollegeMigrationReport(
                        college.CollegeId, college.CollegeName, targetDb, dryRun, false, 0, 0, outcomes, prov.ErrorMessage);
                }
            }

            var tables = await GetOrderedTablesAsync(sourceConn, sourceDb, cancellationToken);
            var fkMap = await LoadForeignKeysAsync(sourceConn, sourceDb, cancellationToken);
            var collegeIdTables = await LoadTablesWithColumnAsync(sourceConn, sourceDb, "college_id", cancellationToken);
            var userIdTables = await LoadTablesWithColumnAsync(sourceConn, sourceDb, "user_id", cancellationToken);

            await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);
            MySqlConnection? targetConn = null;
            List<TriggerDefinition>? suspendedTriggers = null;
            if (!dryRun)
            {
                targetConn = new MySqlConnection(_masterFactory.BuildDatabaseConnectionString(targetDb));
                await targetConn.OpenAsync(cancellationToken);
                await targetConn.ExecuteAsync("SET FOREIGN_KEY_CHECKS = 0;");
                suspendedTriggers = await SuspendTargetTriggersAsync(targetConn, targetDb, cancellationToken);
            }

            try
            {
                foreach (var table in tables)
                {
                    if (MasterOnlyOrSkipTables.Contains(table))
                    {
                        continue;
                    }

                    var filterClause = BuildCollegeFilterClause(table, sourceDb, college.CollegeId, collegeIdTables, userIdTables, fkMap);
                    var countSql = $"SELECT COUNT(*) FROM `{sourceDb}`.`{table}` t {filterClause.JoinSql} WHERE {filterClause.WhereSql};";
                    var sourceRows = await sourceConn.ExecuteScalarAsync<long>(
                        new CommandDefinition(countSql, new { CollegeId = college.CollegeId }, cancellationToken: cancellationToken));

                    if (dryRun)
                    {
                        outcomes.Add(new TableMigrationOutcome(table, sourceRows, sourceRows, "DRY_RUN"));
                        totalCopied += sourceRows;
                        continue;
                    }

                    if (sourceRows == 0 || GlobalSystemSeedTables.Contains(table))
                    {
                        outcomes.Add(new TableMigrationOutcome(table, sourceRows, 0, "SKIPPED_EMPTY_OR_SEED"));
                        continue;
                    }

                    var columns = (await targetConn!.QueryAsync<string>(
                        new CommandDefinition(
                            """
                            SELECT column_name
                            FROM information_schema.columns
                            WHERE table_schema = @TargetDb AND table_name = @TableName
                              AND extra NOT LIKE '%VIRTUAL GENERATED%'
                              AND extra NOT LIKE '%STORED GENERATED%'
                            ORDER BY ordinal_position;
                            """,
                            new { TargetDb = targetDb, TableName = table },
                            cancellationToken: cancellationToken))).ToList();

                    if (columns.Count == 0)
                    {
                        outcomes.Add(new TableMigrationOutcome(table, sourceRows, 0, "SKIPPED_NO_TARGET"));
                        continue;
                    }

                    var colList = string.Join(", ", columns.Select(c => $"`{c}`"));
                    var selectColList = string.Join(", ", columns.Select(c => $"t.`{c}`"));
                    var insertSql = $"""
                        INSERT IGNORE INTO `{targetDb}`.`{table}` ({colList})
                        SELECT {selectColList}
                        FROM `{sourceDb}`.`{table}` t
                        {filterClause.JoinSql}
                        WHERE {filterClause.WhereSql};
                        """;

                    var copied = await targetConn.ExecuteAsync(
                        new CommandDefinition(insertSql, new { CollegeId = college.CollegeId }, commandTimeout: 300, cancellationToken: cancellationToken));

                    totalCopied += copied;
                    outcomes.Add(new TableMigrationOutcome(table, sourceRows, copied, "COPIED"));

                    await masterConn.ExecuteAsync(
                        new CommandDefinition(
                            """
                            INSERT INTO tenant_migration_history
                                (college_id, source_database, target_database, table_name, source_rows, copied_rows, status, migrated_at)
                            VALUES
                                (@CollegeId, @SourceDb, @TargetDb, @TableName, @SourceRows, @CopiedRows, 'COPIED', UTC_TIMESTAMP());
                            """,
                            new
                            {
                                CollegeId = college.CollegeId,
                                SourceDb = sourceDb,
                                TargetDb = targetDb,
                                TableName = table,
                                SourceRows = sourceRows,
                                CopiedRows = copied
                            },
                            cancellationToken: cancellationToken));
                }

                if (!dryRun)
                {
                    await SyncTenantDirectoryAndSeatsAsync(targetConn!, masterConn, college, cancellationToken);
                    await masterConn.ExecuteAsync(
                        new CommandDefinition(
                            "UPDATE tenants SET last_migrated_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP() WHERE college_id = @CollegeId;",
                            new { college.CollegeId },
                            cancellationToken: cancellationToken));
                    _catalogService.InvalidateTenantCache(college.CollegeId);
                }
            }
            finally
            {
                if (targetConn is not null)
                {
                    if (suspendedTriggers is { Count: > 0 })
                    {
                        await RestoreTargetTriggersAsync(targetConn, targetDb, suspendedTriggers);
                    }
                    await targetConn.ExecuteAsync("SET FOREIGN_KEY_CHECKS = 1;");
                    await targetConn.DisposeAsync();
                }
            }

            return new CollegeMigrationReport(
                college.CollegeId,
                college.CollegeName,
                targetDb,
                dryRun,
                true,
                outcomes.Count,
                totalCopied,
                outcomes);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Migration failed for college {CollegeId}.", college.CollegeId);
            return new CollegeMigrationReport(
                college.CollegeId,
                college.CollegeName,
                targetDb,
                dryRun,
                false,
                outcomes.Count,
                totalCopied,
                outcomes,
                ex.Message);
        }
    }

    private static async Task SyncTenantDirectoryAndSeatsAsync(
        MySqlConnection tenantConn,
        MySqlConnection masterConn,
        SourceCollegeRow college,
        CancellationToken cancellationToken)
    {
        var users = await tenantConn.QueryAsync<MigratedUserRow>(
            new CommandDefinition(
                """
                SELECT
                    u.user_id AS UserId,
                    u.email AS Email,
                    u.employee_user_id AS EmployeeUserId,
                    u.mobile AS Mobile,
                    u.status AS Status,
                    u.deleted_at AS DeletedAt,
                    (
                        SELECT r.role_code
                        FROM user_roles ur
                        INNER JOIN roles r ON r.role_id = ur.role_id
                        WHERE ur.user_id = u.user_id AND ur.status = 1 AND ur.removed_at IS NULL
                        ORDER BY ur.user_role_id
                        LIMIT 1
                    ) AS PrimaryRole
                FROM users u
                WHERE u.college_id = @CollegeId;
                """,
                new { college.CollegeId },
                cancellationToken: cancellationToken));

        foreach (var u in users)
        {
            if (string.Equals(BTech.Services.CanonicalRoleCode.Normalize(u.PrimaryRole ?? string.Empty), "SUPER_ADMIN", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var isActive = u.Status == 1 && u.DeletedAt is null;
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    """
                    INSERT INTO user_tenant_directory
                        (college_id, tenant_user_id, email, employee_user_id, mobile, primary_role, is_active, created_at, updated_at)
                    VALUES
                        (@CollegeId, @UserId, @Email, @EmployeeUserId, @Mobile, @PrimaryRole, @IsActive, UTC_TIMESTAMP(), UTC_TIMESTAMP())
                    ON DUPLICATE KEY UPDATE
                        email = VALUES(email),
                        employee_user_id = VALUES(employee_user_id),
                        mobile = VALUES(mobile),
                        primary_role = VALUES(primary_role),
                        is_active = VALUES(is_active),
                        updated_at = UTC_TIMESTAMP();
                    """,
                    new
                    {
                        college.CollegeId,
                        u.UserId,
                        u.Email,
                        u.EmployeeUserId,
                        u.Mobile,
                        u.PrimaryRole,
                        IsActive = isActive ? 1 : 0
                    },
                    cancellationToken: cancellationToken));

            if (college.OrganizationId.HasValue && isActive)
            {
                await masterConn.ExecuteAsync(
                    new CommandDefinition(
                        """
                        INSERT IGNORE INTO organization_user_seats
                            (organization_id, college_id, tenant_user_id, email, is_active, allocated_at)
                        VALUES
                            (@OrgId, @CollegeId, @UserId, @Email, 1, UTC_TIMESTAMP());
                        """,
                        new { OrgId = college.OrganizationId.Value, college.CollegeId, u.UserId, u.Email },
                        cancellationToken: cancellationToken));
            }
        }
    }

    private static (string JoinSql, string WhereSql) BuildCollegeFilterClause(
        string table,
        string sourceDb,
        long collegeId,
        HashSet<string> collegeIdTables,
        HashSet<string> userIdTables,
        Dictionary<string, List<ForeignKeyEdge>> fkMap)
    {
        if (string.Equals(table, "roles", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(table, "role_permissions", StringComparison.OrdinalIgnoreCase))
        {
            return (string.Empty, "(t.college_id IS NULL OR t.college_id = @CollegeId)");
        }

        if (collegeIdTables.Contains(table))
        {
            return (string.Empty, "t.college_id = @CollegeId");
        }

        if (userIdTables.Contains(table))
        {
            return ($"INNER JOIN `{sourceDb}`.`users` u_filter ON u_filter.user_id = t.user_id", "u_filter.college_id = @CollegeId");
        }

        if (fkMap.TryGetValue(table, out var edges))
        {
            foreach (var edge in edges)
            {
                if (collegeIdTables.Contains(edge.ReferencedTable))
                {
                    return (
                        $"INNER JOIN `{sourceDb}`.`{edge.ReferencedTable}` p_filter ON p_filter.`{edge.ReferencedColumn}` = t.`{edge.Column}`",
                        "p_filter.college_id = @CollegeId");
                }
                if (userIdTables.Contains(edge.ReferencedTable))
                {
                    return (
                        $"INNER JOIN `{sourceDb}`.`{edge.ReferencedTable}` p_filter ON p_filter.`{edge.ReferencedColumn}` = t.`{edge.Column}` INNER JOIN `{sourceDb}`.`users` u_filter ON u_filter.user_id = p_filter.user_id",
                        "u_filter.college_id = @CollegeId");
                }
            }
        }

        // Lookup / reference tables with no college_id or college-scoped FK
        return (string.Empty, "1 = 1");
    }

    private static async Task<List<SourceCollegeRow>> LoadSourceCollegesAsync(
        MySqlConnection sourceConn,
        long? collegeId,
        bool allColleges,
        CancellationToken ct)
    {
        if (collegeId.HasValue)
        {
            var single = await sourceConn.QueryFirstOrDefaultAsync<SourceCollegeRow>(
                new CommandDefinition(
                    "SELECT college_id AS CollegeId, NULL AS OrganizationId, college_name AS CollegeName, college_code AS CollegeCode FROM colleges WHERE college_id = @CollegeId LIMIT 1;",
                    new { CollegeId = collegeId.Value },
                    cancellationToken: ct));
            return single is null ? new List<SourceCollegeRow>() : new List<SourceCollegeRow> { single };
        }

        if (!allColleges)
        {
            return new List<SourceCollegeRow>();
        }

        return (await sourceConn.QueryAsync<SourceCollegeRow>(
            new CommandDefinition(
                "SELECT college_id AS CollegeId, NULL AS OrganizationId, college_name AS CollegeName, college_code AS CollegeCode FROM colleges WHERE deleted_at IS NULL ORDER BY college_id;",
                cancellationToken: ct))).ToList();
    }

    private static async Task<List<string>> GetOrderedTablesAsync(MySqlConnection conn, string schema, CancellationToken ct)
    {
        return (await conn.QueryAsync<string>(
            new CommandDefinition(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = @Schema AND table_type = 'BASE TABLE'
                ORDER BY table_name;
                """,
                new { Schema = schema },
                cancellationToken: ct))).ToList();
    }

    private static async Task<HashSet<string>> LoadTablesWithColumnAsync(MySqlConnection conn, string schema, string column, CancellationToken ct)
    {
        var rows = await conn.QueryAsync<string>(
            new CommandDefinition(
                """
                SELECT DISTINCT table_name
                FROM information_schema.columns
                WHERE table_schema = @Schema AND column_name = @Column;
                """,
                new { Schema = schema, Column = column },
                cancellationToken: ct));
        return rows.ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private static async Task<Dictionary<string, List<ForeignKeyEdge>>> LoadForeignKeysAsync(MySqlConnection conn, string schema, CancellationToken ct)
    {
        var rows = await conn.QueryAsync<ForeignKeyEdge>(
            new CommandDefinition(
                """
                SELECT
                    table_name AS TableName,
                    column_name AS `Column`,
                    referenced_table_name AS ReferencedTable,
                    referenced_column_name AS ReferencedColumn
                FROM information_schema.key_column_usage
                WHERE table_schema = @Schema
                  AND referenced_table_name IS NOT NULL;
                """,
                new { Schema = schema },
                cancellationToken: ct));

        return rows.GroupBy(r => r.TableName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);
    }

    private sealed class SourceCollegeRow
    {
        public long CollegeId { get; set; }
        public long? OrganizationId { get; set; }
        public string CollegeName { get; set; } = string.Empty;
        public string? CollegeCode { get; set; }
    }

    private sealed class MigratedUserRow
    {
        public long UserId { get; set; }
        public string? Email { get; set; }
        public string? EmployeeUserId { get; set; }
        public string? Mobile { get; set; }
        public int Status { get; set; }
        public DateTime? DeletedAt { get; set; }
        public string? PrimaryRole { get; set; }
    }

    private static async Task<List<TriggerDefinition>> SuspendTargetTriggersAsync(
        MySqlConnection targetConn,
        string targetDb,
        CancellationToken ct)
    {
        var triggers = (await targetConn.QueryAsync<TriggerDefinition>(
            new CommandDefinition(
                """
                SELECT
                    TRIGGER_NAME AS TriggerName,
                    ACTION_TIMING AS ActionTiming,
                    EVENT_MANIPULATION AS EventManipulation,
                    EVENT_OBJECT_TABLE AS EventObjectTable,
                    ACTION_STATEMENT AS ActionStatement
                FROM information_schema.TRIGGERS
                WHERE TRIGGER_SCHEMA = @TargetDb;
                """,
                new { TargetDb = targetDb },
                cancellationToken: ct))).ToList();

        foreach (var t in triggers)
        {
            await targetConn.ExecuteAsync(
                new CommandDefinition($"DROP TRIGGER IF EXISTS `{targetDb}`.`{t.TriggerName}`;", cancellationToken: ct));
        }

        return triggers;
    }

    private static async Task RestoreTargetTriggersAsync(
        MySqlConnection targetConn,
        string targetDb,
        IEnumerable<TriggerDefinition> triggers)
    {
        foreach (var t in triggers)
        {
            var sql = $"CREATE TRIGGER `{targetDb}`.`{t.TriggerName}` {t.ActionTiming} {t.EventManipulation} ON `{targetDb}`.`{t.EventObjectTable}` FOR EACH ROW {t.ActionStatement}";
            await targetConn.ExecuteAsync(sql);
        }
    }

    private sealed class TriggerDefinition
    {
        public string TriggerName { get; set; } = string.Empty;
        public string ActionTiming { get; set; } = string.Empty;
        public string EventManipulation { get; set; } = string.Empty;
        public string EventObjectTable { get; set; } = string.Empty;
        public string ActionStatement { get; set; } = string.Empty;
    }

    private sealed class ForeignKeyEdge
    {
        public string TableName { get; set; } = string.Empty;
        public string Column { get; set; } = string.Empty;
        public string ReferencedTable { get; set; } = string.Empty;
        public string ReferencedColumn { get; set; } = string.Empty;
    }
}
