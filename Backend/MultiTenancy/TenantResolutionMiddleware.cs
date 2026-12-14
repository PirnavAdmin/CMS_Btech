using System.Security.Claims;
using BTech.Services;
using Microsoft.Extensions.Options;

namespace BTech.MultiTenancy;

public sealed class TenantResolutionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<TenantResolutionMiddleware> _logger;

    private static readonly string[] PublicOrMasterPrefixes =
    {
        "/swagger",
        "/health",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/forgot-password",
        "/api/v1/auth/reset-password",
        "/api/v1/auth/verify-otp",
        "/api/v1/auth/setup-account",
        "/api/v1/auth/complete-account-setup",
        "/api/v1/demo-requests"
    };

    public TenantResolutionMiddleware(
        RequestDelegate next,
        ILogger<TenantResolutionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(
        HttpContext context,
        ITenantContext tenantContext,
        ITenantCatalogService catalogService,
        IOptions<MultiTenancySettings> settingsOptions)
    {
        var settings = settingsOptions.Value;
        if (!settings.Enabled)
        {
            await _next(context);
            return;
        }

        var path = context.Request.Path.Value ?? string.Empty;
        var explicitCollegeId = TryReadRequestedCollegeId(context);

        if (IsPublicOrMasterPath(path))
        {
            if (explicitCollegeId.HasValue)
            {
                var targetTenant = await catalogService.GetTenantByCollegeIdAsync(explicitCollegeId.Value, context.RequestAborted);
                if (targetTenant is { IsActive: true })
                {
                    tenantContext.SetTenant(targetTenant);
                }
                else
                {
                    tenantContext.SetMasterScope();
                }
            }
            else
            {
                tenantContext.SetMasterScope();
            }

            await _next(context);
            return;
        }

        if (context.User?.Identity?.IsAuthenticated != true)
        {
            // Anonymous endpoints that aren't explicitly listed above still default to MasterScope
            // (any tenant repository call will fail closed with TenantNotResolvedException).
            tenantContext.SetMasterScope();
            await _next(context);
            return;
        }

        var isSuperAdmin = context.User.Claims.Any(c =>
            c.Type == ClaimTypes.Role &&
            string.Equals(CanonicalRoleCode.Normalize(c.Value), "SUPER_ADMIN", StringComparison.OrdinalIgnoreCase));

        if (isSuperAdmin)
        {
            if (explicitCollegeId.HasValue)
            {
                var tenant = await catalogService.GetTenantByCollegeIdAsync(explicitCollegeId.Value, context.RequestAborted);
                if (tenant is null)
                {
                    await WriteErrorAsync(context, StatusCodes.Status404NotFound, $"Tenant database for college {explicitCollegeId.Value} was not found.");
                    return;
                }

                if (!tenant.IsActive)
                {
                    await WriteErrorAsync(context, StatusCodes.Status403Forbidden, $"College {explicitCollegeId.Value} tenant is currently {tenant.Status}.");
                    return;
                }

                tenantContext.SetTenant(tenant);
            }
            else
            {
                tenantContext.SetMasterScope();
            }

            await _next(context);
            return;
        }

        var claimCollegeIdStr = context.User.FindFirst("collegeId")?.Value;
        if (!long.TryParse(claimCollegeIdStr, out var claimCollegeId) || claimCollegeId <= 0)
        {
            await WriteErrorAsync(context, StatusCodes.Status403Forbidden, "Authenticated user does not have a valid collegeId claim.");
            return;
        }

        if (explicitCollegeId.HasValue && explicitCollegeId.Value != claimCollegeId)
        {
            _logger.LogWarning(
                "Blocked cross-tenant access attempt. ClaimCollegeId={ClaimCollegeId}, RequestedCollegeId={RequestedCollegeId}, Path={Path}",
                claimCollegeId, explicitCollegeId.Value, path);
            await WriteErrorAsync(context, StatusCodes.Status403Forbidden, "Cross-college tenant access is forbidden.");
            return;
        }

        var userTenant = await catalogService.GetTenantByCollegeIdAsync(claimCollegeId, context.RequestAborted);
        if (userTenant is null)
        {
            await WriteErrorAsync(context, StatusCodes.Status404NotFound, $"Tenant database for college {claimCollegeId} is not provisioned.");
            return;
        }

        if (!userTenant.IsActive)
        {
            await WriteErrorAsync(context, StatusCodes.Status403Forbidden, "Your college account is currently suspended or inactive. Contact support.");
            return;
        }

        tenantContext.SetTenant(userTenant);
        await _next(context);
    }

    private static bool IsPublicOrMasterPath(string path)
    {
        foreach (var prefix in PublicOrMasterPrefixes)
        {
            if (path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }

    private static long? TryReadRequestedCollegeId(HttpContext context)
    {
        if (context.Request.Headers.TryGetValue("X-College-Id", out var headerValues) &&
            long.TryParse(headerValues.FirstOrDefault(), out var headerCollegeId) &&
            headerCollegeId > 0)
        {
            return headerCollegeId;
        }

        if (context.Request.Query.TryGetValue("collegeId", out var queryValues) &&
            long.TryParse(queryValues.FirstOrDefault(), out var queryCollegeId) &&
            queryCollegeId > 0)
        {
            return queryCollegeId;
        }

        if (context.Request.RouteValues.TryGetValue("collegeId", out var routeVal) &&
            long.TryParse(routeVal?.ToString(), out var routeCollegeId) &&
            routeCollegeId > 0)
        {
            return routeCollegeId;
        }

        return null;
    }

    private static Task WriteErrorAsync(HttpContext context, int statusCode, string message)
    {
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json";
        return context.Response.WriteAsJsonAsync(new
        {
            success = false,
            message
        });
    }
}
