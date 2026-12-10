using Dapper;
using MySqlConnector;

namespace BTech.MultiTenancy;

public sealed record TenantIsolationReport(
    bool Passed,
    int ActiveTenantsChecked,
    IReadOnlyList<string> Findings);

public sealed class TenantIsolationVerificationService
{
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly ITenantCatalogService _catalogService;

    public TenantIsolationVerificationService(
        IMasterConnectionFactory masterFactory,
        ITenantCatalogService catalogService)
    {
        _masterFactory = masterFactory;
        _catalogService = catalogService;
    }

    public async Task<TenantIsolationReport> VerifyIsolationAsync(CancellationToken cancellationToken = default)
    {
        var findings = new List<string>();
        await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);

        var masterTables = await masterConn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE();");
        findings.Add($"Master DB '{masterConn.Database}' has {masterTables} tables.");

        var activeTenants = await _catalogService.GetAllActiveTenantsAsync(cancellationToken);
        var passed = true;

        foreach (var tenant in activeTenants)
        {
            try
            {
                var connStr = _masterFactory.BuildDatabaseConnectionString(tenant.DatabaseName, tenant.DatabaseHost, tenant.DatabasePort);
                await using var conn = new MySqlConnection(connStr);
                await conn.OpenAsync(cancellationToken);

                var tableCount = await conn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE';");
                var spCount = await conn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema = DATABASE() AND routine_type = 'PROCEDURE';");

                var foreignUsers = await conn.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM users WHERE college_id IS NOT NULL AND college_id <> @CollegeId;",
                    new { tenant.CollegeId });
                var superAdminRoles = await conn.ExecuteScalarAsync<int>(
                    """
                    SELECT COUNT(*) FROM user_roles ur
                    INNER JOIN roles r ON r.role_id = ur.role_id
                    WHERE ur.status = 1 AND ur.removed_at IS NULL
                      AND UPPER(REPLACE(REPLACE(TRIM(r.role_code), ' ', '_'), '-', '_')) IN ('SUPER_ADMIN', 'SUPERADMIN');
                    """);

                if (foreignUsers > 0 || superAdminRoles > 0)
                {
                    passed = false;
                }

                findings.Add($"Tenant CollegeId={tenant.CollegeId} ({tenant.DatabaseName}): Tables={tableCount}, SPs={spCount}, ForeignUsers={foreignUsers}, TenantSuperAdmins={superAdminRoles}");
            }
            catch (Exception ex)
            {
                passed = false;
                findings.Add($"Tenant CollegeId={tenant.CollegeId} ({tenant.DatabaseName}): ERROR {ex.Message}");
            }
        }

        return new TenantIsolationReport(passed, activeTenants.Count, findings);
    }

    public async Task<TenantIsolationReport> VerifySuperAdminE2EAsync(CancellationToken cancellationToken = default)
    {
        var findings = new List<string>();
        var passed = true;

        await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var saCount = await masterConn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM super_admins WHERE status = 1 AND deleted_at IS NULL;");
        var orgCount = await masterConn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM organizations WHERE deleted_at IS NULL;");
        var subCount = await masterConn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM organization_subscriptions;");
        var tenantCount = await masterConn.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM tenants;");

        if (saCount == 0)
        {
            passed = false;
            findings.Add("FAIL: No active Super Admin found in cms_btech_master.super_admins.");
        }
        else
        {
            findings.Add($"OK: {saCount} active Super Admin(s) in cms_btech_master.super_admins.");
        }

        findings.Add($"OK: Master catalog counts -> Organizations={orgCount}, Subscriptions={subCount}, Tenants={tenantCount}.");

        var isolation = await VerifyIsolationAsync(cancellationToken);
        if (!isolation.Passed)
        {
            passed = false;
        }
        findings.AddRange(isolation.Findings);

        return new TenantIsolationReport(passed, isolation.ActiveTenantsChecked, findings);
    }
}
