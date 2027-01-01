using System.Security.Claims;
using Dapper;
using MySqlConnector;
using BTech.Services;
using System.Data;

namespace BTech.Middleware;

/// <summary>
/// Enforces live role_permissions for mapped API modules. Permission values are
/// queried on each request so edits affect already-issued JWT sessions.
/// Bypass policy: only an active SUPER_ADMIN role bypasses module permissions.
/// COLLEGE_ADMIN and all other roles must have explicit permissions.
/// </summary>
public sealed class ModulePermissionMiddleware
{
    private sealed class CollegeAdminAssignment
    {
        public long? CollegeId { get; set; }
        public int ActiveAssignments { get; set; }
    }
    public const string CurrentCollegeItem = "AcademicYearAuthorization.CollegeId";
    public const string ActiveRolesItem = "Authorization.ActiveRoles";
    public const string AssignedCollegeItem = "Authorization.AssignedCollegeId";
    public const string SuperAdminItem = "AcademicYearAuthorization.IsSuperAdmin";

    private readonly RequestDelegate _next;
    private readonly ILogger<ModulePermissionMiddleware> _logger;

    private static readonly HashSet<string> StudentModules = new(StringComparer.OrdinalIgnoreCase)
    {
        "dashboard", "my_profile", "notifications", "subjects", "syllabus_management", "student_attendance",
        "results", "timetable", "materials", "fees", "examinations"
    };

    public ModulePermissionMiddleware(RequestDelegate next, IConfiguration configuration, ILogger<ModulePermissionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(
        HttpContext context,
        BTech.MultiTenancy.ITenantContext tenantContext,
        BTech.MultiTenancy.ITenantConnectionFactory tenantConnections,
        BTech.MultiTenancy.IMasterConnectionFactory masterConnections)
    {
        var endpoint = context.GetEndpoint();
        if (endpoint?.Metadata.GetMetadata<Microsoft.AspNetCore.Authorization.IAllowAnonymous>() != null)
        {
            await _next(context);
            return;
        }

        var path = (context.Request.Path.Value ?? string.Empty).TrimEnd('/');
        if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase) || IsAuthenticationOrInfrastructurePath(path))
        {
            await _next(context);
            return;
        }

        if (context.User.Identity?.IsAuthenticated != true)
        {
            await Deny(context, StatusCodes.Status401Unauthorized, "Authentication is required.");
            return;
        }

        var portalDownload = IsSyllabusPortalDownload(context.Request);
        var module = portalDownload ? "subjects" : ResolveModule(path);
        var userIdValue = context.User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? context.User.FindFirstValue("sub");
        if (!long.TryParse(userIdValue, out var userId) || userId <= 0)
        {
            await Deny(context, StatusCodes.Status401Unauthorized, "A valid user identity is required.");
            return;
        }

        var academicYearsPath = path.Equals("/api/v1/academic-years", StringComparison.OrdinalIgnoreCase)
            || path.StartsWith("/api/v1/academic-years/", StringComparison.OrdinalIgnoreCase);
        long? selectedAcademicCollege = null;
        if (module != null && AcademicSetupCollegeScope.Supports(module))
        {
            var selection = await AcademicYearScopeRequest.ReadAsync(context.Request, academicYearsPath);
            if (selection.Error != null)
            {
                await Deny(context, StatusCodes.Status400BadRequest, selection.Error);
                return;
            }
            selectedAcademicCollege = selection.CollegeId;
            context.Items[AcademicYearScopeRequest.ItemKey] = selectedAcademicCollege;
        }


        var action = portalDownload ? "view" : ResolveAction(context.Request.Method, path);
        if (!await AuthorizeAsync(context, path, module, userId, selectedAcademicCollege, action, tenantContext, tenantConnections, masterConnections))
            return;

        // Existing services read collegeId from the principal. Use the verified request
        // scope without changing the saved primary college or issuing elevated roles.
        if (context.Items[SuperAdminItem] is not true &&
            !path.Equals("/api/v1/account/profile", StringComparison.OrdinalIgnoreCase) &&
            context.Items[CurrentCollegeItem] is long effectiveCollege &&
            context.User.Identity is ClaimsIdentity identity)
        {
            foreach (var claim in identity.FindAll("collegeId").ToList()) identity.RemoveClaim(claim);
            identity.AddClaim(new Claim("collegeId", effectiveCollege.ToString(System.Globalization.CultureInfo.InvariantCulture)));
        }
        await _next(context);
    }

    private async Task<bool> AuthorizeAsync(HttpContext context, string path, string? module,
        long userId, long? selectedAcademicCollege, string action,
        BTech.MultiTenancy.ITenantContext tenantContext,
        BTech.MultiTenancy.ITenantConnectionFactory tenantConnections,
        BTech.MultiTenancy.IMasterConnectionFactory masterConnections)
    {
        var dependency = "database-connection";
        string activeConnectionString = string.Empty;
        try
        {
            var claimIsSuperAdmin = context.User.Claims.Any(c =>
                c.Type == ClaimTypes.Role &&
                string.Equals(CanonicalRoleCode.Normalize(c.Value), "SUPER_ADMIN", StringComparison.OrdinalIgnoreCase));

            var multiTenancyEnabled = context.RequestServices?
                .GetService<Microsoft.Extensions.Options.IOptions<BTech.MultiTenancy.MultiTenancySettings>>()?
                .Value.Enabled ?? false;

            if (multiTenancyEnabled && claimIsSuperAdmin)
            {
                activeConnectionString = masterConnections.GetConnectionString();
                await using var masterConn = await masterConnections.OpenConnectionAsync(context.RequestAborted);
                dependency = "super-admin/super_admins";
                var activeSuperAdmin = await masterConn.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM super_admins WHERE super_admin_id=@userId AND status=1 AND deleted_at IS NULL;",
                    new { userId }, cancellationToken: context.RequestAborted));
                if (activeSuperAdmin == 1)
                {
                    var saRoles = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "SUPER_ADMIN" };
                    context.Items[ActiveRolesItem] = saRoles;
                    context.Items[SuperAdminItem] = true;
                    context.Items[CurrentCollegeItem] = tenantContext.CollegeId;
                    context.Items[AssignedCollegeItem] = tenantContext.CollegeId;
                    return true;
                }

                await Deny(context, StatusCodes.Status401Unauthorized, "The Super Admin account is inactive or no longer exists.");
                return false;
            }

            activeConnectionString = tenantConnections.GetConnectionString();
            await using var connection = await tenantConnections.OpenConnectionAsync(context.RequestAborted);
            dependency = "active-account/users";
            var collegeId = await connection.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT college_id FROM users WHERE user_id=@userId AND status=1 AND deleted_at IS NULL LIMIT 1;",
                new { userId }, cancellationToken: context.RequestAborted));
            var accountExists = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM users WHERE user_id=@userId AND status=1 AND deleted_at IS NULL;",
                new { userId }, cancellationToken: context.RequestAborted));
            if (accountExists != 1)
            {
                await Deny(context, StatusCodes.Status401Unauthorized, "The account is inactive or no longer exists.");
                return false;
            }

            const string rolesSql = """
                SELECT DISTINCT UPPER(TRIM(r.role_code))
                FROM user_roles ur
                INNER JOIN roles r ON r.role_id=ur.role_id
                WHERE ur.user_id=@userId AND ur.status=1 AND ur.removed_at IS NULL
                  AND r.status=1 AND r.deleted_at IS NULL;
                """;
            dependency = "active-roles/user_roles+roles";
            var rawRoleCodes = await connection.QueryAsync<string>(new CommandDefinition(rolesSql, new { userId }, cancellationToken: context.RequestAborted));
            var roleCodes = rawRoleCodes.Select(CanonicalRoleCode.Normalize).ToHashSet(StringComparer.OrdinalIgnoreCase);
            var endpointController = context.GetEndpoint()?.Metadata.GetMetadata<Microsoft.AspNetCore.Mvc.Controllers.ControllerActionDescriptor>()
                ?.ControllerTypeInfo.AsType();
            if (StaffWorkspace.Applies(roleCodes) && module == "inventory_management" &&
                (endpointController == typeof(BTech.Controllers.V1.InventoryFinanceController) ||
                 (HttpMethods.IsGet(context.Request.Method) &&
                  endpointController == typeof(BTech.Controllers.V1.InventoryOperationsController) &&
                  System.Text.RegularExpressions.Regex.IsMatch(path, @"^/api/v1/inventory/(?:vendors|purchase-orders(?:/\d+)?|goods-receipts(?:/\d+)?)$", System.Text.RegularExpressions.RegexOptions.IgnoreCase))))
                module = "fees";
            context.Items[ActiveRolesItem] = roleCodes;
            context.Items[SuperAdminItem] = roleCodes.Contains("SUPER_ADMIN");
            if (roleCodes.Contains("SUPER_ADMIN"))
            {
                context.Items[CurrentCollegeItem] = collegeId;
                context.Items[AssignedCollegeItem] = collegeId;
                return true;
            }

            if (path.Equals("/api/v1/subscriptions", StringComparison.OrdinalIgnoreCase) ||
                path.StartsWith("/api/v1/subscriptions/", StringComparison.OrdinalIgnoreCase))
            {
                await Deny(context, StatusCodes.Status403Forbidden, "Only Platform Super Admins may manage subscriptions.");
                return false;
            }

            if (roleCodes.Contains("COLLEGE_ADMIN"))
            {
                var assignment = await connection.QuerySingleAsync<CollegeAdminAssignment>(new CommandDefinition(
                    "sp_cms_college_admin_assignment", new { p_user_id = userId },
                    commandType: CommandType.StoredProcedure, cancellationToken: context.RequestAborted));
                if (assignment.ActiveAssignments != 1 || !assignment.CollegeId.HasValue)
                {
                    _logger.LogWarning("College Admin assignment denied. UserId={UserId}, PrimaryCollegeId={PrimaryCollegeId}, ActiveAssignments={ActiveAssignments}, TraceId={TraceId}",
                        userId, collegeId, assignment.ActiveAssignments, context.TraceIdentifier);
                    await Deny(context, StatusCodes.Status403Forbidden,
                        "College Admin requires exactly one active college assignment. Ask Super Admin to review college assignments.");
                    return false;
                }
                if (collegeId != assignment.CollegeId)
                    _logger.LogWarning("Account primary college differs from active assignment. UserId={UserId}, PrimaryCollegeId={PrimaryCollegeId}, AssignedCollegeId={AssignedCollegeId}, TraceId={TraceId}",
                        userId, collegeId, assignment.CollegeId, context.TraceIdentifier);
                // The active mapping, not a stale users.college_id or JWT claim,
                // is authoritative for a College Admin's selected tenant.
                collegeId = assignment.CollegeId;
            }
            context.Items[CurrentCollegeItem] = collegeId;
            context.Items[AssignedCollegeItem] = collegeId;

            if (path.Equals("/api/v1/account/profile", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/api/v1/profile/photo", StringComparison.OrdinalIgnoreCase) ||
                (path.Equals("/api/v1/profile", StringComparison.OrdinalIgnoreCase) &&
                 (HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsPatch(context.Request.Method))))
            {
                return true;
            }

            if (module == null)
            {
                // Fail closed for unclassified API endpoints. Explicit exemptions above
                // are limited to authentication and infrastructure endpoints.
                _logger.LogWarning("API permission mapping missing. UserId={UserId}, Method={Method}, Path={Path}, CorrelationId={CorrelationId}",
                    userId, context.Request.Method, path, context.TraceIdentifier);
                await Deny(context, StatusCodes.Status403Forbidden, "No permission mapping exists for this API endpoint.");
                return false;
            }
            // A student assignment always restricts the account to the student portal,
            // even when another non-super-admin role contains administrative grants.
            var studentLibraryRead = HttpMethods.IsGet(context.Request.Method) && (path.ToLowerInvariant() is "/api/v1/library/books"
         or "/api/v1/library/categories"
         or "/api/v1/library/issues"
         or "/api/v1/library/fines"
         or "/api/v1/library/settings");

            if (roleCodes.Contains("STUDENT") &&
                (module == "library" ? !studentLibraryRead :
                    !StudentModules.Contains(module) && !IsStudentPlacementRequest(context.Request.Method, path) && !IsStudentTransportRequest(context.Request.Method, path)))
            {
                await Deny(context, StatusCodes.Status403Forbidden,
                    "Student accounts may only access student-portal modules.");
                return false;
            }
            // Resolve academic setup records and explicit college selections against live ownership.
            // Mapped College Admin access still requires the selected college permission matrix.
            dependency = "academic-record-ownership";
            var referenceScope = await AcademicSetupCollegeScope.ResolveAsync(connection, context, module);
            if (referenceScope.Error != null)
            {
                await Deny(context, StatusCodes.Status403Forbidden, referenceScope.Error);
                return false;
            }
            if (selectedAcademicCollege.HasValue && referenceScope.CollegeId.HasValue &&
                selectedAcademicCollege != referenceScope.CollegeId)
            {
                await Deny(context, StatusCodes.Status403Forbidden, "The selected records do not belong to the selected college.");
                return false;
            }
            selectedAcademicCollege ??= referenceScope.CollegeId;
            // A College Admin has one verified tenant; a selected academic
            // college may never switch the request into another tenant.

            if (selectedAcademicCollege.HasValue && selectedAcademicCollege != collegeId)
            {
                _logger.LogWarning("College ownership denied. UserId={UserId}, PrimaryCollegeId={PrimaryCollegeId}, RequestedCollegeId={RequestedCollegeId}, TraceId={TraceId}",
                    userId, collegeId, selectedAcademicCollege, context.TraceIdentifier);
                await Deny(context, StatusCodes.Status403Forbidden, "Cross-college access is not permitted. An active college assignment is required.");
                return false;
            }

            // A primary assignment or verified mapping is required.
            if (collegeId == null && !roleCodes.Contains("SUPER_ADMIN"))
            {
                await Deny(context, StatusCodes.Status403Forbidden, "A college-scoped account is required.");
                return false;
            }

            var column = action switch
            {
                "view" => "can_view",
                "create" => "can_create",
                "edit" => "can_edit",
                "delete" => "can_delete",
                "export" => "can_export",
                _ => "can_view"
            };
            // A college-scoped row overrides the global row for the same role/module.
            // This allows College Admin to grant/revoke only within their own college.
            // Default only the student's own placement endpoints to view when
            // no role policy exists. Explicit college/global denies still apply.
            var studentPlacementView = module == "placement" && action == "view" &&
                roleCodes.Contains("STUDENT") && IsStudentPlacementRequest(context.Request.Method, path);
            var studentTransportView = module == "transport" && action == "view" &&
                roleCodes.Contains("STUDENT") && IsStudentTransportRequest(context.Request.Method, path);
            // Customer discovery is self-service for existing authenticated
            // college users. It must remain GET-only; checkout/order writes
            // continue through their normal permission and ownership checks.
            var customerCanteenRead = HttpMethods.IsGet(context.Request.Method) &&
                roleCodes.Any(code => code is "STUDENT" or "FACULTY" or "NON_TEACHING") &&
                module is "canteen-outlets" or "canteen-menu" or "canteen-categories";
            var granted = customerCanteenRead ? 1 : 0;
            var permissionSql = $"""
                SELECT COALESCE(MAX(CASE
                    WHEN scoped.role_permission_id IS NOT NULL THEN scoped.{column}
                    WHEN (@studentPlacementView=1 OR @studentTransportView=1) AND r.role_code='STUDENT'
                         AND global_permission.role_permission_id IS NULL THEN 1
                    ELSE COALESCE(global_permission.{column},0)
                END),0)
                FROM user_roles ur
                INNER JOIN roles r ON r.role_id=ur.role_id
                LEFT JOIN permission_modules pm ON pm.module_key=@module AND pm.status=1
                LEFT JOIN role_permissions scoped
                  ON scoped.role_id=r.role_id AND LOWER(scoped.module_key)=LOWER(@module)
                 AND scoped.college_id=@collegeId
                LEFT JOIN role_permissions global_permission
                  ON global_permission.role_id=r.role_id AND LOWER(global_permission.module_key)=LOWER(@module)
                 AND global_permission.college_id IS NULL
                WHERE ur.user_id=@userId AND ur.status=1 AND ur.removed_at IS NULL
                  AND r.status=1 AND r.deleted_at IS NULL
                  AND (r.college_id IS NULL OR r.college_id=@collegeId)
                  AND (pm.module_key IS NOT NULL OR LOWER(@module) LIKE 'canteen-%');
                """;
            dependency = "role-permissions/permission_modules+role_permissions";
            if (!customerCanteenRead)
                granted = await connection.ExecuteScalarAsync<int>(new CommandDefinition(permissionSql, new { userId, module, collegeId, studentPlacementView, studentTransportView }, cancellationToken: context.RequestAborted));
            dependency = "user-permissions/user_module_permissions";
            var userOverride = await connection.ExecuteScalarAsync<int?>(new CommandDefinition(
                $"SELECT {column} FROM user_module_permissions WHERE user_id=@userId AND college_id=@collegeId AND module_key=@module",
                new { userId, collegeId, module }, cancellationToken: context.RequestAborted));
            // User settings can narrow the live role ceiling, never elevate it.
            if (userOverride.HasValue && userOverride != 1) granted = 0;
            if (StaffWorkspace.Applies(roleCodes) && (module is "fees" or "faculty_payroll" ||
                (module == "faculty_attendance" && path.StartsWith("/api/v1/faculty-attendance/self/", StringComparison.OrdinalIgnoreCase))))
            {
                dependency = "staff-workspace/designation";
                var designation = await StaffWorkspace.DesignationAsync(connection, userId, collegeId,
                    tenantContext.CollegeId, context.RequestAborted);
                var rights = await StaffWorkspace.AccessAsync(connection, userId, collegeId, designation,
                    roleCodes, context.RequestAborted);
                // The personal payslip tab shares this endpoint with the payroll register.
                var personalPayslips = path.TrimEnd('/').Equals("/api/v1/faculty-payroll/payslips", StringComparison.OrdinalIgnoreCase)
                    && context.Request.Query["management"] != "true";
                if (!personalPayslips && StaffWorkspace.Allows(rights, context.Request.Method, path) && (userOverride is null or 1))
                {
                    granted = 1;
                    context.Items[StaffWorkspace.AuthorizedItem] =
                        new StaffWorkspace.Authorization(module, action, collegeId!.Value, userId);
                }
                else if (module == "fees" && (rights?.Fees != true || action != "view"))
                    granted = 0;
            }
            // Placement coordinators use the same self-service attendance and leave
            // records as other employees. Keep this exception limited to signed-in
            // employee routes; controller queries still bind every read/write to Actor.
            if (StaffWorkspace.Applies(roleCodes) && (module is "faculty_attendance" or "faculty_leaves"))
            {
                dependency = "staff-workspace/placement-coordinator-self-service";
                var designation = await StaffWorkspace.DesignationAsync(connection, userId, collegeId,
                    tenantContext.CollegeId, context.RequestAborted);
                if (StaffWorkspace.IsPlacementCoordinator(designation) &&
                    IsPlacementCoordinatorSelfService(context.Request, module) && (userOverride is null or 1))
                {
                    granted = 1;
                    context.Items[StaffWorkspace.AuthorizedItem] =
                        new StaffWorkspace.Authorization(module, action, collegeId!.Value, userId);
                }
            }
            if (StaffWorkspace.Applies(roleCodes) && (module == "placement" ||
                (module == "students" && HttpMethods.IsGet(context.Request.Method))))
            {
                dependency = "staff-workspace/designation";
                var designation = await StaffWorkspace.DesignationAsync(connection, userId, collegeId,
                    tenantContext.CollegeId, context.RequestAborted);
                if (StaffWorkspace.IsPlacementCoordinator(designation) && (userOverride is null or 1))
                {
                    granted = 1;
                    context.Items[StaffWorkspace.AuthorizedItem] =
                        new StaffWorkspace.Authorization(module, action, collegeId!.Value, userId);
                }
            }
            if (StaffWorkspace.Applies(roleCodes) && module == "hostel")
            {
                dependency = "staff-workspace/designation";
                var designation = await StaffWorkspace.DesignationAsync(connection, userId, collegeId,
                    tenantContext.CollegeId, context.RequestAborted);
                if (StaffWorkspace.IsHostelStaff(designation) && (userOverride is null or 1))
                {
                    granted = 1;
                    context.Items[StaffWorkspace.AuthorizedItem] =
                        new StaffWorkspace.Authorization(module, action, collegeId!.Value, userId);
                }
            }
            _logger.LogWarning(
    "PERMISSION DEBUG: UserId={UserId}, CollegeId={CollegeId}, Module={Module}, Action={Action}, Column={Column}, Granted={Granted}, UserOverride={UserOverride}, Roles={Roles}",
    userId,
    collegeId,
    module,
    action,
    column,
    granted,
    userOverride,
    string.Join(",", roleCodes));
            // A verified College Admin may read the assigned college's own
            // metadata even when no role_permissions(colleges, can_view) row
            // exists. Scope/ownership checks above run first. Other college
            // module resources, edits, exports and creations retain grants.
            if (roleCodes.Contains("COLLEGE_ADMIN") && !roleCodes.Contains("STUDENT") &&
                module == "colleges" && action == "view" &&
                IsCollegeMetadataRead(context.Request.Method, path))
                granted = 1;
            if (roleCodes.Contains("LIBRARIAN") && module == "library")
                granted = 1;
            // Teaching and other employee self-service routes are actor-bound in the
            // controller/service. Grant only the exact reads and response actions below;
            // this does not grant meeting or leave management permissions.
            if (!roleCodes.Contains("STUDENT") &&
                module == "meetings_events" &&
                IsEmployeeMeetingSelfService(context.Request))
                granted = 1;
            if (!roleCodes.Contains("STUDENT") &&
                module == "faculty_leaves" &&
                IsEmployeeLeaveSelfService(context.Request))
                granted = 1;
            // Faculty mentoring is a self-service, college-scoped read endpoint.
            // It uses the faculty assignment scope in the stored procedure rather
            // than the placement administration permission matrix.
            if (roleCodes.Contains("FACULTY") && module == "placement" &&
                path.StartsWith("/api/v1/teaching-faculty/me/placement-mentoring", StringComparison.OrdinalIgnoreCase) &&
                (HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsPatch(context.Request.Method)))
                granted = 1;
            // Employee (faculty & non-teaching staff) payslip access is self-service.
            // The controller passes the actor's user ID to sp_payroll_read for non-admins
            // and ForeignRecordScopeFilter verifies ownership on detail reads, restricting
            // rows to the authenticated employee. Never grant payroll writes here.
            if (!roleCodes.Contains("STUDENT") &&
                module == "faculty_payroll" &&
                HttpMethods.IsGet(context.Request.Method) &&
                (path.Equals("/api/v1/faculty-payroll/payslips", StringComparison.OrdinalIgnoreCase) ||
                 path.Equals("/api/v1/faculty-payroll/mine", StringComparison.OrdinalIgnoreCase) ||
                 path.Equals("/api/v1/faculty-payroll/my-summary", StringComparison.OrdinalIgnoreCase) ||
                 System.Text.RegularExpressions.Regex.IsMatch(path, @"^/api/v1/faculty-payroll/(?:my-payslips/)?\d+(?:/payslip/pdf)?$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)))
                granted = 1;
            // HOD workspace endpoints are already protected by the HOD controller role
            // and enforce the actor's mapped department in IHodService/BranchesAsync.
            // They must not depend on separate admin-module grants such as departments,
            // timetable, or rooms, which otherwise block the HOD's own workspace.
            if (roleCodes.Contains("HOD") && (userOverride is null or 1) && collegeId is > 0 &&
                path.StartsWith("/api/v1/hod/", StringComparison.OrdinalIgnoreCase))
            {
                granted = 1;
                context.Items[StaffWorkspace.AuthorizedItem] =
                    new StaffWorkspace.Authorization("faculty_directory", action, collegeId!.Value, userId);
            }
            // Employee self-service inventory routes (my assets, returns, maintenance reports,
            // and own consumable supply requests) are strictly scoped to ActorId + CollegeId + CampusId
            // in the repository and never expose admin inventory mutations or other users' records.
            if (!roleCodes.Contains("STUDENT") &&
                module == "inventory_management" &&
                IsEmployeeInventorySelfService(context.Request.Method, path))
                granted = 1;
            if (!roleCodes.Contains("STUDENT") &&
                module == "transport" &&
                IsStaffTransportDutyRequest(context.Request.Method, path))
                granted = 1;
            // Employee self-service attendance punch (own check-in / check-out) and own leave apply/cancel
            // are strictly scoped to the authenticated actor in their controllers.
            if (!roleCodes.Contains("STUDENT") &&
                (userOverride is null or 1) &&
                ((module == "faculty_attendance" &&
                  ((HttpMethods.IsPost(context.Request.Method) && path.Equals("/api/v1/faculty-attendance/self/check-in", StringComparison.OrdinalIgnoreCase)) ||
                   (HttpMethods.IsPut(context.Request.Method) && path.Equals("/api/v1/faculty-attendance/self/check-out", StringComparison.OrdinalIgnoreCase)))) ||
                 (module == "faculty_leaves" &&
                  ((HttpMethods.IsPost(context.Request.Method) && path.Equals("/api/v1/faculty-leave/requests", StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(context.Request.Query["self"], "true", StringComparison.OrdinalIgnoreCase)) ||
                   (HttpMethods.IsPut(context.Request.Method) && path.Equals("/api/v1/faculty-leave/self/cancel", StringComparison.OrdinalIgnoreCase))))))
                granted = 1;

            // Canteen employees use the same actor-bound self-service attendance
            // controller as other employees. Their operational roles are not
            // necessarily represented by NON_TEACHING in the live role matrix,
            // so permit only the exact personal endpoints here. This does not
            // grant attendance administration or access to another employee's
            // records; the controller resolves the authenticated actor.
            if ((roleCodes.Contains("CASHIER") || roleCodes.Contains("CANTEEN_CASHIER") ||
                 roleCodes.Contains("CANTEEN_CHEF") || roleCodes.Contains("CANTEEN_STAFF")) &&
                (userOverride is null or 1) && module == "faculty_attendance" &&
                ((HttpMethods.IsGet(context.Request.Method) &&
                  path.Equals("/api/v1/faculty-attendance/self", StringComparison.OrdinalIgnoreCase)) ||
                 (HttpMethods.IsPost(context.Request.Method) &&
                  path.Equals("/api/v1/faculty-attendance/self/check-in", StringComparison.OrdinalIgnoreCase)) ||
                 (HttpMethods.IsPut(context.Request.Method) &&
                  path.Equals("/api/v1/faculty-attendance/self/check-out", StringComparison.OrdinalIgnoreCase))))
                granted = 1;
            if (granted != 1)
            {
                _logger.LogWarning("Module permission denied. UserId={UserId}, CollegeId={CollegeId}, Module={Module}, Action={Action}, Method={Method}, Path={Path}, CorrelationId={CorrelationId}",
                    userId, collegeId, module, action, context.Request.Method, path, context.TraceIdentifier);
                await Deny(context, StatusCodes.Status403Forbidden, "You do not have permission to perform this action.");
                return false;
            }

            // For college-scoped accounts, reject explicit attempts to select a different
            // college through a query parameter. Row-level ownership must additionally be
            // enforced by the endpoint/service when resolving individual records.
            if (!roleCodes.Contains("SUPER_ADMIN") && collegeId.HasValue &&
                context.Request.Query.TryGetValue("collegeId", out var requestedCollege) &&
                long.TryParse(requestedCollege.ToString(), out var requestedId) && requestedId != collegeId.Value)
            {
                _logger.LogWarning("Cross-college query denied. UserId={UserId}, AuthorizedCollegeId={AuthorizedCollegeId}, RequestedCollegeId={RequestedCollegeId}, RoleCodes={RoleCodes}, TraceId={TraceId}", userId, collegeId, requestedId, string.Join(",", roleCodes), context.TraceIdentifier);
                await Deny(context, StatusCodes.Status403Forbidden, "Cross-college access is not permitted.");
                return false;
            }

            if (!roleCodes.Contains("SUPER_ADMIN") && collegeId.HasValue &&
                await HasCrossCollegeBodyAsync(context, collegeId.Value))
            {
                _logger.LogWarning("Cross-college body denied. UserId={UserId}, AuthorizedCollegeId={AuthorizedCollegeId}, RoleCodes={RoleCodes}, TraceId={TraceId}", userId, collegeId, string.Join(",", roleCodes), context.TraceIdentifier);
                await Deny(context, StatusCodes.Status403Forbidden, "Cross-college access is not permitted.");
                return false;
            }
            // Shared finance reads require the live role grant and all college checks above.
            if (granted == 1 && collegeId is > 0 && roleCodes.Contains("COLLEGE_ADMIN") &&
                !roleCodes.Contains("STUDENT") && HttpMethods.IsGet(context.Request.Method) &&
                module == "fees" && action == "view" &&
                (context.Request.Path.StartsWithSegments("/api/v1/fee-accounting") ||
                 context.Request.Path.StartsWithSegments("/api/v1/fee-finance")))
            {
                context.Items[StaffWorkspace.AuthorizedItem] =
                    new StaffWorkspace.Authorization(module, action, collegeId.Value, userId);
            }
            return true;
        }
        catch (MySqlException ex)
        {
            throw new AuthorizationDependencyException(ex, dependency, activeConnectionString);
        }
    }

    private static bool IsAuthenticationOrInfrastructurePath(string path) =>
        path.Equals("/api/auth/me/access", StringComparison.OrdinalIgnoreCase) ||
        path.StartsWith("/api/v1/auth/", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/api/v1/auth", StringComparison.OrdinalIgnoreCase) ||
        path.StartsWith("/api/health", StringComparison.OrdinalIgnoreCase) ||
        path.StartsWith("/api/swagger", StringComparison.OrdinalIgnoreCase);

    private static bool IsCollegeMetadataRead(string method, string path)
    {
        if (!HttpMethods.IsGet(method) && !HttpMethods.IsHead(method)) return false;
        if (path.Equals("/api/v1/colleges", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/v1/colleges/search", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/v1/colleges/my-college", StringComparison.OrdinalIgnoreCase)) return true;
        const string prefix = "/api/v1/colleges/";
        return path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) &&
            long.TryParse(path[prefix.Length..], out var id) && id > 0;
    }

    internal static bool IsSyllabusPortalDownload(HttpRequest request) =>
        (request.Path.Value ?? "").StartsWith("/api/v1/syllabus-documents/", StringComparison.OrdinalIgnoreCase) &&
        string.Equals(request.Query["portal"].ToString(), "true", StringComparison.OrdinalIgnoreCase);

    private static bool IsStudentPlacementApplyPath(string path) =>
        path.ToLowerInvariant().Split('/') is ["", "api", "v1", "student-portal", "placements", "drives", var driveId, "applications"]
        && long.TryParse(driveId, out var id) && id > 0;

    private static bool IsPlacementCoordinatorSelfService(HttpRequest request, string module)
    {
        var method = request.Method;
        var path = request.Path.Value ?? string.Empty;
        if (module == "faculty_attendance")
            return (HttpMethods.IsGet(method) && path.Equals("/api/v1/faculty-attendance/self", StringComparison.OrdinalIgnoreCase)) ||
                (HttpMethods.IsPost(method) && path.Equals("/api/v1/faculty-attendance/self/check-in", StringComparison.OrdinalIgnoreCase)) ||
                (HttpMethods.IsPut(method) && path.Equals("/api/v1/faculty-attendance/self/check-out", StringComparison.OrdinalIgnoreCase));

        var isSelfQuery = string.Equals(request.Query["self"].ToString(), "true", StringComparison.OrdinalIgnoreCase);
        return (HttpMethods.IsGet(method) && isSelfQuery &&
                (path.Equals("/api/v1/faculty-leave/requests", StringComparison.OrdinalIgnoreCase) ||
                 path.Equals("/api/v1/faculty-leave/balances", StringComparison.OrdinalIgnoreCase))) ||
            (HttpMethods.IsPost(method) && isSelfQuery &&
                path.Equals("/api/v1/faculty-leave/requests", StringComparison.OrdinalIgnoreCase)) ||
            (HttpMethods.IsPut(method) && path.Equals("/api/v1/faculty-leave/self/cancel", StringComparison.OrdinalIgnoreCase));
    }

    private static bool IsEmployeeMeetingSelfService(HttpRequest request)
    {
        var path = request.Path.Value ?? string.Empty;
        if (HttpMethods.IsGet(request.Method))
            return path.Equals("/api/v1/teaching-faculty/me/meetings", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/api/v1/teaching-faculty/me/events", StringComparison.OrdinalIgnoreCase);
        if (HttpMethods.IsPatch(request.Method))
        {
            const string prefix = "/api/v1/teaching-faculty/me/meetings/";
            return path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) &&
                path[prefix.Length..].EndsWith("/response", StringComparison.OrdinalIgnoreCase);
        }
        return false;
    }

    private static bool IsEmployeeLeaveSelfService(HttpRequest request)
    {
        var path = request.Path.Value ?? string.Empty;
        var isSelf = string.Equals(request.Query["self"].ToString(), "true", StringComparison.OrdinalIgnoreCase);
        if (HttpMethods.IsGet(request.Method))
            return path.Equals("/api/v1/faculty-leave/requests", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/api/v1/faculty-leave/balances", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/api/v1/faculty-leave/types", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/api/v1/faculty-leave/policies", StringComparison.OrdinalIgnoreCase);
        if (HttpMethods.IsPost(request.Method))
            return isSelf && path.Equals("/api/v1/faculty-leave/requests", StringComparison.OrdinalIgnoreCase);
        return HttpMethods.IsPut(request.Method) &&
            path.Equals("/api/v1/faculty-leave/self/cancel", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsStudentPlacementRequest(string method, string path) =>
        (HttpMethods.IsGet(method) &&
         (path.Equals("/api/v1/student-portal/placements", StringComparison.OrdinalIgnoreCase) ||
          path.Equals("/api/v1/student-portal/placements/training-resources", StringComparison.OrdinalIgnoreCase))) ||
        (HttpMethods.IsPost(method) && (IsStudentPlacementApplyPath(path) || IsStudentPlacementActionPath(path))) ||
        (HttpMethods.IsGet(method) && IsStudentPlacementResourcePath(path));

    private static bool IsStudentPlacementActionPath(string path) =>
        path.ToLowerInvariant().Split('/') is ["", "api", "v1", "student-portal", "placements", "applications", var appId, "offer-response" or "withdraw"] &&
        long.TryParse(appId, out var id) && id > 0;

    private static bool IsStudentPlacementResourcePath(string path) =>
        path.Equals("/api/v1/placement-drive-papers/student", StringComparison.OrdinalIgnoreCase) ||
        path.ToLowerInvariant().Split('/') is ["", "api", "v1", "placement-drive-papers", "student", var resourceId, "download"] &&
        long.TryParse(resourceId, out var id) && id > 0;

    private static string? ResolveModule(string path)
    {
        if (path.Equals("/api/v1/student-portal/placements", StringComparison.OrdinalIgnoreCase) ||
            IsStudentPlacementApplyPath(path) || IsStudentPlacementActionPath(path) || IsStudentPlacementResourcePath(path))
            return "placement";

        if (path.Equals("/api/v1/student-portal/examinations", StringComparison.OrdinalIgnoreCase))
            return "examinations";
        var p = path.ToLowerInvariant();
        if (p is "/api/v1/student-portal/assignments" ||
            p.StartsWith("/api/v1/student-portal/assignments/", StringComparison.Ordinal))
            return "materials";
        const string teachingSelf = "/api/v1/teaching-faculty/me/";
        if (p.StartsWith(teachingSelf, StringComparison.Ordinal))
        {
            return p[teachingSelf.Length..].Split('/')[0] switch
            {
                "identity" or "documents" => "my_profile",
                "dashboard" => "dashboard",
                "allocations" => "subjects",
                "students" => "student_profiles",
                "timetable" => "timetable",
                "attendance" => "faculty_attendance",
                "materials" or "assignments" => "materials",
                "notifications" => "notifications",
                "leave" => "faculty_leaves",
                "exams" or "exam-schedules" => "examinations",
                "electives" => "electives",
                "meetings" or "events" => "meetings_events",
                "placements" or "placement-mentoring" => "placement",
                _ => null
            };
        }
        // Classify the collection, so nested "students", "subjects", "rooms"
        // and "faculty" segments cannot change the permission being enforced.
        var parts = p.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var index = parts.Length > 1 && parts[1] == "v1" ? 2 : 1;
        var resource = parts.Length > index ? parts[index] : "";
        // Assignment discovery is a self-scope read used by Cashier, Chef and
        // Canteen Staff. It must not require the admin-only outlet-management
        // permission just because the URL is under /canteen-outlets.
        if (p.EndsWith("/canteen-outlets/my-assigned", StringComparison.OrdinalIgnoreCase))
            return "canteen-dashboard";
        if (parts is ["api","v1","hod",var area,..])
            return area switch
            {
                "my-departments" => "departments",
                "dashboard" => "dashboard",
                "faculty" or "workspace" or "faculty-requests" or "academic-reviews" or "academic-snapshot" => "faculty_directory",
                "faculty-inbox" => "subjects",
                "reports" or "admin-reports" => "departments",
                "timetable" or "rooms" => "faculty_directory",
                "students" or "follow-ups" => "student_profiles",
                "attendance" => "student_attendance",
                "exam-coordination" => "examinations",
                _ => null
            };
        if (resource == "elective-proposals") return "electives";
        if (resource == "transport") return "transport";
        if (parts is ["api","v1","student-portal","elective-preferences",..]) return "subjects";
        var mapped = resource switch
        {
            "exam-attendance" or "exam-monitoring" or "exam-incidents" => "examinations",
            "canteen-dashboard" or "canteen-dashboards" => "canteen-dashboard",
            "canteen-menu" or "canteen-menus" => "canteen-menu",
            "canteen-orders" or "canteen-order" => "canteen-orders",
            "canteen-outlets" or "canteen-outlet" => "canteen-outlets",
            // Categories are read-only menu metadata for kitchen stations. Use
            // the existing canteen-menu permission so Chef does not need an
            // unrelated administration permission just to render the KDS.
            "canteen-categories" or "canteen-category" => "canteen-menu",
            "canteen-inventory" or "canteen-inventories" => "canteen-inventory",
            "canteen-feedback" or "canteen-feedback-tickets" => "canteen-feedback",
            "canteen-wallets" or "canteen-wallet" => "canteen-wallets",
            "canteen-settings" or "canteen-setting" => "canteen-settings",
            "canteen-reports" or "canteen-report" => "canteen-reports",
            "canteen-payments" or "canteen-payment" => "canteen-pos",
            "lab-assistant" => "lab_operations",
            "campuses" or "campus-workspace" => "colleges",
            "results" or "grades" or "grade-policies" => "results",
            "marks" => "marks",
            "syllabi" when p == "/api/v1/syllabi/published" => "syllabus_management",
            "syllabi" or "syllabus-documents" => "syllabus_management",
            "exams" or "exam-types" or "exam-schedules" => "examinations",
            "electives" or "elective-approvals" or "elective-allocations" or "student-electives" => "electives",
            "credits" or "credit-configurations" or "credit-registrations" => "credits",
            "timetables" or "timetable-entries" or "timetable-management" => "timetable",
            "library" => "library",
            "hostel" => "hostel",
            "inventory" => "inventory_management",
                "placements" or "placement-mentoring" => "placement",
            "meetings" or "events" => "meetings_events",
            "student-portal" when p == "/api/v1/student-portal/events" ||
                p.StartsWith("/api/v1/student-portal/events/", StringComparison.Ordinal) => "notifications",
            "faculty-attendance" => "faculty_attendance",
            "faculty-leave" => "faculty_leaves",
            "faculty-payroll" => "faculty_payroll",
            "faculty" or "faculty-profile" or "faculty-documents" or "faculty-subject-allocations" or "lab-assistant-allocations" => "faculty_directory",
            "student-attendance" => "student_attendance",
            "student-admissions" or "admissions" => "student_admissions",
            "promotions" => "student_promotions",
            "academic-fee-plans" or "fee-students" or "fee-structures" or "fee-categories" or "fee-components" or "fee-assignments" or "fee-collection" or "hostel-fees" or "transport-fees" => "fees",
            _ => null
        };
        if (mapped != null) return mapped;
        if (p.StartsWith("/api/v1/academic-fee-plans", StringComparison.Ordinal)) return "fees";
        if (p == "/api/v1/admin/users" || p.StartsWith("/api/v1/admin/users/", StringComparison.Ordinal) ||
            p == "/api/v1/admin/roles" || p.StartsWith("/api/v1/admin/roles/", StringComparison.Ordinal)) return "roles_permissions";
        if (p.Contains("access-governance") || p.StartsWith("/api/roles") || p.Contains("role-permission") || p.Contains("screen-exports/role")) return "roles_permissions";
        if (p.Contains("academic-year")) return "academic_years";
        if (p.Contains("dashboard")) return "dashboard";
        if (p.Contains("notification")) return "notifications";
        if (p.Contains("my-profile") || p.Contains("/profile/me") || p.Contains("/myprofile")) return "my_profile";
        if (p.Contains("academic-level") || p.Contains("academic-setting") || p.Contains("college-setting")) return "academic_settings";
        if (p.Contains("access-request") || p.Contains("activity-log")) return "roles_permissions";
        if (p.Contains("credential")) return "roles_permissions";
        if (p.Contains("demo-request")) return "colleges";
        if (p.Contains("subscription")) return "colleges";
        if (p.Contains("college-user") || p.Contains("college-user-mapping")) return "colleges";
        if (p.Contains("college") || p.Contains("campus")) return "colleges";
        if (p.Contains("department")) return "departments";
        if (p.Contains("course-semester") || p.Contains("course-semester-mapping")) return "courses";
        if (p.Contains("course-structure")) return "courses";
        if (p.Contains("course")) return "courses";
        if (p.Contains("branch")) return "branches";
        if (p.Contains("semester")) return "semesters";
        if (p.Contains("section")) return "sections";
        if (p.Contains("room")) return "rooms";
        if (p.Contains("subject")) return "subjects";
        if (p.Contains("timetable")) return "timetable";
        if (p.Contains("credit")) return "credits";
        if (p.Contains("elective")) return "electives";
        if (p.Contains("material")) return "materials";
        if (p.Contains("faculty-attendance") || p.Contains("facultyattendance") || (p.Contains("faculty") && p.Contains("attendance"))) return "faculty_attendance";
        if (p.Contains("faculty-leave") || p.Contains("leave-request") || (p.Contains("faculty") && p.Contains("leave"))) return "faculty_leaves";
        if (p.Contains("payroll")) return "faculty_payroll";
        if (p.Contains("faculty")) return "faculty_directory";
        if (p.Contains("admission")) return "student_admissions";
        if (p.Contains("student-attendance") || p.Contains("studentattendance")) return "student_attendance";
        if (p.Contains("attendance")) return "student_attendance";
        if (p.Contains("promotion")) return "student_promotions";
        if (p.StartsWith("/api/v1/fee-", StringComparison.Ordinal)) return "fees";
        if (p.Contains("student-profile") || p.Contains("studentprofiles") || p.Contains("student-academic") || p.Contains("student-parent") || p.Contains("/students")) return "student_profiles";
        if (p.Contains("student")) return "student_profiles";
        if (p.Contains("examination") || p.Contains("/exams") || p.Contains("exam-schedule") || p.Contains("exam-type") || p.Contains("grade-policy")) return "examinations";
        if (p.Contains("mark")) return "marks";
        if (p.StartsWith("/api/v1/grades", StringComparison.Ordinal)) return "results";
        if (p.Contains("result")) return "results";
        if (p.Contains("fee") || p.Contains("hostel-fee") || p.Contains("transport-fee")) return "fees";
        if (p.Contains("library")) return "library";
        if (p.Contains("/announcements/manage")) return "meetings_events";
        if (p.Contains("/announcements")) return "notifications";
        if (p.Contains("meeting") || p.Contains("event")) return "meetings_events";
        if (p.Contains("placement")) return "placement";
        if (p.Contains("profile")) return "my_profile";
        if (p.Contains("academic-setting")) return "academic_settings";
        if (p.Contains("export") || p.Contains("screen-exports")) return InferExportModule(p);
        return null;
    }

    private static string? InferExportModule(string path)
    {
        if (path.Contains("student")) return "student_profiles";
        if (path.Contains("faculty")) return "faculty_directory";
        if (path.Contains("subject")) return "subjects";
        if (path.Contains("attendance")) return "student_attendance";
        if (path.Contains("fee")) return "fees";
        if (path.Contains("result") || path.Contains("mark")) return "results";
        return null;
    }

    private static string ResolveAction(string method, string path)
    {
        // Self-service applications use the Placement view grant. The service
        // resolves the authenticated student's own record before saving.
        if (IsStudentPlacementRequest(method, path)) return "view";
        if (path.Contains("export", StringComparison.OrdinalIgnoreCase) || path.Contains("download", StringComparison.OrdinalIgnoreCase)) return "export";
        var p = path.ToLowerInvariant();
        if (HttpMethods.IsPost(method) && System.Text.RegularExpressions.Regex.IsMatch(p, @"^/api/v1/canteen-wallets/topups/\d+/review$")) return "view";
        var assignmentPath = p.Split('/');
        if (HttpMethods.IsPut(method) && assignmentPath is ["","api","v1","student-portal","elective-preferences",_])
            return "view"; // Student can only update their own ballot within the open window.
        if (HttpMethods.IsPost(method) && assignmentPath is ["", "api", "v1", "student-portal", "assignments", var assignmentId, "submission"] &&
            long.TryParse(assignmentId, out var id) && id > 0)
            return "view"; // Students submit their own work under the assignment view grant. The service checks roster ownership.
        if (method.Equals("POST", StringComparison.OrdinalIgnoreCase) && p.StartsWith("/api/v1/academic-fee-plans/", StringComparison.Ordinal)) return "edit";
        if (method.Equals("POST", StringComparison.OrdinalIgnoreCase) && p.StartsWith("/api/v1/student-admissions/", StringComparison.Ordinal) && p.EndsWith("/fee-ledger", StringComparison.Ordinal)) return "edit";
        if (method.Equals("POST", StringComparison.OrdinalIgnoreCase) && p.StartsWith("/api/v1/faculty-leave/policies/", StringComparison.Ordinal) &&
            (p.EndsWith("/activate", StringComparison.Ordinal) || p.EndsWith("/deactivate", StringComparison.Ordinal))) return "edit";
        if ((method.Equals("PATCH", StringComparison.OrdinalIgnoreCase) || method.Equals("POST", StringComparison.OrdinalIgnoreCase)) &&
            p.StartsWith("/api/v1/announcements", StringComparison.Ordinal) &&
            (p.EndsWith("/read", StringComparison.Ordinal) || p.EndsWith("/unread", StringComparison.Ordinal) || p.EndsWith("/read-all", StringComparison.Ordinal)))
            return "view";
        if (method.Equals("POST", StringComparison.OrdinalIgnoreCase) &&
            (p.EndsWith("/resend-invitation", StringComparison.Ordinal) ||
             p.EndsWith("/resend-registration-email", StringComparison.Ordinal) ||
             p.EndsWith("/reset-password", StringComparison.Ordinal) ||
             p.EndsWith("/password-reset", StringComparison.Ordinal)))
            return "edit";
        if (method.Equals("POST", StringComparison.OrdinalIgnoreCase) &&
            (p.Contains("/search") || p.Contains("/filter") || p.Contains("/summary") || p.Contains("/query") || p.Contains("/list") || p.Contains("/preview") || p.Contains("/validate")))
            return "view";
        return method.ToUpperInvariant() switch
        {
            "GET" or "HEAD" => "view",
            "POST" => "create",
            "PUT" or "PATCH" => "edit",
            "DELETE" => "delete",
            _ => "view"
        };
    }

    private static async Task<bool> HasCrossCollegeBodyAsync(HttpContext context, long collegeId)
    {
        var request = context.Request;
        if (request.ContentLength is 0 ||
            request.ContentType?.Contains("application/json", StringComparison.OrdinalIgnoreCase) != true ||
            request.Method is "GET" or "HEAD") return false;
        if (request.ContentLength is > 4_194_304)
            throw new BadHttpRequestException("JSON request exceeds the college-scope validation limit.", StatusCodes.Status413PayloadTooLarge);

        request.EnableBuffering();
        try
        {
            using var document = await System.Text.Json.JsonDocument.ParseAsync(request.Body, cancellationToken: context.RequestAborted);
            request.Body.Position = 0;
            return ContainsDifferentCollege(document.RootElement, collegeId, 0);
        }
        catch (System.Text.Json.JsonException)
        {
            request.Body.Position = 0;
            return false; // Let model binding return the appropriate malformed-body response.
        }
        finally
        {
            if (request.Body.CanSeek) request.Body.Position = 0;
        }
    }

    // Inspect every college reference, including nested rows in bulk requests. A
    // malformed identifier must not silently turn into an unscoped write.
    private static bool ContainsDifferentCollege(System.Text.Json.JsonElement element, long collegeId, int depth)
    {
        if (depth > 32) return true;
        if (element.ValueKind == System.Text.Json.JsonValueKind.Array)
            return element.EnumerateArray().Any(item => ContainsDifferentCollege(item, collegeId, depth + 1));
        if (element.ValueKind != System.Text.Json.JsonValueKind.Object) return false;
        foreach (var property in element.EnumerateObject())
        {
            if (property.Name.Equals("collegeId", StringComparison.OrdinalIgnoreCase) ||
                property.Name.Equals("college_id", StringComparison.OrdinalIgnoreCase))
            {
                if (property.Value.ValueKind == System.Text.Json.JsonValueKind.Null) continue;
                if (!long.TryParse(property.Value.ToString(), out var supplied) || supplied != collegeId)
                    return true;
            }
            else if (ContainsDifferentCollege(property.Value, collegeId, depth + 1)) return true;
        }
        return false;
    }

    private static bool IsEmployeeInventorySelfService(string method, string path)
    {
        var normalized = path.TrimEnd('/');
        if (HttpMethods.IsGet(method))
        {
            return normalized.Equals("/api/v1/inventory/my-assets", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/inventory/my-assets/history", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/inventory/my-requests", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/inventory/requestable-items", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/inventory/issued-supplies", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/inventory/my-purchase-requests", StringComparison.OrdinalIgnoreCase)
                || System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^/api/v1/inventory/(?:my-assets|my-purchase-requests)/\d+$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        }
        if (HttpMethods.IsPatch(method))
        {
            return System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^/api/v1/inventory/my-assets/\d+/acknowledge$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        }
        if (HttpMethods.IsPost(method))
        {
            return normalized.Equals("/api/v1/inventory/my-purchase-requests", StringComparison.OrdinalIgnoreCase)
                || System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^/api/v1/inventory/my-assets/\d+/(?:return-request|maintenance-request)$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        }
        return false;
    }

    private static bool IsStudentTransportRequest(string method, string path)
        => HttpMethods.IsGet(method) &&
           path.TrimEnd('/').Equals("/api/v1/transport/student/details", StringComparison.OrdinalIgnoreCase);

    private static bool IsStaffTransportDutyRequest(string method, string path)
    {
        var normalized = path.TrimEnd('/');
        if (HttpMethods.IsGet(method))
        {
            return normalized.Equals("/api/v1/transport/staff/my-duty", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/transport/gps/live", StringComparison.OrdinalIgnoreCase)
                || normalized.Equals("/api/v1/transport/notifications", StringComparison.OrdinalIgnoreCase)
                || System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^/api/v1/transport/trips/\d+/attendance$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        }
        if (HttpMethods.IsPost(method))
        {
            return normalized.Equals("/api/v1/transport/gps/ping", StringComparison.OrdinalIgnoreCase)
                || System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^/api/v1/transport/trips/\d+/attendance$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        }
        if (HttpMethods.IsPut(method))
        {
            return System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^/api/v1/transport/trips/\d+/status$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        }
        return false;
    }

    private static async Task Deny(HttpContext context, int status, string message)
    {
        context.Response.StatusCode = status;
        context.Response.ContentType = "application/json";
        context.Response.Headers[RequestLoggingMiddleware.CorrelationHeader] = context.TraceIdentifier;
        await context.Response.WriteAsJsonAsync(new { success = false, message, statusCode = status, correlationId = context.TraceIdentifier });
    }
}
