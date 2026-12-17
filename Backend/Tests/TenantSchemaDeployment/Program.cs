using BTech.MultiTenancy;

var checks = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}
void Reject(Action action, string name)
{
    try { action(); }
    catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or FileNotFoundException)
    {
        Check(true, name);
        return;
    }
    throw new Exception("FAIL: expected rejection: " + name);
}

var validTenant = new TenantInfo { CollegeId = 47, DatabaseName = "cms_btech_college_47", Status = "ACTIVE" };
SingleTenantSchemaDeploymentRules.ValidateTenantTarget(validTenant, 47, "cms_btech_college_", "cms_btech_master");
Check(true, "Active tenant database matches the catalog target and configured prefix");
Reject(() => SingleTenantSchemaDeploymentRules.ValidateTenantTarget(validTenant, 48, "cms_btech_college_", "cms_btech_master"), "Mismatched college ID rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ValidateTenantTarget(new TenantInfo { CollegeId = 47, DatabaseName = validTenant.DatabaseName, Status = "SUSPENDED" }, 47, "cms_btech_college_", "cms_btech_master"), "Inactive tenant rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ValidateTenantTarget(new TenantInfo { CollegeId = 47, DatabaseName = "cms_btech_master", Status = "ACTIVE" }, 47, "cms_btech_college_", "cms_btech_master"), "Master database target rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ValidateTenantTarget(new TenantInfo { CollegeId = 47, DatabaseName = "cms_btech_college_48", Status = "ACTIVE" }, 47, "cms_btech_college_", "cms_btech_master"), "Database name not matching approved college rejected");

var options = SingleTenantSchemaDeploymentRules.ParseArguments(new[]
{
    "--deploy-tenant-schema", "--college-id=47", "--script=Database/Migrations/one.sql",
    "--script", "Database/Migrations/two.sql", "--dry-run"
});
Check(options.CollegeId == 47 && options.ScriptPaths.Count == 2 && options.DryRun, "CLI parser accepts exact college, repeated scripts, and dry-run");
Reject(() => SingleTenantSchemaDeploymentRules.ParseArguments(new[] { "--deploy-tenant-schema", "--script=x.sql" }), "Missing college ID rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ParseArguments(new[] { "--deploy-tenant-schema", "--college-id=0", "--script=x.sql" }), "Invalid college ID rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ParseArguments(new[] { "--deploy-tenant-schema", "--college-id=47" }), "Missing script rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ParseArguments(new[] { "--deploy-tenant-schema", "--college-id=47", "--script=x.sql", "--all" }), "All-tenant option rejected in single-tenant command");
Reject(() => SingleTenantSchemaDeploymentRules.ParseArguments(new[] { "--deploy-tenant-schema", "--college-id=47", "--college-id=48", "--script=x.sql" }), "Duplicate college ID rejected");
Reject(() => SingleTenantSchemaDeploymentRules.ParseArguments(new[] { "--deploy-tenant-schema", "--college-id=47", "--script=x.sql", "--script=x.sql" }), "Duplicate script selection rejected");

var temporaryRoot = Path.Combine(Path.GetTempPath(), "tenant-schema-deploy-tests-" + Guid.NewGuid().ToString("N"));
var migrationDirectory = Path.Combine(temporaryRoot, "Database", "Migrations");
Directory.CreateDirectory(migrationDirectory);
try
{
    File.WriteAllText(Path.Combine(migrationDirectory, "safe.sql"), "CREATE TABLE sample (id BIGINT NOT NULL);\n");
    File.WriteAllText(Path.Combine(temporaryRoot, "outside.sql"), "SELECT 1;\n");
    File.WriteAllText(Path.Combine(migrationDirectory, "switch.sql"), "USE cms_btech_master;\n");
    File.WriteAllText(Path.Combine(migrationDirectory, "not-sql.txt"), "SELECT 1;\n");
    var resolved = SingleTenantSchemaDeploymentRules.ResolveScripts(new[] { "Database/Migrations/safe.sql" }, temporaryRoot);
    Check(resolved.Count == 1 && resolved[0].ScriptName == "safe.sql" && resolved[0].Checksum.Length == 64,
        "Migration script resolves inside the approved directory with SHA-256 checksum");
    Reject(() => SingleTenantSchemaDeploymentRules.ResolveScripts(new[] { "Database/Migrations/../outside.sql" }, temporaryRoot), "Traversal path rejected");
    Reject(() => SingleTenantSchemaDeploymentRules.ResolveScripts(new[] { "outside.sql" }, temporaryRoot), "Script outside migrations directory rejected");
    Reject(() => SingleTenantSchemaDeploymentRules.ResolveScripts(new[] { "Database/Migrations/not-sql.txt" }, temporaryRoot), "Non-SQL path rejected");
    Reject(() => SingleTenantSchemaDeploymentRules.ResolveScripts(new[] { "Database/Migrations/switch.sql" }, temporaryRoot), "Database-switching script rejected");
}
finally
{
    Directory.Delete(temporaryRoot, recursive: true);
}

const string checksum = "A1B2";
var noHistoryDryRun = SingleTenantSchemaDeploymentRules.BuildScriptPlan("a.sql", checksum, Array.Empty<TenantMigrationHistoryEntry>(), dryRun: true);
Check(noHistoryDryRun.Action == "DRY_RUN" && !noHistoryDryRun.PreviouslyApplied,
    "Dry-run reports pending script without marking it applied");
var appliedDryRun = SingleTenantSchemaDeploymentRules.BuildScriptPlan("a.sql", checksum,
    new[] { new TenantMigrationHistoryEntry(checksum, "APPLIED") }, dryRun: true);
Check(appliedDryRun.Action == "ALREADY_APPLIED" && appliedDryRun.PreviouslyApplied,
    "Dry-run reports a matching previously applied checksum");
var conflict = SingleTenantSchemaDeploymentRules.BuildScriptPlan("a.sql", checksum,
    new[] { new TenantMigrationHistoryEntry("DIFFERENT", "APPLIED") }, dryRun: true);
Check(conflict.ChecksumConflict && conflict.Action == "CHECKSUM_CONFLICT",
    "A filename with a different recorded checksum is rejected as a conflict");

var refundTable = new MigrationSchemaTable(
    "fee_refund_requests", "InnoDB",
    new[]
    {
        new MigrationSchemaColumn("refund_request_id", "bigint", false, true),
        new MigrationSchemaColumn("college_id", "bigint", false),
        new MigrationSchemaColumn("refund_request_code", "varchar(80)", false),
        new MigrationSchemaColumn("payment_id", "bigint", false),
        new MigrationSchemaColumn("requested_amount", "decimal(12,2)", false),
        new MigrationSchemaColumn("reason", "varchar(500)", false),
        new MigrationSchemaColumn("status", "varchar(24)", false),
        new MigrationSchemaColumn("created_at", "datetime", false),
        new MigrationSchemaColumn("created_by", "bigint", false),
        new MigrationSchemaColumn("updated_at", "datetime", true),
        new MigrationSchemaColumn("updated_by", "bigint", true)
    },
    new[]
    {
        new MigrationSchemaIndex("PRIMARY", false, new[] { "refund_request_id" }),
        new MigrationSchemaIndex("uq_fee_refund_request_college_code", false, new[] { "college_id", "refund_request_code" }),
        new MigrationSchemaIndex("uq_fee_refund_request_college_id", false, new[] { "college_id", "refund_request_id" }),
        new MigrationSchemaIndex("ix_fee_refund_request_college_status_date", true, new[] { "college_id", "status", "created_at", "refund_request_id" }),
        new MigrationSchemaIndex("ix_fee_refund_request_college_payment", true, new[] { "college_id", "payment_id", "refund_request_id" })
    },
    new[] { new MigrationSchemaForeignKey("fk_fee_refund_request_payment", new[] { "payment_id" }, "fee_payments", new[] { "payment_id" }) });
var refundMigration = "20261216_CreateFeeRefundRequests.sql";
Check(SingleTenantSchemaDeploymentRules.ValidateMigrationSchema(refundMigration, new[] { refundTable }, requireAllTables: false).Count == 0,
    "Compatible partial refund migration passes non-destructive preflight");
Check(SingleTenantSchemaDeploymentRules.ValidateMigrationSchema(refundMigration, new[] { refundTable }, requireAllTables: true)
        .Any(error => error.Contains("fee_refund_request_history", StringComparison.Ordinal)),
    "Partial refund migration cannot pass postflight or be recorded APPLIED");
var incompatibleRefundTable = refundTable with
{
    Columns = refundTable.Columns.Select(column => column.Name == "payment_id" ? column with { ColumnType = "varchar(20)" } : column).ToArray()
};
Check(SingleTenantSchemaDeploymentRules.ValidateMigrationSchema(refundMigration, new[] { incompatibleRefundTable }, requireAllTables: false)
        .Any(error => error.Contains("payment_id has incompatible type", StringComparison.Ordinal)),
    "Existing incompatible refund table is rejected before migration execution");

Console.WriteLine($"{checks} single-tenant migration selection, safety, checksum, and dry-run checks passed.");
