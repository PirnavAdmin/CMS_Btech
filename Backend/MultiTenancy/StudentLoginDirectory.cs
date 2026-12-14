using BTech.Models;
using Microsoft.Extensions.Options;

namespace BTech.MultiTenancy;

internal static class StudentLoginDirectory
{
    public static bool IsEnabled(IServiceProvider? services) =>
        services?.GetService<IOptions<MultiTenancySettings>>()?.Value.Enabled == true;

    public static Task RegisterAsync(
        IServiceProvider? services,
        long collegeId,
        User account,
        CancellationToken cancellationToken = default)
    {
        if (services is null || !IsEnabled(services))
            return Task.CompletedTask;

        if (collegeId <= 0 || account.college_id != collegeId ||
            account.Status != 1 || account.DeletedAt != null)
            throw new InvalidOperationException(
                "An active student account in the admission college is required.");

        return services.GetRequiredService<ITenantCatalogService>().UpsertUserDirectoryAsync(
            collegeId,
            account.user_id,
            account.Email,
            account.InternalIdentifier ? null : account.EmployeeUserId,
            account.Mobile,
            "STUDENT",
            true,
            cancellationToken);
    }
}
