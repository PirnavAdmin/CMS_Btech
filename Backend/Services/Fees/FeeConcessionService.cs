using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using BTech.Services.Fees;

namespace BTech.Services.Fees;

public sealed class FeeConcessionService(
    IFeeConcessionRepository repository,
    ITenantConnectionFactory tenantConnections,
    FeePlanAccess access,
    IHttpContextAccessor httpContextAccessor)
{
    public async Task<FeeConcessionPageDto> ListAsync(FeeConcessionQuery query)
    {
        FeeConcessionRules.ValidateQuery(query);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FeeConcessionRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);

        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");

        return await repository.ListAsync(connection, query, collegeId, context?.RequestAborted ?? CancellationToken.None);
    }
}

public static class FeeConcessionRules
{
    public static void ValidateQuery(FeeConcessionQuery query)
    {
        FeePlanRules.Require(query.Page is >= 1 and <= 1_000_000, "page must be between 1 and 1000000.");
        FeePlanRules.Require(query.PageSize is >= 1 and <= 100, "pageSize must be between 1 and 100.");
        query.Status = string.IsNullOrWhiteSpace(query.Status) ? "ALL" : query.Status.Trim().ToUpperInvariant();
        FeePlanRules.Require(query.Status is "ALL" or "ACTIVE" or "CANCELLED", "Status must be ALL, ACTIVE, or CANCELLED.");
        query.Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim();
        FeePlanRules.Require(query.Search is null || query.Search.Length <= 100, "Search must be at most 100 characters.");
    }

    public static long ResolveCollegeScope(object? scopedCollege)
    {
        FeePlanRules.Require(scopedCollege is long id && id > 0, "An authenticated college scope is required.", 403);
        return (long)scopedCollege!;
    }

    public static void EnsureRowCollege(long studentCollegeId, long feeStructureCollegeId, long requestedCollegeId)
    {
        FeePlanRules.Require(studentCollegeId == requestedCollegeId && feeStructureCollegeId == requestedCollegeId,
            "Fee concession not found in this college.", 404);
    }
}
