using Microsoft.Extensions.Options;
using MySqlConnector;

namespace BTech.MultiTenancy;

public interface ITenantConnectionFactory
{
    string GetConnectionString();
    string GetConnectionStringForCollege(long collegeId);
    string GetMasterOrTenantConnectionString();
    MySqlConnection CreateConnection();
    Task<MySqlConnection> OpenConnectionAsync(CancellationToken cancellationToken = default);
    Task<MySqlConnection> OpenConnectionForCollegeAsync(long collegeId, CancellationToken cancellationToken = default);
    Task<MySqlConnection> OpenMasterOrTenantAsync(CancellationToken cancellationToken = default);
}

public sealed class TenantConnectionFactory : ITenantConnectionFactory
{
    private readonly ITenantContext _tenantContext;
    private readonly ITenantCatalogService _catalogService;
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly IConfiguration _configuration;
    private readonly MultiTenancySettings _settings;

    public TenantConnectionFactory(
        ITenantContext tenantContext,
        ITenantCatalogService catalogService,
        IMasterConnectionFactory masterFactory,
        IConfiguration configuration,
        IOptions<MultiTenancySettings> settings)
    {
        _tenantContext = tenantContext;
        _catalogService = catalogService;
        _masterFactory = masterFactory;
        _configuration = configuration;
        _settings = settings.Value;
    }

    public string GetConnectionString()
    {
        if (!_settings.Enabled)
        {
            return GetDefaultConnectionString();
        }

        if (_tenantContext.CurrentTenant is { } tenant)
        {
            if (!tenant.IsActive)
            {
                throw new TenantSuspendedException($"Tenant for college {tenant.CollegeId} is '{tenant.Status}'.");
            }

            return _masterFactory.BuildDatabaseConnectionString(
                tenant.DatabaseName,
                tenant.DatabaseHost,
                tenant.DatabasePort,
                _settings.MaxPoolSizePerTenant);
        }

        if (_settings.FallbackToDefaultConnection)
        {
            return GetDefaultConnectionString();
        }

        throw new TenantNotResolvedException(
            "Tenant database context is not resolved for this request. Provide a valid college context or SuperAdmin target college.");
    }

    public string GetConnectionStringForCollege(long collegeId)
    {
        if (!_settings.Enabled)
        {
            return GetDefaultConnectionString();
        }

        var tenant = _catalogService.GetTenantByCollegeIdAsync(collegeId, CancellationToken.None).GetAwaiter().GetResult();
        if (tenant is null)
        {
            throw new TenantNotResolvedException($"No tenant database is registered for college {collegeId}.");
        }

        if (!tenant.IsActive)
        {
            throw new TenantSuspendedException($"Tenant for college {collegeId} is '{tenant.Status}'.");
        }

        return _masterFactory.BuildDatabaseConnectionString(
            tenant.DatabaseName,
            tenant.DatabaseHost,
            tenant.DatabasePort,
            _settings.MaxPoolSizePerTenant);
    }

    public string GetMasterOrTenantConnectionString()
    {
        if (!_settings.Enabled)
        {
            return GetDefaultConnectionString();
        }

        if (_tenantContext.CurrentTenant is { } tenant)
        {
            return _masterFactory.BuildDatabaseConnectionString(
                tenant.DatabaseName,
                tenant.DatabaseHost,
                tenant.DatabasePort,
                _settings.MaxPoolSizePerTenant);
        }

        if (_tenantContext.IsMasterScope)
        {
            return _masterFactory.GetConnectionString();
        }

        if (_settings.FallbackToDefaultConnection)
        {
            return GetDefaultConnectionString();
        }

        throw new TenantNotResolvedException(
            "Neither tenant context nor master scope is resolved for this operation.");
    }

    public MySqlConnection CreateConnection() => new(GetConnectionString());

    public async Task<MySqlConnection> OpenConnectionAsync(CancellationToken cancellationToken = default)
    {
        var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    public async Task<MySqlConnection> OpenConnectionForCollegeAsync(long collegeId, CancellationToken cancellationToken = default)
    {
        string connStr;
        if (!_settings.Enabled)
        {
            connStr = GetDefaultConnectionString();
        }
        else
        {
            var tenant = await _catalogService.GetTenantByCollegeIdAsync(collegeId, cancellationToken)
                ?? throw new TenantNotResolvedException($"No tenant database is registered for college {collegeId}.");
            if (!tenant.IsActive)
            {
                throw new TenantSuspendedException($"Tenant for college {collegeId} is '{tenant.Status}'.");
            }

            connStr = _masterFactory.BuildDatabaseConnectionString(
                tenant.DatabaseName,
                tenant.DatabaseHost,
                tenant.DatabasePort,
                _settings.MaxPoolSizePerTenant);
        }

        var connection = new MySqlConnection(connStr);
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    public async Task<MySqlConnection> OpenMasterOrTenantAsync(CancellationToken cancellationToken = default)
    {
        var connection = new MySqlConnection(GetMasterOrTenantConnectionString());
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    private string GetDefaultConnectionString() =>
        _configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("DefaultConnection is not configured.");
}
