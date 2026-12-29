using System.Security.Claims;
using BTech.CampusManagement;
using BTech.MultiTenancy;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace CollegeManagement.API.Helpers.Canteen;

/// <summary>
/// BTech-specific college/campus resolver. No Inter defaults (college 1/campus 1).
/// Uses BTech middleware's validated campus scope when available.
/// </summary>
internal static class CampusContextResolver
{
    public static int? ResolveCollegeId(ClaimsPrincipal? user, HttpRequest? request = null)
    {
        var tenant = request?.HttpContext.RequestServices.GetService<ITenantContext>();
        if (tenant?.IsResolved == true)
            return checked((int)tenant.CollegeId!.Value);
        return null;
    }

    public static int? ResolveCampusId(ClaimsPrincipal? user, HttpRequest? request = null, int? explicitCampusId = null)
    {
        var scope = CampusWorkspaceScope.From(request?.HttpContext);
        if (scope is not null)
        {
            if (explicitCampusId is > 0 && explicitCampusId != scope.CampusId)
                throw new UnauthorizedAccessException("Requested campus is outside the validated BTech campus scope.");
            return checked((int)scope.CampusId);
        }
        // In the no-campus college-only mode, an unset scope is represented by 0.
        // Do not trust unvalidated X-Campus-Id or user-provided query values.
        if (explicitCampusId is > 0)
            throw new UnauthorizedAccessException("Selected campus has not been validated.");
        return 0;
    }
}
