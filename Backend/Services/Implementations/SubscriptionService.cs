using System.Text.RegularExpressions;
using BTech.DTOs.Subscriptions;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services.Implementations;

public sealed class SubscriptionService(ISubscriptionRepository repository) : ISubscriptionService
{
    private static readonly string[] BillingCycles = ["Monthly", "Quarterly", "Half-yearly", "Yearly"];
    private static readonly string[] Statuses = ["Active", "Trial", "Suspended", "Cancelled"];

    public static string? Normalize(SaveSubscriptionDto request, bool requireLaterEndDate)
    {
        if (request.StartDate?.Year < 1000 || request.EndDate?.Year < 1000)
            return "Enter a valid subscription start and end date.";

        if (request.StartDate is not DateOnly startDate || request.EndDate is not DateOnly endDate ||
            endDate < startDate || (requireLaterEndDate && endDate == startDate))
            return requireLaterEndDate
                ? "End date must be later than the start date."
                : "End date must be on or after the start date.";

        var planName = (request.PlanName ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(planName))
            return "Enter a subscription plan name.";
        if (planName.Length < 2 || !System.Text.RegularExpressions.Regex.IsMatch(planName, @"^[\p{L}][\p{L}\p{M}\p{Nd} -]{1,119}$"))
            return "Plan name must be at least 2 characters, start with a letter, and contain only letters, digits, spaces, and hyphens.";

        if (!Regex.IsMatch(request.PlanName, @"\A[ ]*[\p{L}\p{Nd}][\p{L}\p{M}\p{Nd} -]*\z"))
            return "Start with a letter or digit. Use only letters, digits, spaces and hyphens.";

        var cycle = BillingCycles.FirstOrDefault(value =>
            value.Equals((request.BillingCycle ?? "").Trim(), StringComparison.OrdinalIgnoreCase));
        if (cycle == null) return "Select a valid billing cycle.";

        var status = Statuses.FirstOrDefault(value =>
            value.Equals((request.Status ?? "").Trim(), StringComparison.OrdinalIgnoreCase));
        if (status == null) return "Select a valid subscription status.";

        if (request.Price < 0 || request.Price > 9999999999.99m) return "Price must be nonnegative and within the supported range.";
        if (request.MaximumUsers <= 0 || request.MaximumUsers > 100000) return "Maximum users must be between 1 and 100,000.";
        request.BillingCycle = cycle;
        request.Status = status;
        return null;
    }

    public Task<SubscriptionRecord> UpdateAsync(long id, SaveSubscriptionDto request, long actorId,
        string traceId, CancellationToken cancellationToken) =>
        repository.UpdateAsync(id, request, actorId, traceId, cancellationToken);

    public Task DeleteAsync(long id, long actorId, string traceId, CancellationToken cancellationToken) =>
        repository.DeleteAsync(id, actorId, traceId, cancellationToken);
}
