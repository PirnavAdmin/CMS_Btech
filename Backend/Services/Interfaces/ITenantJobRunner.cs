namespace CollegeManagement.API.Services.Interfaces;

public interface ITenantJobRunner
{
    Task RunForAllTenantsAsync(
        string jobName,
        Func<IServiceProvider, int, CancellationToken, Task> work,
        CancellationToken cancellationToken = default);
}
