using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using Dapper;
using Microsoft.AspNetCore.Http;
using MySqlConnector;

namespace BTech.Services.Fees;

public sealed class ExpenseRequestService(
    IExpenseRequestRepository repository,
    ITenantConnectionFactory tenantConnections,
    FeePlanAccess access,
    IHttpContextAccessor httpContextAccessor,
    ILogger<ExpenseRequestService> logger)
{
    public async Task<ExpenseRequestPageDto> ListAsync(ExpenseRequestQuery query)
    {
        ExpenseRequestRules.ValidateQuery(query);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");
        return await repository.ListAsync(connection, query, collegeId, context?.RequestAborted ?? CancellationToken.None);
    }

    public async Task<ExpenseRequestDto> GetAsync(long requestId)
    {
        FeePlanRules.Require(requestId > 0, "Expense request ID must be positive.");
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");
        return await repository.GetAsync(connection, requestId, collegeId, context?.RequestAborted ?? CancellationToken.None)
            ?? throw new FeePlanException(404, "Expense request not found in this college.");
    }

    public async Task<ExpenseRequestDto> CreateAsync(ExpenseRequestCreateRequest request)
    {
        ExpenseRequestRules.ValidateCreate(request);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        var actor = await access.AuthorizeAsync(connection, collegeId, "fees", "create");
        try
        {
            var created = await repository.CreateAsync(connection, request, collegeId, actor, context?.RequestAborted ?? CancellationToken.None);
            logger.LogInformation("Expense request created. RequestId={RequestId}, CollegeId={CollegeId}, Actor={Actor}, Status={Status}",
                created.ExpenseRequestId, collegeId, actor, created.Status);
            return created;
        }
        catch (MySqlException ex) when (ex.Number == 1452)
        {
            throw new FeePlanException(404, "The selected vendor is not available in this college.");
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new FeePlanException(409, "Expense request could not be assigned a unique request code. Retry.");
        }
    }
}

public static class ExpenseRequestRules
{
    public static void ValidateQuery(ExpenseRequestQuery query)
    {
        FeePlanRules.Require(query.Page is >= 1 and <= 1_000_000, "page must be between 1 and 1000000.");
        FeePlanRules.Require(query.PageSize is >= 1 and <= 100, "pageSize must be between 1 and 100.");
        query.Status = string.IsNullOrWhiteSpace(query.Status) ? "ALL" : query.Status.Trim().ToUpperInvariant();
        FeePlanRules.Require(query.Status is "ALL" or "REQUESTED", "Only ALL and REQUESTED are supported expense request filters.");
        query.Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim();
        FeePlanRules.Require(query.Search is null || query.Search.Length <= 100, "Search must be at most 100 characters.");
    }

    public static void ValidateCreate(ExpenseRequestCreateRequest request)
    {
        request.Category = Required(request.Category, "Category", 100);
        request.Description = Required(request.Description, "Description", 1000);
        FeePlanRules.Money(request.Amount, "Amount", positive: true);
        FeePlanRules.Require(!request.VendorId.HasValue || request.VendorId.Value > 0, "Vendor ID must be positive.");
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
        FeePlanRules.Require(text is null || text.Length <= maxLength, $"Value must be at most {maxLength} characters.");
        return string.IsNullOrEmpty(text) ? null : text;
    }
}
