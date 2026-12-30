using System.Security.Claims;
using BTech.DTOs.AdminGovernance;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Dapper;
using MySqlConnector;
using BTech.Services;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/access-governance")]
public sealed class AccessGovernanceController : ControllerBase
{
    private readonly IAccessGovernanceService _service;
    private readonly ILogger<AccessGovernanceController> _logger;
    private string _connectionString => HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString();

    public AccessGovernanceController(IAccessGovernanceService service, ILogger<AccessGovernanceController> logger, IConfiguration configuration)
    {
        _service = service;
        _logger = logger;
}

    [HttpGet("bootstrap")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> Bootstrap([FromQuery] long? collegeId = null, [FromQuery] string? search = null)
    {
        var actor = await GetActorContextAsync();
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var data = await _service.GetBootstrapAsync(effectiveCollegeId, search, actor.IsSuperAdmin ? null : actor.CollegeId);
        return Ok(new { success = true, message = "Roles, designations and staff access loaded successfully.", data });
    }

    [HttpGet("roles")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetRoles([FromQuery] string? search = null, [FromQuery] string? category = null, [FromQuery] string? status = null, [FromQuery] long? collegeId = null)
    {
        var actor = await GetActorContextAsync();
        if (!actor.IsSuperAdmin && collegeId.HasValue && collegeId.Value != actor.CollegeId)
            return Forbid();
        var effectiveCollegeId = actor.IsSuperAdmin ? collegeId : actor.CollegeId;
        var data = await _service.GetRolesAsync(search, category, status, effectiveCollegeId);
        return Ok(new { success = true, message = "Roles retrieved successfully.", data });
    }

    [HttpGet("roles/{roleId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetRole(long roleId)
    {
        var actor = await GetActorContextAsync();
        var data = await _service.GetRoleAsync(roleId, actor.IsSuperAdmin ? null : actor.CollegeId);
        return Ok(new { success = true, message = "Role retrieved successfully.", data });
    }

    [HttpPost("roles")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateRole([FromBody] SaveAccessRoleRequest request)
    {
        var actorContext = await GetActorContextAsync();
        if (!actorContext.IsSuperAdmin) return Forbid();
        var actor = GetUserId();
        _logger.LogInformation("Create role requested. Code={Code}, ActorUserId={ActorUserId}", request.Code, actor);
        var data = await _service.CreateRoleAsync(request, actor);
        return CreatedAtAction(nameof(GetRole), new { roleId = data.Id }, new { success = true, message = "Role created successfully.", data });
    }

    [HttpPut("roles/{roleId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateRole(long roleId, [FromBody] SaveAccessRoleRequest request)
    {
        var actorContext = await GetActorContextAsync();
        if (!actorContext.IsSuperAdmin) return Forbid();
        var actor = GetUserId();
        var data = await _service.UpdateRoleAsync(roleId, request, actor);
        return Ok(new { success = true, message = "Role updated successfully.", data });
    }

    [HttpDelete("roles/{roleId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteRole(long roleId)
    {
        var actorContext = await GetActorContextAsync();
        if (!actorContext.IsSuperAdmin) return Forbid();
        var actor = GetUserId();
        await _service.DeleteRoleAsync(roleId, actor);
        return Ok(new { success = true, message = "Role deleted successfully.", roleId });
    }

    [HttpGet("roles/{roleId:long}/permissions")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetRolePermissions(long roleId)
    {
        var actorContext = await GetActorContextAsync();
        var data = await _service.GetRolePermissionsAsync(roleId, actorContext.IsSuperAdmin ? null : actorContext.CollegeId);
        return Ok(new { success = true, message = "Role permissions retrieved successfully.", data });
    }

    [HttpPut("roles/{roleId:long}/permissions")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> SaveRolePermissions(long roleId, [FromBody] SaveRolePermissionsRequest request)
    {
        var actorContext = await GetActorContextAsync();
        var actor = GetUserId();
        if (actorContext.IsSuperAdmin)
        {
            var data = await _service.SaveRolePermissionsAsync(roleId, request, actor, collegeId: null);
            return Ok(new { success = true, message = "Role permissions updated successfully.", data });
        }

        if (!actorContext.IsCollegeAdmin)
            return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "You do not have permission to update role permissions." });

        var collegeId = actorContext.CollegeId;
        var targetRole = await _service.GetRoleAsync(roleId, collegeId);
        var targetCode = CanonicalRoleCode.Normalize(targetRole.Code);
        if (targetCode is "SUPER_ADMIN" or "COLLEGE_ADMIN")
            return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "College Admin cannot modify administrator roles." });

        var scopedData = await _service.SaveRolePermissionsAsync(roleId, request, actor, collegeId);
        return Ok(new { success = true, message = "College-scoped role permissions updated successfully.", data = scopedData });
    }

    [HttpGet("designations")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDesignations([FromQuery] long? collegeId = null, [FromQuery] string? search = null, [FromQuery] string? category = null, [FromQuery] string? status = null)
    {
        var data = await _service.GetDesignationsAsync(ResolveCollegeId(collegeId), search, category, status);
        return Ok(new { success = true, message = "Designations retrieved successfully.", data });
    }

    [HttpGet("designations/{designationId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDesignation(long designationId, [FromQuery] long? collegeId = null)
    {
        var data = await _service.GetDesignationAsync(designationId, ResolveCollegeId(collegeId));
        return Ok(new { success = true, message = "Designation retrieved successfully.", data });
    }

    [HttpPost("designations")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateDesignation([FromBody] SaveDesignationRequest request)
    {
        var actorContext = await GetActorContextAsync();
        if (!actorContext.IsSuperAdmin && request.DefaultRoleId.HasValue)
            return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "Only SUPER_ADMIN may configure a designation's default role." });
        long collegeId;
        try { collegeId = ResolveCollegeId(request.CollegeId); }
        catch (UnauthorizedAccessException) { return Forbid(); }
        var actor = GetUserId();
        var data = await _service.CreateDesignationAsync(collegeId, request, actor);
        return CreatedAtAction(nameof(GetDesignation), new { designationId = data.Id, collegeId }, new { success = true, message = "Designation created successfully.", data });
    }

    [HttpPut("designations/{designationId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateDesignation(long designationId, [FromBody] SaveDesignationRequest request)
    {
        var actorContext = await GetActorContextAsync();
        if (!actorContext.IsSuperAdmin && request.DefaultRoleId.HasValue)
            return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "Only SUPER_ADMIN may configure a designation's default role." });
        long collegeId;
        try { collegeId = ResolveCollegeId(request.CollegeId); }
        catch (UnauthorizedAccessException) { return Forbid(); }
        var actor = GetUserId();
        request.PreserveDefaultRole = !actorContext.IsSuperAdmin;
        var data = await _service.UpdateDesignationAsync(designationId, collegeId, request, actor);
        return Ok(new { success = true, message = "Designation updated successfully.", data });
    }

    [HttpDelete("designations/{designationId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteDesignation(long designationId, [FromQuery] long? collegeId = null)
    {
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var actor = GetUserId();
        await _service.DeleteDesignationAsync(designationId, effectiveCollegeId, actor);
        return Ok(new { success = true, message = "Designation deleted successfully.", designationId });
    }

    [HttpGet("staff-assignments")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStaffAssignments([FromQuery] long? collegeId = null, [FromQuery] string? search = null)
    {
        var data = await _service.GetStaffAssignmentsAsync(ResolveCollegeId(collegeId), search);
        return Ok(new { success = true, message = "Staff access assignments retrieved successfully.", data });
    }

    [HttpGet("student-access")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStudentAccess(
        [FromQuery] long? collegeId = null,
        [FromQuery] string? search = null,
        [FromQuery] long? branchId = null,
        [FromQuery] long? academicYearId = null,
        [FromQuery] long? sectionId = null)
    {
        var data = await _service.GetStudentAccessAsync(ResolveCollegeId(collegeId), search, branchId, academicYearId, sectionId);
        return Ok(new { success = true, message = "Student access records retrieved successfully.", data });
    }

    [HttpPost("student-access/{studentId:long}/approve")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ApproveStudentAccess(
        long studentId,
        [FromQuery] long? collegeId = null,
        [FromBody] ApproveStudentAccessRequest? request = null)
    {
        var denied = await AuthorizeStudentAccessMutationAsync(collegeId);
        if (denied is not null) return denied;
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var data = await _service.ApproveStudentAccessAsync(studentId, effectiveCollegeId, request?.Remarks, GetUserId());
        return Ok(new { success = true, message = "Student access approved successfully.", data });
    }

    [HttpPost("student-access/{studentId:long}/reject")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> RejectStudentAccess(
        long studentId,
        [FromQuery] long? collegeId = null,
        [FromBody] RejectStudentAccessRequest? request = null)
    {
        var denied = await AuthorizeStudentAccessMutationAsync(collegeId);
        if (denied is not null) return denied;
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var data = await _service.RejectStudentAccessAsync(studentId, effectiveCollegeId, request?.Reason ?? string.Empty, GetUserId());
        return Ok(new { success = true, message = "Student access rejected.", data });
    }

    [HttpPost("student-access/{studentId:long}/reconsider")]
    [HttpPost("student-access/{studentId:long}/resubmit")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ReconsiderStudentAccess(
        long studentId,
        [FromQuery] long? collegeId = null,
        [FromBody] ReconsiderStudentAccessRequest? request = null)
    {
        var denied = await AuthorizeStudentAccessMutationAsync(collegeId);
        if (denied is not null) return denied;
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var data = await _service.ReconsiderStudentAccessAsync(studentId, effectiveCollegeId, request?.Notes, GetUserId());
        return Ok(new { success = true, message = "Student access reopened for reconsideration.", data });
    }

    private async Task<IActionResult?> AuthorizeStudentAccessMutationAsync(long? collegeId)
    {
        var actorContext = await GetActorContextAsync();
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var hasRolesEdit = actorContext.Permissions.TryGetValue("roles_permissions", out var rp) && rp.Edit;
        if (actorContext.IsSuperAdmin)
            return null;
        if (actorContext.RoleCodes.Contains("STUDENT") || actorContext.CollegeId != effectiveCollegeId || (!actorContext.IsCollegeAdmin && !hasRolesEdit))
            return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "You do not have permission to manage student access for this college." });
        return null;
    }

    [HttpPut("staff-assignments/{employeeProfileId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> SaveStaffAssignment(long employeeProfileId, [FromQuery] long? collegeId, [FromBody] SaveStaffAccessAssignmentRequest request)
    {
        var actorContext = await GetActorContextAsync();
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        if (!actorContext.IsSuperAdmin)
        {
            if (!actorContext.IsCollegeAdmin || !actorContext.CanDelegateAccess || actorContext.CollegeId != effectiveCollegeId)
                return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "You may assign roles only within your own college." });
            var targetRole = await _service.GetRoleAsync(request.RoleId, effectiveCollegeId);
            var targetRoleCode = CanonicalRoleCode.Normalize(targetRole.Code);
            if (targetRoleCode is "SUPER_ADMIN" or "COLLEGE_ADMIN")
                return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "College Admin cannot assign administrator roles." });
            if (!IsPermissionSubset(targetRole.Permissions, actorContext.Permissions))
                return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "The target role grants permissions beyond your effective permissions." });
        }
        var actor = GetUserId();
        var data = await _service.SaveStaffAssignmentAsync(employeeProfileId, effectiveCollegeId, request, actor);
        return Ok(new { success = true, message = "Staff role and designation assigned successfully.", data });
    }

    [HttpPost("staff-assignments/{employeeProfileId:long}/resend-registration-email")]
    [HttpPost("staff-assignments/{employeeProfileId:long}/resend-invitation")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ResendStaffRegistrationEmail(long employeeProfileId, [FromQuery] long? collegeId)
    {
        var actorContext = await GetActorContextAsync();
        var effectiveCollegeId = ResolveCollegeId(collegeId);
        var hasRolesPermission = actorContext.Permissions.TryGetValue("roles_permissions", out var rp) && rp.Edit;
        if (!actorContext.IsSuperAdmin)
        {
            if (actorContext.RoleCodes.Contains("STUDENT") || actorContext.CollegeId != effectiveCollegeId || !hasRolesPermission)
                return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "You do not have permission to resend registration emails for this college." });
        }

        var assignments = await _service.GetStaffAssignmentsAsync(effectiveCollegeId, null);
        var target = assignments.FirstOrDefault(x => x.EmployeeProfileId == employeeProfileId);
        if (target is null)
            return NotFound(new { success = false, message = "Staff assignment was not found.", correlationId = HttpContext.TraceIdentifier });

        if (!actorContext.IsSuperAdmin && !actorContext.IsCollegeAdmin && CanonicalRoleCode.Normalize(target.RoleCode) == "COLLEGE_ADMIN")
            return StatusCode(StatusCodes.Status403Forbidden, new { success = false, message = "Only Super Admin or College Admin can resend registration emails for College Admin accounts." });

        var actor = GetUserId();
        if (!actor.HasValue || actor.Value <= 0)
            return Forbid();

        var rateLimiter = HttpContext.RequestServices.GetService<BTech.Services.Invitations.ResendRateLimiter>();
        rateLimiter?.CheckActorLimit(actor.Value, actorContext.IsSuperAdmin, target.UserId, effectiveCollegeId);

        var userAccess = HttpContext.RequestServices.GetRequiredService<BTech.UserAccess.UserAccessService>();
        await userAccess.EnsureStaffSetupMappingAsync(target.UserId, effectiveCollegeId, target.Designation, actor.Value, HttpContext.RequestAborted);
        var data = await userAccess.Resend(
            target.UserId,
            actor.Value,
            HttpContext.TraceIdentifier,
            reset: false,
            expectedCollegeId: effectiveCollegeId,
            actorIsSuperAdmin: actorContext.IsSuperAdmin,
            actorIsCollegeAdmin: actorContext.IsCollegeAdmin);

        return Ok(new
        {
            success = true,
            message = "Registration email sent successfully.",
            data,
            correlationId = HttpContext.TraceIdentifier
        });
    }

    private long ResolveCollegeId(long? requested)
    {
        // Super Admins may switch the organization/college being managed. A
        // stale collegeId claim from a previous session must not block that
        // selection. Ordinary users remain locked to their server-side claim.
        var actor = GetActorContextAsync().GetAwaiter().GetResult();
        if (actor.IsSuperAdmin)
        {
            if (requested is > 0) return requested.Value;
            throw new ArgumentException("collegeId is required for SUPER_ADMIN operations.");
        }

        var claim = User.FindFirstValue("collegeId");
        if (long.TryParse(claim, out var collegeId) && collegeId > 0)
        {
            if (requested.HasValue && requested.Value != collegeId)
                throw new UnauthorizedAccessException("Cross-college access is not permitted.");
            return collegeId;
        }
        throw new UnauthorizedAccessException("A valid server-derived college scope is required.");
    }

    private async Task<ActorContext> GetActorContextAsync()
    {
        var userId = GetUserId();
        if (!userId.HasValue) throw new UnauthorizedAccessException("A valid user identity is required.");

        // Super Admin accounts live in the master database (super_admins), not in
        // a tenant users/user_roles table. The authenticated role claim is issued
        // by the server, so do not try to resolve a Super Admin as a tenant user.
        var tokenRoles = User.Claims
            .Where(c => c.Type == ClaimTypes.Role || c.Type.Equals("role", StringComparison.OrdinalIgnoreCase))
            .Select(c => CanonicalRoleCode.Normalize(c.Value))
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (tokenRoles.Contains("SUPER_ADMIN"))
            return new ActorContext(null, tokenRoles, new Dictionary<string, PermissionActionsDto>(StringComparer.OrdinalIgnoreCase));

        await using var connection = new MySqlConnection(_connectionString);
        var account = await connection.QuerySingleOrDefaultAsync<AccountRow>("SELECT college_id AS CollegeId FROM users WHERE user_id=@userId AND status=1 AND deleted_at IS NULL LIMIT 1;", new { userId = userId.Value });
        if (account is null) throw new UnauthorizedAccessException("The account is inactive or unavailable.");
        var codes = (await connection.QueryAsync<string>("""
            SELECT DISTINCT r.role_code FROM user_roles ur INNER JOIN roles r ON r.role_id=ur.role_id
            WHERE ur.user_id=@userId AND ur.status=1 AND ur.removed_at IS NULL AND r.status=1 AND r.deleted_at IS NULL;
            """, new { userId = userId.Value })).Select(CanonicalRoleCode.Normalize).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var effectiveCollege = codes.Contains("SUPER_ADMIN") ? account.CollegeId
            : BTech.Services.CollegeRequestScope.GetCollegeId(HttpContext) ?? account.CollegeId;
        var permissions = await LoadActorPermissionsAsync(connection, userId.Value, effectiveCollege, codes);
        return new ActorContext(effectiveCollege, codes, permissions);
    }

    private static async Task<Dictionary<string, PermissionActionsDto>> LoadActorPermissionsAsync(
        MySqlConnection connection, long userId, long? collegeId, HashSet<string> codes)
    {
        var permissions = new Dictionary<string, PermissionActionsDto>(StringComparer.OrdinalIgnoreCase);
        if (codes.Contains("SUPER_ADMIN")) return permissions;
        var rows = await connection.QueryAsync<ActorPermissionRow>("""
            SELECT rp.module_key AS ModuleKey,
                   MAX(CASE WHEN rp.can_view=1 THEN 1 ELSE 0 END) AS CanView,
                   MAX(CASE WHEN rp.can_create=1 THEN 1 ELSE 0 END) AS CanCreate,
                   MAX(CASE WHEN rp.can_edit=1 THEN 1 ELSE 0 END) AS CanEdit,
                   MAX(CASE WHEN rp.can_delete=1 THEN 1 ELSE 0 END) AS CanDelete,
                   MAX(CASE WHEN rp.can_export=1 THEN 1 ELSE 0 END) AS CanExport
            FROM user_roles ur
            INNER JOIN roles r ON r.role_id=ur.role_id
            INNER JOIN role_permissions rp ON rp.role_id=r.role_id
            WHERE ur.user_id=@userId AND ur.status=1 AND ur.removed_at IS NULL
              AND r.status=1 AND r.deleted_at IS NULL
              AND (r.college_id IS NULL OR r.college_id=@collegeId)
              AND EXISTS (SELECT 1 FROM permission_modules pm WHERE pm.module_key=rp.module_key AND pm.status=1)
              AND (rp.college_id IS NULL OR rp.college_id=@collegeId)
              AND NOT (rp.college_id IS NULL AND EXISTS (
                  SELECT 1 FROM role_permissions scoped WHERE scoped.role_id=rp.role_id
                    AND scoped.module_key=rp.module_key AND scoped.college_id=@collegeId))
            GROUP BY rp.module_key;
            """, new { userId, collegeId });
        foreach (var row in rows)
            permissions[row.ModuleKey] = new PermissionActionsDto { View = row.CanView == 1, Create = row.CanCreate == 1, Edit = row.CanEdit == 1, Delete = row.CanDelete == 1, Export = row.CanExport == 1 };
        return permissions;
    }

    private static bool IsPermissionSubset(
        Dictionary<string, PermissionActionsDto> target,
        Dictionary<string, PermissionActionsDto> caller)
    {
        foreach (var item in target)
        {
            caller.TryGetValue(item.Key, out var allowed);
            allowed ??= new PermissionActionsDto();
            if (item.Value.View && !allowed.View) return false;
            if (item.Value.Create && !allowed.Create) return false;
            if (item.Value.Edit && !allowed.Edit) return false;
            if (item.Value.Delete && !allowed.Delete) return false;
            if (item.Value.Export && !allowed.Export) return false;
        }
        return true;
    }

    private sealed class AccountRow { public long? CollegeId { get; set; } }
    private sealed class ActorPermissionRow
    {
        public string ModuleKey { get; set; } = string.Empty;
        public int CanView { get; set; }
        public int CanCreate { get; set; }
        public int CanEdit { get; set; }
        public int CanDelete { get; set; }
        public int CanExport { get; set; }
    }
    private sealed record ActorContext(long? CollegeId, HashSet<string> RoleCodes, Dictionary<string, PermissionActionsDto> Permissions)
    {
        public bool IsSuperAdmin => RoleCodes.Contains("SUPER_ADMIN");
        public bool IsCollegeAdmin => RoleCodes.Contains("COLLEGE_ADMIN");
        public bool CanDelegateAccess => Permissions.TryGetValue("roles_permissions", out var p) && p.View && p.Create && p.Edit;
    }

    private long? GetUserId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return long.TryParse(value, out var userId) && userId > 0 ? userId : null;
    }
}
