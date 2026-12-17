using System.Security.Claims;
using BTech.Services;
using Microsoft.Extensions.Logging;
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
    private readonly MultiTenancySettings _settings;
    private readonly ILogger<TenantConnectionFactory>? _logger;
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public TenantConnectionFactory(
        ITenantContext tenantContext,
        ITenantCatalogService catalogService,
        IMasterConnectionFactory masterFactory,
        IOptions<MultiTenancySettings> settings,
        ILogger<TenantConnectionFactory>? logger = null,
        IHttpContextAccessor? httpContextAccessor = null)
    {
        _tenantContext = tenantContext;
        _catalogService = catalogService;
        _masterFactory = masterFactory;
        _settings = settings.Value;
        _logger = logger;
        _httpContextAccessor = httpContextAccessor;
    }

    public string GetConnectionString()
    {
        if (!_settings.Enabled)
        {
            throw new InvalidOperationException("MultiTenancy must be enabled; default single-database mode is disabled.");
        }

        if (_tenantContext.CurrentTenant is { } tenant)
        {
            EnsureTenantActive(tenant);
            LogTenantResolution(tenant.CollegeId, tenant.DatabaseName);
            return BuildTenantConnectionString(tenant);
        }

        throw new TenantNotResolvedException(
            "Tenant database context is not resolved for this request. Provide a valid college context or SuperAdmin target college.");
    }

    public string GetConnectionStringForCollege(long collegeId)
    {
        if (!_settings.Enabled)
        {
            throw new InvalidOperationException("MultiTenancy must be enabled; default single-database mode is disabled.");
        }

        if (collegeId <= 0)
        {
            throw new TenantNotResolvedException("A valid collegeId is required to resolve a tenant database.");
        }

        EnsureCollegeAccessAuthorized(collegeId);

        var tenant = _catalogService.GetTenantByCollegeIdAsync(collegeId, CancellationToken.None).GetAwaiter().GetResult();
        if (tenant is null)
        {
            throw new TenantNotResolvedException($"No tenant database is registered for college {collegeId}.");
        }

        EnsureTenantActive(tenant);
        LogTenantResolution(tenant.CollegeId, tenant.DatabaseName);
        return BuildTenantConnectionString(tenant);
    }

    public string GetMasterOrTenantConnectionString()
    {
        if (!_settings.Enabled)
        {
            throw new InvalidOperationException("MultiTenancy must be enabled; default single-database mode is disabled.");
        }

        if (_tenantContext.CurrentTenant is { } tenant)
        {
            EnsureTenantActive(tenant);
            LogTenantResolution(tenant.CollegeId, tenant.DatabaseName);
            return BuildTenantConnectionString(tenant);
        }

        if (_tenantContext.IsMasterScope)
        {
            return _masterFactory.GetConnectionString();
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
        if (!_settings.Enabled)
        {
            throw new InvalidOperationException("MultiTenancy must be enabled; default single-database mode is disabled.");
        }

        if (collegeId <= 0)
        {
            throw new TenantNotResolvedException("A valid collegeId is required to open a tenant database connection.");
        }

        EnsureCollegeAccessAuthorized(collegeId);

        var tenant = await _catalogService.GetTenantByCollegeIdAsync(collegeId, cancellationToken)
            ?? throw new TenantNotResolvedException($"No tenant database is registered for college {collegeId}.");

        EnsureTenantActive(tenant);
        LogTenantResolution(tenant.CollegeId, tenant.DatabaseName);

        var connStr = BuildTenantConnectionString(tenant);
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

    private string BuildTenantConnectionString(TenantInfo tenant)
    {
        if (string.IsNullOrWhiteSpace(tenant.DatabaseName))
        {
            throw new TenantNotResolvedException($"Tenant for college {tenant.CollegeId} has no configured database name.");
        }

        return _masterFactory.BuildDatabaseConnectionString(
            tenant.DatabaseName,
            tenant.DatabaseHost,
            tenant.DatabasePort,
            _settings.MaxPoolSizePerTenant);
    }

    private static void EnsureTenantActive(TenantInfo tenant)
    {
        if (!tenant.IsActive)
        {
            throw new TenantSuspendedException($"Tenant for college {tenant.CollegeId} is '{tenant.Status}'.");
        }
    }

    private void EnsureCollegeAccessAuthorized(long collegeId)
    {
        var httpContext = _httpContextAccessor?.HttpContext;
        if (httpContext?.User?.Identity?.IsAuthenticated != true)
        {
            return;
        }

        var isSuperAdmin = httpContext.User.Claims.Any(c =>
            c.Type == ClaimTypes.Role &&
            string.Equals(CanonicalRoleCode.Normalize(c.Value), "SUPER_ADMIN", StringComparison.OrdinalIgnoreCase));
        if (isSuperAdmin)
        {
            return;
        }

        var claimCollegeIdStr = httpContext.User.FindFirst("collegeId")?.Value;
        if (!long.TryParse(claimCollegeIdStr, out var claimCollegeId) || claimCollegeId <= 0)
        {
            throw new TenantAccessDeniedException("Authenticated user does not have a valid collegeId claim.");
        }

        if (claimCollegeId != collegeId)
        {
            _logger?.LogWarning(
                "Blocked cross-college connection attempt. ClaimCollegeId={ClaimCollegeId}, RequestedCollegeId={RequestedCollegeId}, CorrelationId={CorrelationId}",
                claimCollegeId, collegeId, httpContext.TraceIdentifier);
            throw new TenantAccessDeniedException("Cross-college tenant access is forbidden.");
        }
    }

    private void LogTenantResolution(long collegeId, string databaseName)
    {
        var correlationId = _httpContextAccessor?.HttpContext?.TraceIdentifier ?? "background";
        _logger?.LogDebug(
            "Resolved tenant database. CollegeId={CollegeId}, TenantDatabase={TenantDatabase}, CorrelationId={CorrelationId}",
            collegeId, databaseName, correlationId);
    }
}
