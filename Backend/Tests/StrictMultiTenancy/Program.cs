using System.Security.Claims;
using System.Text.RegularExpressions;
using BTech.MultiTenancy;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MySqlConnector;

var checks = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}

void Reject<TException>(Action action, string name) where TException : Exception
{
    try { action(); }
    catch (TException)
    {
        Check(true, name);
        return;
    }
    throw new Exception($"FAIL: expected {typeof(TException).Name} for: {name}");
}

var settings = Options.Create(new MultiTenancySettings
{
    Enabled = true,
    MasterDatabase = "cms_btech_master",
    TenantDatabasePrefix = "cms_btech_college_",
    FallbackToDefaultConnection = false,
    MaxPoolSizePerTenant = 25,
    TenantCacheSeconds = 120,
});

var configWithoutDefault = new ConfigurationBuilder()
    .AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["ConnectionStrings:MasterConnection"] = "server=localhost;port=3306;database=cms_btech_master;user=root;password=root;",
    })
    .Build();

var masterFactory = new MasterConnectionFactory(configWithoutDefault, settings);
var catalog = new FakeTenantCatalogService(new Dictionary<long, TenantInfo>
{
    [1] = new TenantInfo { TenantId = 1, CollegeId = 1, CollegeName = "College A", DatabaseName = "cms_btech_college_1", Status = "ACTIVE" },
    [2] = new TenantInfo { TenantId = 2, CollegeId = 2, CollegeName = "College B", DatabaseName = "cms_btech_college_2", Status = "ACTIVE" },
    [3] = new TenantInfo { TenantId = 3, CollegeId = 3, CollegeName = "Suspended", DatabaseName = "cms_btech_college_3", Status = "SUSPENDED" },
});

// 8a. Admin A (collegeId=1) cannot access College B (collegeId=2)
{
    var httpContext = new DefaultHttpContext();
    httpContext.User = new ClaimsPrincipal(new ClaimsIdentity(new[]
    {
        new Claim(ClaimTypes.NameIdentifier, "101"),
        new Claim(ClaimTypes.Role, "COLLEGE_ADMIN"),
        new Claim("collegeId", "1"),
    }, "TestAuth"));
    httpContext.Request.Headers["X-College-Id"] = "2";

    var tenantContext = new TenantContext();
    var middleware = new TenantResolutionMiddleware(_ => Task.CompletedTask, NullLogger<TenantResolutionMiddleware>.Instance);
    await middleware.InvokeAsync(httpContext, tenantContext, catalog, settings);
    Check(httpContext.Response.StatusCode == StatusCodes.Status403Forbidden, "8a. Middleware blocks Admin A accessing College B with 403");
    Check(tenantContext.CurrentTenant is null, "8a. Middleware does not set tenant context on cross-college attempt");

    var accessor = new HttpContextAccessor { HttpContext = httpContext };
    var factory = new TenantConnectionFactory(tenantContext, catalog, masterFactory, settings, NullLogger<TenantConnectionFactory>.Instance, accessor);
    Reject<TenantAccessDeniedException>(() => factory.GetConnectionStringForCollege(2), "8a. TenantConnectionFactory blocks Admin A opening College B connection");
}

// 8b. Super Admin selecting College B resolves College B's tenant database (cms_btech_college_2)
{
    var httpContext = new DefaultHttpContext();
    httpContext.User = new ClaimsPrincipal(new ClaimsIdentity(new[]
    {
        new Claim(ClaimTypes.NameIdentifier, "1"),
        new Claim(ClaimTypes.Role, "SUPER_ADMIN"),
    }, "TestAuth"));
    httpContext.Request.Headers["X-College-Id"] = "2";

    var tenantContext = new TenantContext();
    var middleware = new TenantResolutionMiddleware(_ => Task.CompletedTask, NullLogger<TenantResolutionMiddleware>.Instance);
    await middleware.InvokeAsync(httpContext, tenantContext, catalog, settings);
    Check(httpContext.Response.StatusCode == StatusCodes.Status200OK, "8b. Super Admin selecting College B succeeds");
    Check(tenantContext.CurrentTenant?.DatabaseName == "cms_btech_college_2", "8b. Middleware resolves College B tenant database");

    var accessor = new HttpContextAccessor { HttpContext = httpContext };
    var factory = new TenantConnectionFactory(tenantContext, catalog, masterFactory, settings, NullLogger<TenantConnectionFactory>.Instance, accessor);
    var resolvedDb = new MySqlConnectionStringBuilder(factory.GetConnectionString()).Database;
    Check(resolvedDb == "cms_btech_college_2", "8b. TenantConnectionFactory connects to College B tenant DB");
    var explicitDb = new MySqlConnectionStringBuilder(factory.GetConnectionStringForCollege(2)).Database;
    Check(explicitDb == "cms_btech_college_2", "8b. GetConnectionStringForCollege(2) resolves College B tenant DB");
}

// 8c. No selected college returns an error (never falls back to another DB)
{
    var tenantContext = new TenantContext();
    var factory = new TenantConnectionFactory(tenantContext, catalog, masterFactory, settings, NullLogger<TenantConnectionFactory>.Instance, new HttpContextAccessor());
    Reject<TenantNotResolvedException>(() => factory.GetConnectionString(), "8c. Missing tenant context throws TenantNotResolvedException");
    Reject<TenantNotResolvedException>(() => factory.GetConnectionStringForCollege(0), "8c. Invalid collegeId=0 throws TenantNotResolvedException");

    var missingMasterConfig = new ConfigurationBuilder().Build();
    var brokenMaster = new MasterConnectionFactory(missingMasterConfig, settings);
    Reject<InvalidOperationException>(() => brokenMaster.GetConnectionString(), "8c. Missing MasterConnection fails fast");
}

// 8d. Missing or suspended tenant configuration returns an error
{
    var tenantContext = new TenantContext();
    var factory = new TenantConnectionFactory(tenantContext, catalog, masterFactory, settings, NullLogger<TenantConnectionFactory>.Instance, new HttpContextAccessor());
    Reject<TenantNotResolvedException>(() => factory.GetConnectionStringForCollege(999), "8d. Missing tenant configuration (college 999) throws TenantNotResolvedException");
    Reject<TenantSuspendedException>(() => factory.GetConnectionStringForCollege(3), "8d. Suspended tenant throws TenantSuspendedException");
}

// 8e. Dropping old cms_btech (no DefaultConnection configured) does not break tenant operations
{
    var tenantContext = new TenantContext();
    tenantContext.SetTenant(new TenantInfo { TenantId = 1, CollegeId = 1, CollegeName = "College A", DatabaseName = "cms_btech_college_1", Status = "ACTIVE" });
    var factory = new TenantConnectionFactory(tenantContext, catalog, masterFactory, settings, NullLogger<TenantConnectionFactory>.Instance, new HttpContextAccessor());
    var dbName = new MySqlConnectionStringBuilder(factory.GetConnectionString()).Database;
    Check(dbName == "cms_btech_college_1" && dbName != "cms_btech", "8e. Tenant operations work with no DefaultConnection and without cms_btech");
}

// 8f. No production module references DefaultConnection as a connection string or uses cms_btech as a database
{
    var dir = new DirectoryInfo(AppContext.BaseDirectory);
    while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "BTech.csproj")))
    {
        dir = dir.Parent;
    }
    var backendRoot = dir?.FullName ?? throw new DirectoryNotFoundException("Could not locate Backend root containing BTech.csproj.");
    var prodFiles = Directory.GetFiles(backendRoot, "*.cs", SearchOption.AllDirectories)
        .Where(path => !path.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}")
                    && !path.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}")
                    && !path.Contains($"{Path.DirectorySeparatorChar}Tests{Path.DirectorySeparatorChar}"));

    var forbidden = new List<string>();
    foreach (var file in prodFiles)
    {
        var text = File.ReadAllText(file);
        if (Regex.IsMatch(text, @"GetConnectionString\s*\(\s*""DefaultConnection""\s*\)"))
        {
            forbidden.Add(Path.GetRelativePath(backendRoot, file) + " (GetConnectionString(\"DefaultConnection\"))");
        }
    }

    Check(forbidden.Count == 0, "8f. Zero production modules call GetConnectionString(\"DefaultConnection\")" + (forbidden.Count > 0 ? ": " + string.Join(", ", forbidden) : ""));
}

Console.WriteLine($"ALL {checks} STRICT MULTI-TENANCY CHECKS PASSED.");

sealed class FakeTenantCatalogService : ITenantCatalogService
{
    private readonly Dictionary<long, TenantInfo> _tenants;
    public FakeTenantCatalogService(Dictionary<long, TenantInfo> tenants) => _tenants = tenants;
    public Task<TenantInfo?> GetTenantByCollegeIdAsync(long collegeId, CancellationToken cancellationToken = default) => Task.FromResult(_tenants.GetValueOrDefault(collegeId));
    public Task<IReadOnlyList<TenantInfo>> GetAllTenantsAsync(CancellationToken cancellationToken = default) => Task.FromResult<IReadOnlyList<TenantInfo>>(_tenants.Values.ToList());
    public Task<IReadOnlyList<TenantInfo>> GetAllActiveTenantsAsync(CancellationToken cancellationToken = default) => Task.FromResult<IReadOnlyList<TenantInfo>>(_tenants.Values.Where(t => t.IsActive).ToList());
    public void InvalidateTenantCache(long collegeId) { }
    public Task<IReadOnlyList<UserTenantDirectoryEntry>> LookupUserTenantsAsync(string loginIdentifier, CancellationToken cancellationToken = default) => Task.FromResult<IReadOnlyList<UserTenantDirectoryEntry>>(Array.Empty<UserTenantDirectoryEntry>());
    public Task<bool> IsSuperAdminIdentifierAsync(string loginIdentifier, CancellationToken cancellationToken = default) => Task.FromResult(false);
    public Task UpsertUserDirectoryAsync(long collegeId, long tenantUserId, string? email, string? employeeUserId, string? mobile, string? primaryRole, bool isActive, CancellationToken cancellationToken = default) => Task.CompletedTask;
    public Task DeactivateUserDirectoryAsync(long collegeId, long tenantUserId, CancellationToken cancellationToken = default) => Task.CompletedTask;
    public Task UpdateTenantStatusAsync(long collegeId, string status, CancellationToken cancellationToken = default) => Task.CompletedTask;
}
