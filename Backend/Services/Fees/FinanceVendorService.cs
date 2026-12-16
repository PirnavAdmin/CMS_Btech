using System.Text.RegularExpressions;
using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Services.Fees;

public sealed class FinanceVendorService(
    IFinanceVendorRepository repository,
    ITenantConnectionFactory tenantConnections,
    FeePlanAccess access,
    IHttpContextAccessor httpContextAccessor,
    ILogger<FinanceVendorService> logger)
{
    public async Task<FinanceVendorPageDto> ListAsync(FinanceVendorQuery query)
    {
        FinanceVendorRules.ValidateQuery(query);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");
        return await repository.ListAsync(connection, query, collegeId, context?.RequestAborted ?? CancellationToken.None);
    }

    public async Task<FinanceVendorDto> GetAsync(long vendorId)
    {
        FinancePlanId(vendorId, "Vendor ID");
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        await access.AuthorizeAsync(connection, collegeId, "fees", "view");
        return await repository.GetAsync(connection, vendorId, collegeId, context?.RequestAborted ?? CancellationToken.None)
            ?? throw new FeePlanException(404, "Vendor not found in this college.");
    }

    public async Task<FinanceVendorDto> CreateAsync(FinanceVendorWriteRequest request)
    {
        FinanceVendorRules.ValidateWrite(request);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        var actor = await access.AuthorizeAsync(connection, collegeId, "fees", "create");
        try
        {
            var vendor = await repository.CreateAsync(connection, request, collegeId, actor, context?.RequestAborted ?? CancellationToken.None);
            logger.LogInformation("Finance vendor created. VendorId={VendorId}, CollegeId={CollegeId}, Actor={Actor}", vendor.VendorId, collegeId, actor);
            return vendor;
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new FeePlanException(409, "Vendor code is already used in this college.");
        }
    }

    public async Task<FinanceVendorDto> UpdateAsync(long vendorId, FinanceVendorWriteRequest request)
    {
        FinancePlanId(vendorId, "Vendor ID");
        FinanceVendorRules.ValidateWrite(request);
        var context = httpContextAccessor.HttpContext;
        var collegeId = FinanceAccountantRules.ResolveCollegeScope(context?.Items[ModulePermissionMiddleware.CurrentCollegeItem]);
        await using var connection = tenantConnections.CreateConnection();
        await connection.OpenAsync(context?.RequestAborted ?? CancellationToken.None);
        var actor = await access.AuthorizeAsync(connection, collegeId, "fees", "edit");
        try
        {
            var vendor = await repository.UpdateAsync(connection, vendorId, request, collegeId, actor, context?.RequestAborted ?? CancellationToken.None)
                ?? throw new FeePlanException(404, "Vendor not found in this college.");
            logger.LogInformation("Finance vendor updated. VendorId={VendorId}, CollegeId={CollegeId}, Actor={Actor}", vendorId, collegeId, actor);
            return vendor;
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new FeePlanException(409, "Vendor code is already used in this college.");
        }
    }

    private static void FinancePlanId(long id, string label) =>
        FeePlanRules.Require(id > 0, $"{label} must be positive.");
}

public static class FinanceAccountantRules
{
    public static long ResolveCollegeScope(object? scopedCollege)
    {
        FeePlanRules.Require(scopedCollege is long id && id > 0, "An authenticated college scope is required.", 403);
        return (long)scopedCollege!;
    }
}

public static class FinanceVendorRules
{
    public static void ValidateQuery(FinanceVendorQuery query)
    {
        FeePlanRules.Require(query.Page is >= 1 and <= 1_000_000, "page must be between 1 and 1000000.");
        FeePlanRules.Require(query.PageSize is >= 1 and <= 100, "pageSize must be between 1 and 100.");
        query.Status = string.IsNullOrWhiteSpace(query.Status) ? "ALL" : query.Status.Trim().ToUpperInvariant();
        FeePlanRules.Require(query.Status is "ALL" or "ACTIVE" or "INACTIVE", "Status must be ALL, ACTIVE, or INACTIVE.");
        query.Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim();
        FeePlanRules.Require(query.Search is null || query.Search.Length <= 100, "Search must be at most 100 characters.");
    }

    public static void ValidateWrite(FinanceVendorWriteRequest request)
    {
        request.VendorCode = Required(request.VendorCode, "Vendor code", 40).ToUpperInvariant();
        request.VendorName = Required(request.VendorName, "Vendor name", 200);
        request.ContactName = Optional(request.ContactName, 150);
        request.Email = Optional(request.Email, 254);
        request.Phone = Optional(request.Phone, 40);
        request.Address = Optional(request.Address, 500);
        request.Status = Required(request.Status, "Status", 8).ToUpperInvariant();
        FeePlanRules.Require(request.Status is "ACTIVE" or "INACTIVE", "Status must be ACTIVE or INACTIVE.");
        if (request.Email is not null)
            FeePlanRules.Require(Regex.IsMatch(request.Email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"), "Email address is invalid.");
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
