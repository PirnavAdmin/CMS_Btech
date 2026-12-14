using Dapper;
using Microsoft.Extensions.Options;
using MySqlConnector;

namespace BTech.MultiTenancy;

public sealed class TenantMasterInitializer
{
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;
    private readonly MultiTenancySettings _settings;
    private readonly ILogger<TenantMasterInitializer> _logger;

    public TenantMasterInitializer(
        IMasterConnectionFactory masterFactory,
        IConfiguration configuration,
        IHostEnvironment environment,
        IOptions<MultiTenancySettings> settings,
        ILogger<TenantMasterInitializer> logger)
    {
        _masterFactory = masterFactory;
        _configuration = configuration;
        _environment = environment;
        _settings = settings.Value;
        _logger = logger;
    }

    public async Task InitializeAsync(CancellationToken cancellationToken = default)
    {
        var sqlPath = Path.Combine(_environment.ContentRootPath, "Database", "MultiTenancy", "BTech_MultiTenant_Complete.sql");
        if (!File.Exists(sqlPath))
        {
            throw new FileNotFoundException($"Master schema SQL not found at '{sqlPath}'.", sqlPath);
        }

        // Connect to server without database first so CREATE DATABASE IF NOT EXISTS works
        var masterBuilder = new MySqlConnectionStringBuilder(_masterFactory.GetConnectionString());
        var targetMasterDb = string.IsNullOrWhiteSpace(masterBuilder.Database) ? _settings.MasterDatabase : masterBuilder.Database;
        masterBuilder.Database = string.Empty;

        await using (var serverConn = new MySqlConnection(masterBuilder.ConnectionString))
        {
            await serverConn.OpenAsync(cancellationToken);
            await serverConn.ExecuteAsync(
                new CommandDefinition(
                    $"CREATE DATABASE IF NOT EXISTS `{targetMasterDb}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;",
                    cancellationToken: cancellationToken));
        }

        await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var sql = await File.ReadAllTextAsync(sqlPath, cancellationToken);
        await SqlScriptExecutor.ExecuteScriptAsync(masterConn, sql, stripDatabaseSwitch: true, cancellationToken: cancellationToken);

        await SyncPlatformSeedFromDefaultIfPresentAsync(masterConn, cancellationToken);
        _logger.LogInformation("Master database '{MasterDatabase}' initialized successfully.", targetMasterDb);
    }

    private async Task SyncPlatformSeedFromDefaultIfPresentAsync(MySqlConnection masterConn, CancellationToken cancellationToken)
    {
        var defaultConnStr = _configuration.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(defaultConnStr))
        {
            return;
        }

        var defaultDb = new MySqlConnectionStringBuilder(defaultConnStr).Database;
        if (string.IsNullOrWhiteSpace(defaultDb))
        {
            return;
        }

        var defaultExists = await masterConn.ExecuteScalarAsync<int>(
            new CommandDefinition(
                "SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = @DbName;",
                new { DbName = defaultDb },
                cancellationToken: cancellationToken));

        if (defaultExists == 0)
        {
            return;
        }

        var src = $"`{defaultDb}`";

        // 1. Sync organizations (if table exists in source)
        if (await TableExistsAsync(masterConn, defaultDb, "organizations", cancellationToken))
        {
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    $"""
                    INSERT IGNORE INTO organizations
                        (organization_id, organization_name, organization_code, contact_email, contact_phone, status, created_by, created_at, updated_at, deleted_at)
                    SELECT
                        organization_id, organization_name, organization_code, contact_email, contact_phone, COALESCE(status, 1), created_by, COALESCE(created_at, UTC_TIMESTAMP()), COALESCE(updated_at, UTC_TIMESTAMP()), deleted_at
                    FROM {src}.organizations;
                    """,
                    cancellationToken: cancellationToken));
        }

        // 2. Sync colleges
        if (await TableExistsAsync(masterConn, defaultDb, "colleges", cancellationToken))
        {
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    $"""
                    INSERT IGNORE INTO colleges
                        (college_id, organization_id, college_name, college_code, email, phone, address, city, state, country, status, created_by, created_at, updated_at, deleted_at)
                    SELECT
                        college_id, NULL, college_name, college_code, email, COALESCE(phone, mobile), address_line1, city, state, country, COALESCE(status, 1), created_by, COALESCE(created_at, UTC_TIMESTAMP()), COALESCE(updated_at, UTC_TIMESTAMP()), deleted_at
                    FROM {src}.colleges;
                    """,
                    cancellationToken: cancellationToken));
        }

        // 3. Sync organization_subscriptions
        if (await TableExistsAsync(masterConn, defaultDb, "organization_subscriptions", cancellationToken))
        {
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    $"""
                    INSERT IGNORE INTO organization_subscriptions
                        (subscription_id, organization_id, plan_name, billing_cycle, price, maximum_users, status, start_date, end_date, created_by, created_at, updated_at)
                    SELECT
                        subscription_id, organization_id, plan_name, billing_cycle, price, maximum_users, status, start_date, end_date, NULL, COALESCE(created_at, UTC_TIMESTAMP()), COALESCE(updated_at, UTC_TIMESTAMP())
                    FROM {src}.organization_subscriptions;
                    """,
                    cancellationToken: cancellationToken));
        }

        // 4. Sync Super Admins (preserving legacy user_id as super_admin_id)
        if (await TableExistsAsync(masterConn, defaultDb, "users", cancellationToken) &&
            await TableExistsAsync(masterConn, defaultDb, "user_roles", cancellationToken) &&
            await TableExistsAsync(masterConn, defaultDb, "roles", cancellationToken))
        {
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    $"""
                    INSERT IGNORE INTO super_admins
                        (super_admin_id, legacy_user_id, employee_user_id, full_name, email, mobile, password_hash, must_change_password, access_version, status, last_login_at, created_at, updated_at, deleted_at)
                    SELECT DISTINCT
                        u.user_id, u.user_id, u.employee_user_id, u.full_name, u.email, u.mobile, u.password_hash, u.must_change_password, u.access_version, u.status, u.last_login_at, COALESCE(u.created_at, UTC_TIMESTAMP()), COALESCE(u.updated_at, UTC_TIMESTAMP()), u.deleted_at
                    FROM {src}.users u
                    INNER JOIN {src}.user_roles ur ON ur.user_id = u.user_id AND ur.status = 1 AND ur.removed_at IS NULL
                    INNER JOIN {src}.roles r ON r.role_id = ur.role_id AND r.status = 1 AND r.deleted_at IS NULL
                    WHERE UPPER(REPLACE(REPLACE(TRIM(r.role_code), ' ', '_'), '-', '_')) IN ('SUPER_ADMIN', 'SUPERADMIN');
                    """,
                    cancellationToken: cancellationToken));
        }
    }

    public async Task<string> InspectTenancyAsync(CancellationToken cancellationToken = default)
    {
        await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var tenantCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM tenants;");
        var activeCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM tenants WHERE status = 'ACTIVE';");
        var superAdminCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM super_admins WHERE status = 1 AND deleted_at IS NULL;");
        var dirCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM user_tenant_directory WHERE is_active = 1;");
        var orgCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM organizations WHERE deleted_at IS NULL;");
        var subCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM organization_subscriptions;");
        var collegeCount = await masterConn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM colleges WHERE deleted_at IS NULL;");

        return $"""
            === B.Tech CMS Multi-Tenancy Inspection ===
            Master DB       : {masterConn.Database}
            Organizations   : {orgCount}
            Subscriptions   : {subCount}
            Colleges        : {collegeCount}
            Tenants (Total) : {tenantCount} (Active: {activeCount})
            Super Admins    : {superAdminCount}
            User Directory  : {dirCount} active user mappings
            """;
    }

    private static async Task<bool> TableExistsAsync(MySqlConnection conn, string schema, string table, CancellationToken ct)
    {
        var count = await conn.ExecuteScalarAsync<int>(
            new CommandDefinition(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = @Schema AND table_name = @Table;",
                new { Schema = schema, Table = table },
                cancellationToken: ct));
        return count > 0;
    }
}
