using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using MySqlConnector;

namespace BTech.Services.Fees;

public sealed class StaffFinanceRequestService(
    IStaffFinanceRequestRepository repository,
    ITenantConnectionFactory tenantConnections,
    FeePlanAccess access,
    IHttpContextAccessor httpContextAccessor,
    ILogger<StaffFinanceRequestService> logger)
{
    public async Task<StaffFinanceRequestPageDto> ListAsync(StaffFinanceRequestQuery query)
    {
        StaffFinanceRequestRules.ValidateQuery(query);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");
        return await repository.ListAsync(connection, query, collegeId, context?.RequestAborted ?? CancellationToken.None);
    }

    public async Task<StaffFinanceRequestDto> GetAsync(long requestId)
    {
        FeePlanRules.Require(requestId > 0, "Staff request ID must be positive.");
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");
        return await repository.GetAsync(connection, requestId, collegeId, context?.RequestAborted ?? CancellationToken.None)
            ?? throw new FeePlanException(404, "Staff request not found in this college.");
    }

    public async Task<StaffFinanceRequestDto> CreateAsync(StaffFinanceRequestCreateRequest request)
    {
        StaffFinanceRequestRules.ValidateCreate(request);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        var actor = await access.AuthorizeAsync(connection, collegeId, "fees", "create");
        var employeeProfileId = await repository.FindActiveEmployeeProfileIdAsync(connection, collegeId, actor,
            context?.RequestAborted ?? CancellationToken.None);
        if (!employeeProfileId.HasValue)
            throw new FeePlanException(403, "Your account must be linked to one active staff record in this college to submit a claim or advance request.");
        try
        {
            var created = await repository.CreateAsync(connection, request, collegeId, employeeProfileId.Value, actor,
                context?.RequestAborted ?? CancellationToken.None);
            logger.LogInformation("Staff finance request created. RequestId={RequestId}, Type={RequestType}, CollegeId={CollegeId}, Actor={Actor}",
                created.RequestId, created.RequestType, collegeId, actor);
            return created;
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new FeePlanException(409, "Staff request could not be assigned a unique request code. Retry.");
        }
    }
}

public static class StaffFinanceRequestRules
{
    public static void ValidateQuery(StaffFinanceRequestQuery query)
    {
        FeePlanRules.Require(query.Page is >= 1 and <= 1_000_000, "page must be between 1 and 1000000.");
        FeePlanRules.Require(query.PageSize is >= 1 and <= 100, "pageSize must be between 1 and 100.");
        query.RequestType = string.IsNullOrWhiteSpace(query.RequestType) ? null : query.RequestType.Trim().ToUpperInvariant();
        FeePlanRules.Require(query.RequestType is null or "CLAIM" or "ADVANCE", "Request type must be CLAIM or ADVANCE.");
        query.Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim();
        FeePlanRules.Require(query.Search is null || query.Search.Length <= 100, "Search must be at most 100 characters.");
    }

    public static void ValidateCreate(StaffFinanceRequestCreateRequest request)
    {
        request.RequestType = request.RequestType?.Trim().ToUpperInvariant() ?? "";
        FeePlanRules.Require(request.RequestType is "CLAIM" or "ADVANCE", "Request type must be CLAIM or ADVANCE.");
        request.Category = Required(request.Category, "Category", 100);
        request.Description = Required(request.Description, "Description", 1000);
        FeePlanRules.Money(request.Amount, "Amount", positive: true);
        FeePlanRules.Require(request.SupportingDocuments is not null, "Supporting document metadata must be a list.");
        foreach (var document in request.SupportingDocuments)
        {
            document.Label = Required(document.Label, "Document label", 150);
            document.DocumentType = Optional(document.DocumentType, 80);
            document.ReferenceCode = Optional(document.ReferenceCode, 200);
        }
    }

    private static string Required(string? value, string label, int maxLength)
    {
        var text = value?.Trim() ?? "";
        FeePlanRules.Require(text.Length is > 0 && text.Length <= maxLength, $"{label} is required and must be at most {maxLength} characters.");
        return text;
    }

    private static string? Optional(string? value, int maxLength)
    {
        var text = value?.Trim();
        FeePlanRules.Require(text is null || text.Length <= maxLength, "Supporting document metadata value exceeds its allowed length.");
        return string.IsNullOrEmpty(text) ? null : text;
    }
}
