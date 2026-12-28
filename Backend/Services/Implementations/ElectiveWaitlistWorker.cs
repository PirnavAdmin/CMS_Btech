using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;

namespace BTech.Services;

public sealed class ElectiveWaitlistWorker(IServiceScopeFactory scopes, ILogger<ElectiveWaitlistWorker> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                using var scope = scopes.CreateScope();
                var catalog = scope.ServiceProvider.GetRequiredService<ITenantCatalogService>();
                var repository = scope.ServiceProvider.GetRequiredService<IElectiveProposalRepository>();
                foreach (var tenant in await catalog.GetAllActiveTenantsAsync(stoppingToken))
                {
                    try
                    {
                        await repository.PromoteWaitlistAsync(tenant.CollegeId, stoppingToken);
                    }
                    catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                    {
                        logger.LogError(ex, "Waitlist update failed for college {CollegeId}", tenant.CollegeId);
                    }
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(ex, "Unable to start the elective waitlist check");
            }
        }
    }
}
