using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace BTech.MultiTenancy;

public sealed record SingleTenantSchemaDeployArguments(long CollegeId, IReadOnlyList<string> ScriptPaths, bool DryRun);

public sealed record TenantMigrationScript(string Path, string ScriptName, string Content, string Checksum);

public sealed record TenantMigrationHistoryEntry(string Checksum, string Status);

public sealed record MigrationSchemaColumn(string Name, string ColumnType, bool Nullable, bool AutoIncrement = false);
public sealed record MigrationSchemaIndex(string Name, bool NonUnique, IReadOnlyList<string> Columns);
public sealed record MigrationSchemaForeignKey(
    string Name, IReadOnlyList<string> Columns, string ReferencedTable, IReadOnlyList<string> ReferencedColumns);
public sealed record MigrationSchemaTable(
    string Name,
    string Engine,
    IReadOnlyList<MigrationSchemaColumn> Columns,
    IReadOnlyList<MigrationSchemaIndex> Indexes,
    IReadOnlyList<MigrationSchemaForeignKey> ForeignKeys);

public sealed record TenantMigrationScriptPlan(
    string ScriptName,
    string Checksum,
    bool PreviouslyApplied,
    bool ChecksumConflict,
    IReadOnlyList<string> ConflictingChecksums,
    string Action);

public sealed record SingleTenantSchemaDeploymentResult(
    long CollegeId,
    string DatabaseName,
    bool DryRun,
    bool Success,
    IReadOnlyList<TenantMigrationScriptPlan> Scripts,
    string? ErrorMessage = null);

public static class SingleTenantSchemaDeploymentRules
{
    private sealed record TableContract(
        string Name,
        string[] Columns,
        (string Name, bool NonUnique, string[] Columns)[] Indexes,
        (string Name, string[] Columns, string ReferencedTable, string[] ReferencedColumns)[] ForeignKeys);

    private static readonly IReadOnlyDictionary<string, TableContract[]> AccountantMigrationContracts =
        new Dictionary<string, TableContract[]>(StringComparer.OrdinalIgnoreCase)
        {
            ["20261216_CreateFeeRefundRequests.sql"] = new[]
            {
                Table("fee_refund_requests", "refund_request_id:bigint", "college_id:bigint", "refund_request_code:varchar(80)", "payment_id:bigint", "requested_amount:decimal(12,2)", "reason:varchar(500)", "status:varchar(24)", "created_at:datetime", "created_by:bigint", "updated_at:datetime?", "updated_by:bigint?",
                    Idx("PRIMARY", false, "refund_request_id"), Idx("uq_fee_refund_request_college_code", false, "college_id", "refund_request_code"), Idx("uq_fee_refund_request_college_id", false, "college_id", "refund_request_id"), Idx("ix_fee_refund_request_college_status_date", true, "college_id", "status", "created_at", "refund_request_id"), Idx("ix_fee_refund_request_college_payment", true, "college_id", "payment_id", "refund_request_id"), Fk("fk_fee_refund_request_payment", "payment_id", "fee_payments", "payment_id")),
                Table("fee_refund_request_history", "refund_request_history_id:bigint", "college_id:bigint", "refund_request_id:bigint", "from_status:varchar(24)?", "to_status:varchar(24)", "action:varchar(40)", "note:varchar(500)?", "created_at:datetime", "created_by:bigint",
                    Idx("PRIMARY", false, "refund_request_history_id"), Idx("ix_fee_refund_history_college_request", true, "college_id", "refund_request_id", "refund_request_history_id"), Fk("fk_fee_refund_history_request", new[] { "college_id", "refund_request_id" }, "fee_refund_requests", "college_id", "refund_request_id"))
            },
            ["20261216_CreateAccountantExpenseFoundation.sql"] = new[]
            {
                Table("finance_vendors", "vendor_id:bigint", "college_id:bigint", "vendor_code:varchar(40)", "vendor_name:varchar(200)", "contact_name:varchar(150)?", "email:varchar(254)?", "phone:varchar(40)?", "address:varchar(500)?", "status:varchar(12)", "created_by:bigint", "created_at:datetime", "updated_by:bigint?", "updated_at:datetime?",
                    Idx("PRIMARY", false, "vendor_id"), Idx("uq_finance_vendor_college_code", false, "college_id", "vendor_code"), Idx("uq_finance_vendor_college_id", false, "college_id", "vendor_id"), Idx("ix_finance_vendor_college_status_name", true, "college_id", "status", "vendor_name"), Fk("fk_finance_vendor_college", "college_id", "colleges", "college_id")),
                Table("expense_requests", "expense_request_id:bigint", "college_id:bigint", "request_code:varchar(40)", "category:varchar(100)", "description:varchar(1000)", "amount:decimal(12,2)", "vendor_id:bigint?", "status:varchar(24)", "created_by:bigint", "created_at:datetime",
                    Idx("PRIMARY", false, "expense_request_id"), Idx("uq_expense_request_college_code", false, "college_id", "request_code"), Idx("uq_expense_request_college_id", false, "college_id", "expense_request_id"), Idx("ix_expense_request_college_status_date", true, "college_id", "status", "created_at", "expense_request_id"), Idx("ix_expense_request_college_vendor", true, "college_id", "vendor_id"), Fk("fk_expense_request_college", "college_id", "colleges", "college_id"), Fk("fk_expense_request_vendor", new[] { "college_id", "vendor_id" }, "finance_vendors", "college_id", "vendor_id")),
                Table("expense_request_document_metadata", "document_metadata_id:bigint", "college_id:bigint", "expense_request_id:bigint", "label:varchar(150)", "document_type:varchar(80)?", "reference_code:varchar(200)?", "created_by:bigint", "created_at:datetime",
                    Idx("PRIMARY", false, "document_metadata_id"), Idx("ix_expense_document_college_request", true, "college_id", "expense_request_id", "document_metadata_id"), Fk("fk_expense_document_request", new[] { "college_id", "expense_request_id" }, "expense_requests", "college_id", "expense_request_id")),
                Table("expense_request_history", "history_id:bigint", "college_id:bigint", "expense_request_id:bigint", "from_status:varchar(24)?", "to_status:varchar(24)", "action:varchar(24)", "note:varchar(500)?", "created_by:bigint", "created_at:datetime",
                    Idx("PRIMARY", false, "history_id"), Idx("ix_expense_history_college_request", true, "college_id", "expense_request_id", "history_id"), Fk("fk_expense_history_request", new[] { "college_id", "expense_request_id" }, "expense_requests", "college_id", "expense_request_id"))
            },
            ["20261216_CreateStaffFinanceRequests.sql"] = new[]
            {
                Table("staff_finance_requests", "request_id:bigint", "college_id:bigint", "employee_profile_id:bigint", "request_type:varchar(12)", "request_code:varchar(40)", "category:varchar(100)", "description:varchar(1000)", "amount:decimal(12,2)", "status:varchar(24)", "created_by:bigint", "created_at:datetime",
                    Idx("PRIMARY", false, "request_id"), Idx("uq_staff_finance_request_college_code", false, "college_id", "request_code"), Idx("uq_staff_finance_request_college_id", false, "college_id", "request_id"), Idx("ix_staff_finance_request_college_type_date", true, "college_id", "request_type", "created_at", "request_id"), Idx("ix_staff_finance_request_employee", true, "college_id", "employee_profile_id"), Fk("fk_staff_finance_request_college", "college_id", "colleges", "college_id"), Fk("fk_staff_finance_request_employee", "employee_profile_id", "employee_profiles", "employee_profile_id")),
                Table("staff_finance_request_document_metadata", "document_metadata_id:bigint", "college_id:bigint", "request_id:bigint", "label:varchar(150)", "document_type:varchar(80)?", "reference_code:varchar(200)?", "created_by:bigint", "created_at:datetime",
                    Idx("PRIMARY", false, "document_metadata_id"), Idx("ix_staff_finance_document_college_request", true, "college_id", "request_id", "document_metadata_id"), Fk("fk_staff_finance_document_request", new[] { "college_id", "request_id" }, "staff_finance_requests", "college_id", "request_id")),
                Table("staff_finance_request_history", "history_id:bigint", "college_id:bigint", "request_id:bigint", "from_status:varchar(24)?", "to_status:varchar(24)", "action:varchar(24)", "created_by:bigint", "created_at:datetime",
                    Idx("PRIMARY", false, "history_id"), Idx("ix_staff_finance_history_college_request", true, "college_id", "request_id", "history_id"), Fk("fk_staff_finance_history_request", new[] { "college_id", "request_id" }, "staff_finance_requests", "college_id", "request_id"))
            }
        };

    public static IReadOnlyList<string> ValidateMigrationSchema(
        string scriptName, IReadOnlyList<MigrationSchemaTable> existingTables, bool requireAllTables)
    {
        if (!AccountantMigrationContracts.TryGetValue(scriptName, out var contracts)) return Array.Empty<string>();
        var errors = new List<string>();
        foreach (var contract in contracts)
        {
            var actual = existingTables.SingleOrDefault(t => string.Equals(t.Name, contract.Name, StringComparison.OrdinalIgnoreCase));
            if (actual is null)
            {
                if (requireAllTables) errors.Add($"Required table {contract.Name} is missing.");
                continue;
            }
            if (!string.Equals(actual.Engine, "InnoDB", StringComparison.OrdinalIgnoreCase)) errors.Add($"{contract.Name} must use InnoDB.");
            foreach (var definition in contract.Columns)
            {
                var parts = definition.Split(':', 2);
                var expectedNullable = parts[1].EndsWith('?');
                var expectedType = expectedNullable ? parts[1][..^1] : parts[1];
                var column = actual.Columns.SingleOrDefault(c => string.Equals(c.Name, parts[0], StringComparison.OrdinalIgnoreCase));
                if (column is null) { errors.Add($"{contract.Name}.{parts[0]} is missing."); continue; }
                if (!string.Equals(NormalizeType(column.ColumnType), NormalizeType(expectedType), StringComparison.OrdinalIgnoreCase))
                    errors.Add($"{contract.Name}.{parts[0]} has incompatible type {column.ColumnType}; expected {expectedType}.");
                if (column.Nullable != expectedNullable) errors.Add($"{contract.Name}.{parts[0]} has incompatible nullability.");
                if (parts[0].EndsWith("_id", StringComparison.OrdinalIgnoreCase) && parts[0] == contract.Columns[0].Split(':')[0] && !column.AutoIncrement)
                    errors.Add($"{contract.Name}.{parts[0]} must be AUTO_INCREMENT.");
            }
            foreach (var indexContract in contract.Indexes)
            {
                var indexes = actual.Indexes.Where(i => string.Equals(i.Name, indexContract.Name, StringComparison.OrdinalIgnoreCase)).ToArray();
                if (indexes.Length != 1 || indexes[0].NonUnique != indexContract.NonUnique || !SequenceEquals(indexes[0].Columns, indexContract.Columns))
                    errors.Add($"{contract.Name} index {indexContract.Name} is missing or incompatible.");
            }
            foreach (var fkContract in contract.ForeignKeys)
            {
                var foreignKeys = actual.ForeignKeys.Where(f => string.Equals(f.Name, fkContract.Name, StringComparison.OrdinalIgnoreCase)).ToArray();
                if (foreignKeys.Length != 1 || !SequenceEquals(foreignKeys[0].Columns, fkContract.Columns) ||
                    !string.Equals(foreignKeys[0].ReferencedTable, fkContract.ReferencedTable, StringComparison.OrdinalIgnoreCase) ||
                    !SequenceEquals(foreignKeys[0].ReferencedColumns, fkContract.ReferencedColumns))
                    errors.Add($"{contract.Name} foreign key {fkContract.Name} is missing or incompatible.");
            }
        }
        return errors;
    }

    public static IReadOnlyList<string> GetMigrationSchemaTableNames(string scriptName) =>
        AccountantMigrationContracts.TryGetValue(scriptName, out var contracts)
            ? contracts.Select(contract => contract.Name).ToArray()
            : Array.Empty<string>();

    private static string NormalizeType(string value) => Regex.Replace(value.Trim().ToLowerInvariant(), @"\s+", "");
    private static bool SequenceEquals(IReadOnlyList<string> left, IReadOnlyList<string> right) =>
        left.SequenceEqual(right, StringComparer.OrdinalIgnoreCase);
    private static TableContract Table(string name, params object[] definitions)
    {
        var columns = definitions.OfType<string>().ToArray();
        var indexes = definitions.OfType<MigrationSchemaIndex>()
            .Select(index => (index.Name, index.NonUnique, index.Columns.ToArray())).ToArray();
        var foreignKeys = definitions.OfType<MigrationSchemaForeignKey>()
            .Select(key => (key.Name, key.Columns.ToArray(), key.ReferencedTable, key.ReferencedColumns.ToArray())).ToArray();
        return new TableContract(name, columns, indexes, foreignKeys);
    }
    private static MigrationSchemaIndex Idx(string name, bool nonUnique, params string[] columns) => new(name, nonUnique, columns);
    private static MigrationSchemaForeignKey Fk(string name, string column, string table, string refColumn) => Fk(name, new[] { column }, table, new[] { refColumn });
    private static MigrationSchemaForeignKey Fk(string name, string[] columns, string table, params string[] refColumns) => new(name, columns, table, refColumns);
    private static readonly Regex SafeDatabaseName = new("^[A-Za-z0-9_]{1,64}$", RegexOptions.Compiled | RegexOptions.CultureInvariant);
    private static readonly Regex DatabaseSwitchStatement = new(
        @"(?im)^\s*(USE\s+|CREATE\s+DATABASE\b|DROP\s+DATABASE\b|ALTER\s+DATABASE\b)",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);
    private static readonly Regex QualifiedKnownDatabase = new(
        @"(?i)(?:`?cms_btech_master`?|`?cms_btech`?|`?cms_btech_college_[0-9]+`?)\s*\.",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public static SingleTenantSchemaDeployArguments ParseArguments(IReadOnlyList<string> args)
    {
        if (args.Count == 0 || !string.Equals(args[0], "--deploy-tenant-schema", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Expected --deploy-tenant-schema.");

        long? collegeId = null;
        var scripts = new List<string>();
        var dryRun = false;
        for (var index = 1; index < args.Count; index++)
        {
            var argument = args[index];
            if (argument.Equals("--dry-run", StringComparison.OrdinalIgnoreCase))
            {
                if (dryRun) throw new ArgumentException("--dry-run may only be specified once.");
                dryRun = true;
                continue;
            }
            if (argument.Equals("--all", StringComparison.OrdinalIgnoreCase) ||
                argument.Equals("--sync-tenant-schemas", StringComparison.OrdinalIgnoreCase) ||
                argument.Equals("--migrate-all-tenants", StringComparison.OrdinalIgnoreCase))
                throw new ArgumentException("Single-tenant deployment cannot be combined with an all-tenant command.");

            if (TryReadValue(args, ref index, "--college-id", out var collegeValue))
            {
                if (collegeId.HasValue) throw new ArgumentException("Specify --college-id exactly once.");
                if (!long.TryParse(collegeValue, out var parsed) || parsed <= 0)
                    throw new ArgumentException("--college-id must be a positive integer.");
                collegeId = parsed;
                continue;
            }
            if (TryReadValue(args, ref index, "--script", out var script))
            {
                if (string.IsNullOrWhiteSpace(script)) throw new ArgumentException("--script cannot be empty.");
                scripts.Add(script);
                continue;
            }
            throw new ArgumentException($"Unknown or invalid single-tenant deployment argument: {argument}");
        }

        if (!collegeId.HasValue) throw new ArgumentException("--college-id is required.");
        if (scripts.Count == 0) throw new ArgumentException("At least one --script is required.");
        if (scripts.Distinct(StringComparer.OrdinalIgnoreCase).Count() != scripts.Count)
            throw new ArgumentException("A migration script may only be selected once.");
        return new SingleTenantSchemaDeployArguments(collegeId.Value, scripts, dryRun);
    }

    public static void ValidateTenantTarget(TenantInfo? tenant, long requestedCollegeId, string databasePrefix, string masterDatabase)
    {
        if (requestedCollegeId <= 0) throw new ArgumentException("A positive college ID is required.");
        if (tenant is null || tenant.CollegeId != requestedCollegeId)
            throw new InvalidOperationException("The selected college is not registered in the master tenant catalog.");
        if (!tenant.IsActive) throw new InvalidOperationException("The selected tenant is not active.");
        if (string.IsNullOrWhiteSpace(databasePrefix) || !SafeDatabaseName.IsMatch(databasePrefix))
            throw new InvalidOperationException("The configured tenant database prefix is invalid.");

        var approvedDatabaseName = $"{databasePrefix}{requestedCollegeId}";
        if (!SafeDatabaseName.IsMatch(tenant.DatabaseName) ||
            !string.Equals(tenant.DatabaseName, approvedDatabaseName, StringComparison.Ordinal) ||
            string.Equals(tenant.DatabaseName, masterDatabase, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(tenant.DatabaseName, "cms_btech", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("The catalog database name does not match the approved tenant database name.");
    }

    public static IReadOnlyList<TenantMigrationScript> ResolveScripts(
        IEnumerable<string> scriptPaths,
        string contentRootPath)
    {
        var migrationRoot = Path.GetFullPath(Path.Combine(contentRootPath, "Database", "Migrations"));
        if (!Directory.Exists(migrationRoot)) throw new DirectoryNotFoundException("The approved Database/Migrations directory was not found.");

        var resolved = new List<TenantMigrationScript>();
        foreach (var requestedPath in scriptPaths)
        {
            if (string.IsNullOrWhiteSpace(requestedPath) || Path.IsPathRooted(requestedPath) ||
                requestedPath.Split(new[] { '/', '\\' }, StringSplitOptions.RemoveEmptyEntries).Any(part => part == ".."))
                throw new ArgumentException("Migration paths must be relative paths inside Database/Migrations.");

            var fullPath = Path.GetFullPath(Path.Combine(contentRootPath, requestedPath));
            var relativePath = Path.GetRelativePath(migrationRoot, fullPath);
            if (Path.IsPathRooted(relativePath) || relativePath == "." || relativePath == ".." ||
                relativePath.StartsWith(".." + Path.DirectorySeparatorChar, StringComparison.Ordinal) ||
                Path.GetDirectoryName(relativePath) is not ("" or ".") ||
                !string.Equals(Path.GetExtension(fullPath), ".sql", StringComparison.OrdinalIgnoreCase))
                throw new ArgumentException("Each --script must name one .sql file directly inside Database/Migrations.");

            if (!File.Exists(fullPath)) throw new FileNotFoundException("Selected migration script was not found in Database/Migrations.", requestedPath);
            var resolvedTarget = new FileInfo(fullPath).ResolveLinkTarget(returnFinalTarget: true)?.FullName ?? fullPath;
            var resolvedRelative = Path.GetRelativePath(migrationRoot, Path.GetFullPath(resolvedTarget));
            if (Path.IsPathRooted(resolvedRelative) || resolvedRelative == ".." ||
                resolvedRelative.StartsWith(".." + Path.DirectorySeparatorChar, StringComparison.Ordinal) ||
                Path.GetDirectoryName(resolvedRelative) is not ("" or "."))
                throw new ArgumentException("Migration script links may not target files outside Database/Migrations.");

            var content = File.ReadAllText(fullPath);
            if (string.IsNullOrWhiteSpace(content)) throw new ArgumentException("Selected migration script is empty.");
            if (DatabaseSwitchStatement.IsMatch(content) || QualifiedKnownDatabase.IsMatch(content))
                throw new ArgumentException("Selected migration scripts may not switch databases or qualify objects with a database name.");
            resolved.Add(new TenantMigrationScript(fullPath, Path.GetFileName(fullPath), content, ComputeChecksum(content)));
        }

        if (resolved.Count == 0) throw new ArgumentException("At least one migration script is required.");
        if (resolved.Select(script => script.ScriptName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != resolved.Count)
            throw new ArgumentException("Selected scripts must have unique filenames.");
        return resolved;
    }

    public static string ComputeChecksum(string content) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(content)));

    public static TenantMigrationScriptPlan BuildScriptPlan(
        string scriptName,
        string checksum,
        IEnumerable<TenantMigrationHistoryEntry> history,
        bool dryRun)
    {
        var matching = history.ToList();
        var conflicts = matching
            .Where(row => !string.Equals(row.Checksum, checksum, StringComparison.OrdinalIgnoreCase))
            .Select(row => row.Checksum)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var conflict = conflicts.Length > 0;
        var previouslyApplied = matching.Any(row =>
            string.Equals(row.Checksum, checksum, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(row.Status, "APPLIED", StringComparison.OrdinalIgnoreCase));
        var action = conflict ? "CHECKSUM_CONFLICT" : previouslyApplied ? "ALREADY_APPLIED" : dryRun ? "DRY_RUN" : "PENDING";
        return new TenantMigrationScriptPlan(scriptName, checksum, previouslyApplied, conflict, conflicts, action);
    }

    private static bool TryReadValue(IReadOnlyList<string> args, ref int index, string option, out string value)
    {
        var current = args[index];
        if (current.StartsWith(option + "=", StringComparison.OrdinalIgnoreCase))
        {
            value = current[(option.Length + 1)..];
            return true;
        }
        if (current.Equals(option, StringComparison.OrdinalIgnoreCase))
        {
            if (index + 1 >= args.Count || args[index + 1].StartsWith("--", StringComparison.Ordinal))
                throw new ArgumentException($"{option} requires a value.");
            value = args[++index];
            return true;
        }
        value = string.Empty;
        return false;
    }
}
