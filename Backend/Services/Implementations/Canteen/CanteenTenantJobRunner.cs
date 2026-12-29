using BTech.MultiTenancy;
using CollegeManagement.API.Services.Interfaces;

namespace CollegeManagement.API.Services.Implementations.Canteen;

/// <summary>
/// Creates one isolated DI scope with the correct BTech tenant context per college.
/// Never uses the master connection for Canteen background work.
/// </summary>
public sealed class CanteenTenantJobRunner : ITenantJobRunner
{
    private readonly ITenantCatalogService _catalog;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<CanteenTenantJobRunner> _logger;

    public CanteenTenantJobRunner(
        ITenantCatalogService catalog,
        IServiceScopeFactory scopes,
        ILogger<CanteenTenantJobRunner> logger)
        => (_catalog, _scopes, _logger) = (catalog, scopes, logger);

    public async Task RunForAllTenantsAsync(
        string jobName,
        Func<IServiceProvider, int, CancellationToken, Task> work,
        CancellationToken cancellationToken = default)
    {
        var tenants = await _catalog.GetAllActiveTenantsAsync(cancellationToken);
        foreach (var tenant in tenants)
        {
            cancellationToken.ThrowIfCancellationRequested();
            await using var scope = _scopes.CreateAsyncScope();
            var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();
            tenantContext.SetTenant(tenant);
            try
            {
                await work(scope.ServiceProvider, checked((int)tenant.CollegeId), cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Canteen job {JobName} failed for tenant college {CollegeId}", jobName, tenant.CollegeId);
                // Continue other colleges; never substitute a default/master connection.
            }
            finally
            {
                tenantContext.Clear();
            }
        }
    }
}
