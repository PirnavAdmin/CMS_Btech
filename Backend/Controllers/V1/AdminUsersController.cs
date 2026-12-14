using BTech.Middleware;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

// The middleware sets SuperAdminItem only after checking the active account and
// active role assignment in the database. Never trust a JWT role alone here.
[ApiController]
[Authorize]
[Route("api/v1/admin/users")]
public sealed class AdminUsersController : ControllerBase
{
    private string _connectionString => HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString();

    public AdminUsersController(IConfiguration configuration)
    {
}

    private bool IsVerifiedSuperAdmin =>
        HttpContext.Items[ModulePermissionMiddleware.SuperAdminItem] is true;
    private long? CurrentCollegeId =>
        HttpContext.Items[ModulePermissionMiddleware.CurrentCollegeItem] is long id && id > 0 ? id : null;
    private IReadOnlyCollection<string>? ActiveRoles =>
        HttpContext.Items[ModulePermissionMiddleware.ActiveRolesItem] as IReadOnlyCollection<string>;
    private bool IsStudent =>
        (ActiveRoles is not null && ActiveRoles.Contains("STUDENT")) ||
        User.Claims.Any(c => c.Type is System.Security.Claims.ClaimTypes.Role or "role" && c.Value.Trim().Equals("STUDENT", StringComparison.OrdinalIgnoreCase));
    private bool IsCollegeAdmin =>
        !IsVerifiedSuperAdmin &&
        ((ActiveRoles is not null && ActiveRoles.Contains("COLLEGE_ADMIN")) ||
         User.Claims.Any(c => c.Type is System.Security.Claims.ClaimTypes.Role or "role" && BTech.Services.CanonicalRoleCode.Normalize(c.Value) == "COLLEGE_ADMIN"));
    private bool CanAccessDirectory =>
        IsVerifiedSuperAdmin || (!IsStudent && CurrentCollegeId.HasValue && ActiveRoles is { Count: > 0 });

    [HttpGet]
    public async Task<IActionResult> GetUsers(CancellationToken cancellationToken,
        [FromQuery] long? collegeId = null, [FromQuery] string? search = null,
        [FromQuery] string? roleCode = null, [FromQuery] int pageNumber = 1, [FromQuery] int pageSize = 50)
    {
        if (!CanAccessDirectory) return Forbid();
        if (!IsVerifiedSuperAdmin && collegeId.HasValue && collegeId.Value != CurrentCollegeId) return Forbid();
        if (collegeId is <= 0 || pageNumber < 1 || pageSize < 1 || pageSize > 200)
            return BadRequest(new { success = false, message = "Use a positive collegeId/pageNumber and pageSize between 1 and 200." });

        var effectiveCollegeId = IsVerifiedSuperAdmin ? collegeId : CurrentCollegeId;
        var searchPattern = string.IsNullOrWhiteSpace(search) ? null : "%" + search.Trim() + "%";
        var normalizedRoleFilter = string.IsNullOrWhiteSpace(roleCode) ? null : BTech.Services.CanonicalRoleCode.Normalize(roleCode);

        var tenantConnections = HttpContext.RequestServices
            .GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>();
        var multiTenancy = HttpContext.RequestServices
            .GetRequiredService<Microsoft.Extensions.Options.IOptions<BTech.MultiTenancy.MultiTenancySettings>>().Value;
        var catalogService = HttpContext.RequestServices
            .GetRequiredService<BTech.MultiTenancy.ITenantCatalogService>();

        var connectionsToQuery = new List<MySqlConnection>();
        try
        {
            if (effectiveCollegeId.HasValue)
            {
                connectionsToQuery.Add(await tenantConnections.OpenConnectionForCollegeAsync(effectiveCollegeId.Value, cancellationToken));
            }
            else if (multiTenancy.Enabled)
            {
                var tenants = await catalogService.GetAllActiveTenantsAsync(cancellationToken);
                foreach (var tenant in tenants)
                {
                    connectionsToQuery.Add(await tenantConnections.OpenConnectionForCollegeAsync(tenant.CollegeId, cancellationToken));
                }
            }
            else
            {
                var conn = new MySqlConnection(_connectionString);
                await conn.OpenAsync(cancellationToken);
                connectionsToQuery.Add(conn);
            }

            var allUsers = new List<UserRow>();
            var seenKeys = new HashSet<(long? CollegeId, long UserId)>();
            foreach (var connection in connectionsToQuery)
            {
                var users = await QueryCollegeUsersAsync(connection, effectiveCollegeId, searchPattern, normalizedRoleFilter, cancellationToken);
                foreach (var user in users)
                {
                    if (!IsVerifiedSuperAdmin && !IsCollegeAdmin && user.RoleCodes.Contains("COLLEGE_ADMIN", StringComparer.OrdinalIgnoreCase))
                        user.CanResendRegistrationEmail = false;
                    if (seenKeys.Add((user.CollegeId, user.UserId)))
                        allUsers.Add(user);
                }
            }

            var totalCount = (long)allUsers.Count;
            var paged = allUsers
                .OrderByDescending(u => u.CreatedAt)
                .ThenByDescending(u => u.UserId)
                .Skip((pageNumber - 1) * pageSize)
                .Take(pageSize)
                .ToList();

            return Ok(new { success = true, data = new { items = paged, totalCount, pageNumber, pageSize } });
        }
        finally
        {
            foreach (var conn in connectionsToQuery)
            {
                await conn.DisposeAsync();
            }
        }
    }

    private async Task<List<UserRow>> QueryCollegeUsersAsync(
        MySqlConnection connection,
        long? collegeId,
        string? searchPattern,
        string? roleCode,
        CancellationToken cancellationToken)
    {
        var parameters = new
        {
            collegeId,
            search = searchPattern,
            roleCode
        };
        const string filter = """
            FROM users u
            WHERE u.deleted_at IS NULL
              AND (@collegeId IS NULL OR u.college_id=@collegeId OR EXISTS (
                  SELECT 1 FROM college_user_mappings m
                  INNER JOIN college_settings cs ON cs.college_setting_id=m.college_setting_id
                  WHERE m.user_id=u.user_id AND m.status=1 AND m.removed_at IS NULL
                    AND cs.status=1 AND cs.college_id=@collegeId
              ))
              AND (@roleCode IS NULL OR EXISTS (
                  SELECT 1 FROM user_roles ur
                  INNER JOIN roles r ON r.role_id=ur.role_id
                  WHERE ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL
                    AND r.status=1 AND r.deleted_at IS NULL AND UPPER(REPLACE(REPLACE(TRIM(r.role_code),' ','_'),'-','_'))=@roleCode
              ))
              AND (@search IS NULL OR u.full_name LIKE @search OR u.employee_user_id LIKE @search OR u.email LIKE @search)
            """;
        // Explicit fields only: never expose password hashes or authentication secrets.
        var users = (await connection.QueryAsync<UserRow>(new CommandDefinition("""
            SELECT u.user_id AS UserId, u.college_id AS CollegeId,
                   CASE WHEN u.internal_identifier=1 THEN NULL ELSE u.employee_user_id END AS EmployeeUserId, u.full_name AS FullName,
                   u.email AS Email,u.mobile AS Mobile,u.status AS Status,u.profile_completed AS ProfileCompleted,
                   u.must_change_password AS MustChangePassword,u.created_at AS CreatedAt,u.last_login_at AS LastLoginAt,
                   (SELECT c.college_name FROM colleges c WHERE c.college_id=u.college_id) AS CollegeName,
                   (SELECT c.college_code FROM colleges c WHERE c.college_id=u.college_id) AS CollegeCode,
                   CASE WHEN u.status<>1 THEN 'Suspended' WHEN u.must_change_password=1 THEN 'Pending Invitation'
                        WHEN u.profile_completed=0 THEN 'Profile Pending' ELSE 'Active' END AS AccountStatus
            """ + "\n" + filter + " ORDER BY u.user_id;",
            parameters, cancellationToken: cancellationToken))).ToList();
        if (users.Count > 0)
        {
            var ids = users.Select(u => u.UserId).ToArray();
            var roles = await connection.QueryAsync<UserRoleRow>(new CommandDefinition("""
                SELECT ur.user_id AS UserId,r.role_id AS RoleId,r.role_code AS RoleCode,r.role_name AS RoleName
                FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id
                WHERE ur.user_id IN @ids AND ur.status=1 AND ur.removed_at IS NULL
                  AND r.status=1 AND r.deleted_at IS NULL;
                """, new { ids }, cancellationToken: cancellationToken));
            var byUser = roles.ToLookup(r => r.UserId);

            var categories = (await connection.QueryAsync<EmployeeCategoryRow>(new CommandDefinition("""
                SELECT f.user_id AS UserId, MAX(f.designation) AS EmployeeCategory
                FROM faculty f
                WHERE f.user_id IN @ids AND f.deleted_at IS NULL
                GROUP BY f.user_id;
                """, new { ids }, cancellationToken: cancellationToken))).ToDictionary(x => x.UserId, x => x.EmployeeCategory);

            var invitations = (await connection.QueryAsync<UserInvitationMetaRow>(new CommandDefinition("""
                SELECT u.user_id AS UserId,
                       COALESCE(c.status=1 AND c.deleted_at IS NULL,0) AS CollegeActive,
                       (EXISTS(SELECT 1 FROM college_user_mappings m JOIN college_settings cs ON cs.college_setting_id=m.college_setting_id
                               WHERE m.user_id=u.user_id AND m.status=1 AND m.removed_at IS NULL AND cs.status=1 AND cs.college_id=u.college_id)
                        OR EXISTS(SELECT 1 FROM faculty f JOIN college_settings cs ON cs.college_id=f.college_id
                                  WHERE f.user_id=u.user_id AND f.college_id=u.college_id AND f.deleted_at IS NULL AND cs.status=1)) AS Mapped,
                       i.purpose AS Purpose, i.delivery_status AS DeliveryStatus, i.created_at AS IssuedAt,
                       i.last_attempt_at AS LastEmailAttempt, i.expires_at AS ExpiresAt, i.consumed_at AS ConsumedAt,
                       i.smtp_accepted_at AS SmtpAcceptedAt, COALESCE(i.attempt_count,0) AS AttemptCount,
                       i.college_id AS InvitationCollegeId,
                       EXISTS(SELECT 1 FROM user_access_audits a WHERE a.target_user_id=u.user_id AND a.action='password_setup_completed') AS SetupCompletedEvidence
                FROM users u
                LEFT JOIN colleges c ON c.college_id=u.college_id
                LEFT JOIN user_access_invitations i ON i.user_id=u.user_id
                WHERE u.user_id IN @ids;
                """, new { ids }, cancellationToken: cancellationToken))).ToDictionary(x => x.UserId);

            // Edit sends the directory's permissions back unchanged. Include the
            // actual overrides so a details-only edit cannot erase existing grants.
            var permissions = await connection.QueryAsync<PermissionRow>(new CommandDefinition("""
                SELECT p.user_id AS UserId,p.module_key AS ModuleKey,p.can_view AS CanView,p.can_create AS CanCreate,
                    p.can_edit AS CanEdit,p.can_delete AS CanDelete,p.can_export AS CanExport
                FROM user_module_permissions p JOIN users u ON u.user_id=p.user_id AND u.college_id=p.college_id
                WHERE p.user_id IN @ids
                """, new { ids }, cancellationToken: cancellationToken));
            var byPermission = permissions.ToLookup(p => p.UserId);
            foreach (var user in users)
            {
                user.RoleCodes = byUser[user.UserId].Select(r => BTech.Services.CanonicalRoleCode.Normalize(r.RoleCode)).Distinct().ToArray();
                user.RoleIds = byUser[user.UserId].Select(r => r.RoleId).Distinct().ToArray();
                user.RoleNames = byUser[user.UserId].Select(r => r.RoleName).Distinct().ToArray();
                categories.TryGetValue(user.UserId, out var empCat);
                user.UserType = BTech.Services.Invitations.UserInvitationStatusHelper.ResolveUserType(user.RoleCodes, empCat);
                user.Permissions = byPermission[user.UserId].ToDictionary(p => p.ModuleKey, p => (object)new { p.CanView, p.CanCreate, p.CanEdit, p.CanDelete, p.CanExport });

                if (invitations.TryGetValue(user.UserId, out var inv))
                {
                    var computed = BTech.Services.Invitations.UserInvitationStatusHelper.Compute(new BTech.Services.Invitations.InvitationMetadataRow
                    {
                        UserId = user.UserId,
                        Email = user.Email,
                        UserStatus = user.Status,
                        MustChangePassword = user.MustChangePassword,
                        Purpose = inv.Purpose,
                        DeliveryStatus = inv.DeliveryStatus,
                        IssuedAt = inv.IssuedAt,
                        LastEmailAttempt = inv.LastEmailAttempt,
                        ExpiresAt = inv.ExpiresAt,
                        ConsumedAt = inv.ConsumedAt,
                        SmtpAcceptedAt = inv.SmtpAcceptedAt,
                        AttemptCount = inv.AttemptCount,
                        CollegeActive = inv.CollegeActive,
                        Mapped = inv.Mapped && (!inv.InvitationCollegeId.HasValue || inv.InvitationCollegeId == user.CollegeId),
                        SetupCompletedEvidence = inv.SetupCompletedEvidence
                    });
                    user.InvitationStatus = computed.InvitationStatus;
                    user.EmailStatus = computed.EmailStatus;
                    user.LastEmailAttempt = computed.LastEmailAttempt;
                    user.ExpiresAt = computed.ExpiresAt;
                    user.AttemptCount = computed.AttemptCount;
                    user.RetryAfterSeconds = computed.RetryAfterSeconds;
                    user.CanResendRegistrationEmail = computed.CanResendRegistrationEmail && !user.RoleCodes.Contains("STUDENT", StringComparer.OrdinalIgnoreCase);
                }
            }
        }
        return users;
    }

    [HttpGet("lookups")]
    public async Task<IActionResult> GetLookups(CancellationToken cancellationToken)
    {
        if (!CanAccessDirectory) return Forbid();
        await using var connection = IsVerifiedSuperAdmin
            ? new MySqlConnection(_connectionString)
            : await HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().OpenConnectionForCollegeAsync(CurrentCollegeId!.Value, cancellationToken);
        if (IsVerifiedSuperAdmin) await connection.OpenAsync(cancellationToken);
        var scopedCollegeId = IsVerifiedSuperAdmin ? (long?)null : CurrentCollegeId;
        var colleges = await connection.QueryAsync(new CommandDefinition("""
            SELECT college_id AS collegeId, college_code AS collegeCode, college_name AS collegeName
            FROM colleges WHERE status=1 AND deleted_at IS NULL AND (@scopedCollegeId IS NULL OR college_id=@scopedCollegeId) ORDER BY college_name;
            """, new { scopedCollegeId }, cancellationToken: cancellationToken));
        var roles = await connection.QueryAsync(new CommandDefinition("""
            SELECT role_id AS roleId, role_code AS roleCode, role_name AS roleName, college_id AS collegeId
            FROM roles WHERE status=1 AND deleted_at IS NULL AND (@scopedCollegeId IS NULL OR college_id IS NULL OR college_id=@scopedCollegeId) ORDER BY role_name;
            """, new { scopedCollegeId }, cancellationToken: cancellationToken));
        return Ok(new { success = true, data = new { colleges, roles,
            statuses = new[] { new { value = 1, label = "Active" }, new { value = 0, label = "Inactive" } } } });
    }

    private sealed class UserRow
    {
        public long UserId { get; set; }
        public long? CollegeId { get; set; }
        public string EmployeeUserId { get; set; } = "";
        public string FullName { get; set; } = "";
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public string? CollegeName { get; set; }
        public string? CollegeCode { get; set; }
        public string AccountStatus { get; set; } = "";
        public string UserType { get; set; } = "";
        public string InvitationStatus { get; set; } = "";
        public string EmailStatus { get; set; } = "";
        public DateTime? LastEmailAttempt { get; set; }
        public DateTime? ExpiresAt { get; set; }
        public int AttemptCount { get; set; }
        public int RetryAfterSeconds { get; set; }
        public bool CanResendRegistrationEmail { get; set; }
        public bool MustChangePassword { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? LastLoginAt { get; set; }
        public int Status { get; set; }
        public bool ProfileCompleted { get; set; }
        public string[] RoleCodes { get; set; } = [];
        public long[] RoleIds { get; set; } = [];
        public string[] RoleNames { get; set; } = [];
        public Dictionary<string,object> Permissions { get; set; } = new();
    }
    private sealed class EmployeeCategoryRow
    {
        public long UserId { get; set; }
        public string? EmployeeCategory { get; set; }
    }
    private sealed class UserInvitationMetaRow
    {
        public long UserId { get; set; }
        public bool CollegeActive { get; set; }
        public bool Mapped { get; set; }
        public string? Purpose { get; set; }
        public string? DeliveryStatus { get; set; }
        public DateTime? IssuedAt { get; set; }
        public DateTime? LastEmailAttempt { get; set; }
        public DateTime? ExpiresAt { get; set; }
        public DateTime? ConsumedAt { get; set; }
        public DateTime? SmtpAcceptedAt { get; set; }
        public int AttemptCount { get; set; }
        public long? InvitationCollegeId { get; set; }
        public bool SetupCompletedEvidence { get; set; }
    }
    private sealed class UserRoleRow
    {
        public long UserId { get; set; }
        public string RoleCode { get; set; } = "";
        public long RoleId { get; set; }
        public string RoleName { get; set; } = "";
    }
    private sealed class PermissionRow
    {
        public long UserId{get;set;} public string ModuleKey{get;set;}="";
        public bool CanView{get;set;} public bool CanCreate{get;set;} public bool CanEdit{get;set;} public bool CanDelete{get;set;} public bool CanExport{get;set;}
    }
}
