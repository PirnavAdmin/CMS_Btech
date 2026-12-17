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

        _logger.LogInformation("Master database '{MasterDatabase}' initialized successfully.", targetMasterDb);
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
