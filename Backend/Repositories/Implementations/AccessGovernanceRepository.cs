using System.Collections.Concurrent;
using BTech.DTOs.AdminGovernance;
using BTech.Repositories;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class AccessGovernanceRepository : IAccessGovernanceRepository
{
    private static readonly ConcurrentDictionary<string, byte> _ensuredStudentAccessSchemas = new(StringComparer.OrdinalIgnoreCase);
    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
    private readonly ILogger<AccessGovernanceRepository> _logger;

    public AccessGovernanceRepository(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections, ILogger<AccessGovernanceRepository> logger)
    {
        _tenantConnections = tenantConnections;
        _logger = logger;
    }

    private MySqlConnection CreateConnection() => _tenantConnections.CreateConnection();

    public async Task<List<AccessRoleDto>> GetRolesAsync(string? search, string? category, byte? status, long? collegeId = null)
    {
        await using var connection = CreateConnection();
        var (hasStudentsTable, hasStudentAccessApprovalsTable) = await GetStudentSchemaFlagsAsync(connection);
        var sql = BuildRoleSelectSql(
            whereClause: """
                r.deleted_at IS NULL
                AND (@collegeId IS NULL OR r.college_id IS NULL OR r.college_id=@collegeId)
                AND (@status IS NULL OR r.status=@status)
                AND (@category IS NULL OR @category='' OR r.category=@category)
                """,
            orderByClause: "ORDER BY r.is_system DESC,r.role_name;",
            hasStudentsTable: hasStudentsTable,
            hasStudentAccessApprovalsTable: hasStudentAccessApprovalsTable);
        var rows = (await connection.QueryAsync<AccessRoleDto>(sql, new { category, status, collegeId })).ToList();
        foreach (var row in rows)
        {
            if (!string.IsNullOrWhiteSpace(row.Code))
                row.Code = System.Text.RegularExpressions.Regex.Replace(row.Code.Trim().ToUpperInvariant(), @"^COLLEGE_\d+_", string.Empty);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            rows = rows.Where(r =>
                (r.Name != null && r.Name.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Code != null && r.Code.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Description != null && r.Description.Contains(term, StringComparison.OrdinalIgnoreCase))
            ).ToList();
        }
        _logger.LogDebug("Loaded {Count} access roles. Category={Category}, Status={Status}", rows.Count, category, status);
        return rows;
    }

    public async Task<AccessRoleDto?> GetRoleAsync(long roleId, long? collegeId = null)
    {
        await using var connection = CreateConnection();
        var (hasStudentsTable, hasStudentAccessApprovalsTable) = await GetStudentSchemaFlagsAsync(connection);
        var sql = BuildRoleSelectSql(
            whereClause: """
                r.role_id=@roleId AND r.deleted_at IS NULL
                AND (@collegeId IS NULL OR r.college_id IS NULL OR r.college_id=@collegeId)
                """,
            orderByClause: ";",
            hasStudentsTable: hasStudentsTable,
            hasStudentAccessApprovalsTable: hasStudentAccessApprovalsTable);
        var role = await connection.QuerySingleOrDefaultAsync<AccessRoleDto>(sql, new { roleId, collegeId });
        if (role != null && !string.IsNullOrWhiteSpace(role.Code))
            role.Code = System.Text.RegularExpressions.Regex.Replace(role.Code.Trim().ToUpperInvariant(), @"^COLLEGE_\d+_", string.Empty);
        return role;
    }

    private static async Task<(bool HasStudentsTable, bool HasStudentAccessApprovalsTable)> GetStudentSchemaFlagsAsync(MySqlConnection connection)
    {
        var tables = (await connection.QueryAsync<string>("""
            SELECT TABLE_NAME
            FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME IN ('students', 'student_access_approvals');
            """)).ToHashSet(StringComparer.OrdinalIgnoreCase);

        return (tables.Contains("students"), tables.Contains("student_access_approvals"));
    }

    public static string BuildRoleSelectSql(
        string whereClause,
        string orderByClause,
        bool hasStudentsTable,
        bool hasStudentAccessApprovalsTable)
    {
        var studentStatusCondition = hasStudentsTable
            ? """
                AND (
                    UPPER(TRIM(r.role_code)) <> 'STUDENT'
                    OR NOT EXISTS (
                        SELECT 1
                        FROM students s_chk
                        WHERE s_chk.user_id = u.user_id
                    )
                    OR EXISTS (
                        SELECT 1
                        FROM students s_act
                        WHERE s_act.user_id = u.user_id
                          AND s_act.deleted_at IS NULL
                          AND s_act.status = 1
                          AND (@collegeId IS NULL OR s_act.college_id = @collegeId)
                    )
                )
              """
            : string.Empty;

        var studentApprovalCondition = hasStudentsTable && hasStudentAccessApprovalsTable
            ? """
                AND (
                    UPPER(TRIM(r.role_code)) <> 'STUDENT'
                    OR NOT EXISTS (
                        SELECT 1
                        FROM students s_rej
                        INNER JOIN student_access_approvals saa ON saa.student_id = s_rej.student_id
                        WHERE s_rej.user_id = u.user_id
                          AND s_rej.deleted_at IS NULL
                          AND (@collegeId IS NULL OR saa.college_id = @collegeId)
                          AND UPPER(TRIM(COALESCE(saa.access_status, ''))) IN ('REJECTED', 'RESUBMITTED')
                    )
                )
              """
            : string.Empty;

        return $"""
            SELECT r.role_id AS Id, r.role_name AS Name, r.role_code AS Code,
                   COALESCE(r.category,'') AS Category, COALESCE(r.hierarchy_level,'') AS Level,
                   r.description AS Description,
                   CASE WHEN r.status=1 THEN 'Active' ELSE 'Inactive' END AS Status,
                   COALESCE(r.is_system,0) AS IsSystem,
                   CAST(COUNT(DISTINCT CASE
                       WHEN ur.status=1
                        AND ur.removed_at IS NULL
                        AND u.user_id IS NOT NULL
                        AND (@collegeId IS NULL OR u.college_id=@collegeId OR EXISTS (
                            SELECT 1
                            FROM college_user_mappings m
                            INNER JOIN college_settings cs ON cs.college_setting_id=m.college_setting_id
                            WHERE m.user_id=u.user_id
                              AND m.status=1
                              AND m.removed_at IS NULL
                              AND cs.status=1
                              AND cs.college_id=@collegeId
                        ))
                        {studentStatusCondition}
                        {studentApprovalCondition}
                       THEN ur.user_id
                   END) AS SIGNED) AS UserCount
            FROM roles r
            LEFT JOIN user_roles ur ON ur.role_id=r.role_id
            LEFT JOIN users u ON u.user_id=ur.user_id AND u.status=1 AND u.deleted_at IS NULL
            WHERE {whereClause}
            GROUP BY r.role_id,r.role_name,r.role_code,r.category,r.hierarchy_level,r.description,r.status,r.is_system
            {orderByClause}
            """;
    }

    public async Task<bool> RoleNameExistsAsync(string roleName, long? excludeRoleId = null, long? collegeId = null)
    {
        const string sql = """
            SELECT EXISTS(
                SELECT 1 FROM roles
                WHERE deleted_at IS NULL
                  AND LOWER(TRIM(role_name))=LOWER(TRIM(@roleName))
                  AND (@collegeId IS NULL OR college_id IS NULL OR college_id=@collegeId)
                  AND (@excludeRoleId IS NULL OR role_id<>@excludeRoleId)
            );
            """;
        await using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<bool>(sql, new { roleName, excludeRoleId, collegeId });
    }

    public async Task<bool> RoleCodeExistsAsync(string roleCode, long? excludeRoleId = null, long? collegeId = null)
    {
        const string sql = """
            SELECT EXISTS(
                SELECT 1 FROM roles
                WHERE deleted_at IS NULL
                  AND UPPER(role_code)=UPPER(@roleCode)
                  AND (@collegeId IS NULL OR college_id IS NULL OR college_id=@collegeId)
                  AND (@excludeRoleId IS NULL OR role_id<>@excludeRoleId)
            );
            """;
        await using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<bool>(sql, new { roleCode, excludeRoleId, collegeId });
    }

    public async Task<long> CreateRoleAsync(SaveAccessRoleRequest request, byte status, long? actorUserId)
    {
        const string sql = """
            INSERT INTO roles(role_name,role_code,description,status,category,hierarchy_level,is_system,created_at,created_by)
            VALUES(@Name,@Code,@Description,@status,@Category,@Level,0,CURRENT_TIMESTAMP,@actorUserId);
            SELECT LAST_INSERT_ID();
            """;
        await using var connection = CreateConnection();
        var id = await connection.ExecuteScalarAsync<long>(sql, new
        {
            Name = request.Name.Trim(), Code = request.Code.Trim().ToUpperInvariant(),
            request.Description, request.Category, request.Level, status, actorUserId
        });
        _logger.LogInformation("Access role created. RoleId={RoleId}, Code={Code}, ActorUserId={ActorUserId}", id, request.Code, actorUserId);
        return id;
    }

    public async Task<long> CreateRoleAndPermissionsAsync(SaveAccessRoleRequest request, byte status, IReadOnlyDictionary<string, PermissionActionsDto> permissions, long? actorUserId, long? collegeId = null)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            const string insertRoleSql = """
                INSERT INTO roles(role_name,role_code,college_id,description,status,category,hierarchy_level,is_system,created_at,created_by)
                VALUES(@Name,@Code,@collegeId,@Description,@status,@Category,@Level,0,CURRENT_TIMESTAMP,@actorUserId);
                SELECT LAST_INSERT_ID();
                """;
            var roleId = await connection.ExecuteScalarAsync<long>(insertRoleSql, new
            {
                Name=request.Name.Trim(), Code=request.Code.Trim().ToUpperInvariant(), request.Description,
                request.Category, request.Level, status, actorUserId, collegeId
            }, transaction);
            const string insertPermissionSql = """
                INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export,created_at,created_by,updated_at,updated_by)
                VALUES(@roleId,@collegeId,@moduleKey,@View,@Create,@Edit,@Delete,@Export,CURRENT_TIMESTAMP,@actorUserId,CURRENT_TIMESTAMP,@actorUserId);
                """;
            foreach (var item in permissions)
                await connection.ExecuteAsync(insertPermissionSql, new
                {
                    roleId, collegeId, moduleKey=item.Key, item.Value.View, item.Value.Create,
                    item.Value.Edit, item.Value.Delete, item.Value.Export, actorUserId
                }, transaction);
            await transaction.CommitAsync();
            _logger.LogInformation("Role and permission matrix created atomically. RoleId={RoleId}, Code={Code}, ModuleCount={ModuleCount}, ActorUserId={ActorUserId}, CollegeId={CollegeId}", roleId, request.Code, permissions.Count, actorUserId, collegeId);
            return roleId;
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task<bool> UpdateRoleAsync(long roleId, SaveAccessRoleRequest request, byte status, long? actorUserId)
    {
        const string sql = """
            UPDATE roles
            SET role_name=@Name, role_code=@Code, description=@Description, status=@status,
                category=@Category, hierarchy_level=@Level, updated_at=CURRENT_TIMESTAMP, updated_by=@actorUserId
            WHERE role_id=@roleId AND deleted_at IS NULL;
            """;
        await using var connection = CreateConnection();
        var affected = await connection.ExecuteAsync(sql, new
        {
            roleId, Name = request.Name.Trim(), Code = request.Code.Trim().ToUpperInvariant(),
            request.Description, request.Category, request.Level, status, actorUserId
        });
        _logger.LogInformation("Access role updated. RoleId={RoleId}, ActorUserId={ActorUserId}, Affected={Affected}", roleId, actorUserId, affected);
        return affected > 0;
    }

    public async Task<bool> UpdateRoleAndPermissionsAsync(long roleId, SaveAccessRoleRequest request, byte status, IReadOnlyDictionary<string, PermissionActionsDto> permissions, long? actorUserId, long? collegeId = null)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            const string updateRoleSql = """
                UPDATE roles
                SET role_name=@Name, role_code=@Code, description=@Description, status=@status,
                    category=@Category, hierarchy_level=@Level, updated_at=CURRENT_TIMESTAMP, updated_by=@actorUserId
                WHERE role_id=@roleId AND deleted_at IS NULL;
                """;
            var affected = await connection.ExecuteAsync(updateRoleSql, new
            {
                roleId, Name=request.Name.Trim(), Code=request.Code.Trim().ToUpperInvariant(),
                request.Description, request.Category, request.Level, status, actorUserId
            }, transaction);
            if (affected == 0)
            {
                await transaction.RollbackAsync();
                return false;
            }

            await connection.ExecuteAsync(
                "DELETE FROM role_permissions WHERE role_id=@roleId AND college_id <=> @collegeId;",
                new { roleId, collegeId }, transaction);
            const string insertPermissionSql = """
                INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export,created_at,created_by,updated_at,updated_by)
                VALUES(@roleId,@collegeId,@moduleKey,@View,@Create,@Edit,@Delete,@Export,CURRENT_TIMESTAMP,@actorUserId,CURRENT_TIMESTAMP,@actorUserId);
                """;
            foreach (var item in permissions)
            {
                await connection.ExecuteAsync(insertPermissionSql, new
                {
                    roleId, collegeId, moduleKey=item.Key, item.Value.View, item.Value.Create,
                    item.Value.Edit, item.Value.Delete, item.Value.Export, actorUserId
                }, transaction);
            }
            await transaction.CommitAsync();
            _logger.LogInformation("Role and permissions updated atomically. RoleId={RoleId}, ModuleCount={ModuleCount}, ActorUserId={ActorUserId}, CollegeId={CollegeId}", roleId, permissions.Count, actorUserId, collegeId);
            return true;
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task<int> CountActiveRoleAssignmentsAsync(long roleId)
    {
        const string sql = """
            SELECT COUNT(DISTINCT ur.user_id)
            FROM user_roles ur
            INNER JOIN users u ON u.user_id=ur.user_id AND u.status=1 AND u.deleted_at IS NULL
            WHERE ur.role_id=@roleId AND ur.status=1 AND ur.removed_at IS NULL;
            """;
        await using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<int>(sql, new { roleId });
    }

    public async Task<bool> SoftDeleteRoleAsync(long roleId, long? actorUserId)
    {
        const string sql = """
            UPDATE roles SET status=0,deleted_at=CURRENT_TIMESTAMP,deleted_by=@actorUserId,
                             updated_at=CURRENT_TIMESTAMP,updated_by=@actorUserId
            WHERE role_id=@roleId AND deleted_at IS NULL AND COALESCE(is_system,0)=0;
            """;
        await using var connection = CreateConnection();
        var affected = await connection.ExecuteAsync(sql, new { roleId, actorUserId });
        _logger.LogInformation("Access role soft-delete attempted. RoleId={RoleId}, ActorUserId={ActorUserId}, Affected={Affected}", roleId, actorUserId, affected);
        return affected > 0;
    }

    public async Task<Dictionary<string, PermissionActionsDto>> GetRolePermissionsAsync(long roleId, long? collegeId = null)
    {
        const string sql = """
            SELECT rp.module_key AS ModuleKey, rp.can_view AS CanView, rp.can_create AS CanCreate,
                   rp.can_edit AS CanEdit, rp.can_delete AS CanDelete, rp.can_export AS CanExport
            FROM role_permissions rp
            WHERE rp.role_id=@roleId AND (
                (@collegeId IS NULL AND rp.college_id IS NULL)
                OR rp.college_id=@collegeId
                OR (rp.college_id IS NULL AND @collegeId IS NOT NULL AND NOT EXISTS (
                    SELECT 1 FROM role_permissions scoped
                    WHERE scoped.role_id=rp.role_id AND scoped.module_key=rp.module_key AND scoped.college_id=@collegeId
                ))
            ) ORDER BY rp.module_key;
            """;
        await using var connection = CreateConnection();
        var rows = await connection.QueryAsync<RolePermissionRow>(sql, new { roleId, collegeId });
        return rows.ToDictionary(
            x => x.ModuleKey,
            x => new PermissionActionsDto { View=x.CanView, Create=x.CanCreate, Edit=x.CanEdit, Delete=x.CanDelete, Export=x.CanExport },
            StringComparer.OrdinalIgnoreCase);
    }

    public async Task ReplaceRolePermissionsAsync(long roleId, IReadOnlyDictionary<string, PermissionActionsDto> permissions, long? actorUserId, long? collegeId = null)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            await connection.ExecuteAsync("DELETE FROM role_permissions WHERE role_id=@roleId AND college_id <=> @collegeId;", new { roleId, collegeId }, transaction);
            const string insert = """
                INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export,created_at,created_by,updated_at,updated_by)
                VALUES(@roleId,@collegeId,@moduleKey,@View,@Create,@Edit,@Delete,@Export,CURRENT_TIMESTAMP,@actorUserId,CURRENT_TIMESTAMP,@actorUserId);
                """;
            foreach (var item in permissions)
            {
                await connection.ExecuteAsync(insert, new
                {
                    roleId, collegeId, moduleKey=item.Key, item.Value.View, item.Value.Create, item.Value.Edit,
                    item.Value.Delete, item.Value.Export, actorUserId
                }, transaction);
            }
            await transaction.CommitAsync();
            _logger.LogInformation("Role permissions replaced. RoleId={RoleId}, Modules={ModuleCount}, ActorUserId={ActorUserId}", roleId, permissions.Count, actorUserId);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    public async Task<List<DesignationDto>> GetDesignationsAsync(long collegeId, string? search, string? category, byte? status)
    {
        const string sql = """
            SELECT d.designation_id AS Id,d.college_id AS CollegeId,d.title AS Title,d.code AS Code,
                   d.category AS Category,d.hierarchy_level AS Level,d.department_scope AS Department,
                   d.default_role_id AS DefaultRoleId,r.role_name AS DefaultRoleName,
                   CASE WHEN d.status=1 THEN 'Active' ELSE 'Inactive' END AS Status,
                   CAST(COUNT(DISTINCT sap.employee_profile_id) AS SIGNED) AS AssignedStaffCount
            FROM designations d
            LEFT JOIN roles r ON r.role_id=d.default_role_id AND r.deleted_at IS NULL
            LEFT JOIN staff_access_profiles sap ON sap.designation_id=d.designation_id AND sap.status=1
            WHERE d.college_id=@collegeId AND d.deleted_at IS NULL
              AND (@status IS NULL OR d.status=@status)
              AND (@category IS NULL OR @category='' OR d.category=@category)
            GROUP BY d.designation_id,d.college_id,d.title,d.code,d.category,d.hierarchy_level,d.department_scope,d.default_role_id,r.role_name,d.status
            ORDER BY d.category,d.title;
            """;
        await using var connection = CreateConnection();
        var rows = (await connection.QueryAsync<DesignationDto>(sql, new { collegeId, category, status })).ToList();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            rows = rows.Where(d =>
                (d.Title != null && d.Title.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (d.Code != null && d.Code.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (d.Department != null && d.Department.Contains(term, StringComparison.OrdinalIgnoreCase))
            ).ToList();
        }
        return rows;
    }

    public async Task<DesignationDto?> GetDesignationAsync(long designationId, long collegeId)
    {
        const string sql = """
            SELECT d.designation_id AS Id,d.college_id AS CollegeId,d.title AS Title,d.code AS Code,
                   d.category AS Category,d.hierarchy_level AS Level,d.department_scope AS Department,
                   d.default_role_id AS DefaultRoleId,r.role_name AS DefaultRoleName,
                   CASE WHEN d.status=1 THEN 'Active' ELSE 'Inactive' END AS Status,
                   CAST(COUNT(DISTINCT sap.employee_profile_id) AS SIGNED) AS AssignedStaffCount
            FROM designations d
            LEFT JOIN roles r ON r.role_id=d.default_role_id AND r.deleted_at IS NULL
            LEFT JOIN staff_access_profiles sap ON sap.designation_id=d.designation_id AND sap.status=1
            WHERE d.designation_id=@designationId AND d.college_id=@collegeId AND d.deleted_at IS NULL
            GROUP BY d.designation_id,d.college_id,d.title,d.code,d.category,d.hierarchy_level,d.department_scope,d.default_role_id,r.role_name,d.status;
            """;
        await using var connection = CreateConnection();
        return await connection.QuerySingleOrDefaultAsync<DesignationDto>(sql, new { designationId, collegeId });
    }

    public async Task<bool> DesignationCodeExistsAsync(long collegeId, string code, long? excludeDesignationId = null)
    {
        const string sql = """
            SELECT EXISTS(SELECT 1 FROM designations WHERE college_id=@collegeId AND deleted_at IS NULL
                AND UPPER(code)=UPPER(@code) AND (@excludeDesignationId IS NULL OR designation_id<>@excludeDesignationId));
            """;
        await using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<bool>(sql, new { collegeId, code, excludeDesignationId });
    }

    public async Task<bool> DesignationTitleExistsAsync(long collegeId, string title, long? excludeDesignationId = null)
    {
        const string sql = """
            SELECT EXISTS(SELECT 1 FROM designations WHERE college_id=@collegeId AND deleted_at IS NULL
                AND LOWER(TRIM(title))=LOWER(TRIM(@title)) AND (@excludeDesignationId IS NULL OR designation_id<>@excludeDesignationId));
            """;
        await using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<bool>(sql, new { collegeId, title, excludeDesignationId });
    }

    public async Task<long> CreateDesignationAsync(long collegeId, SaveDesignationRequest request, byte status, long? actorUserId)
    {
        const string sql = """
            INSERT INTO designations(college_id,title,code,category,hierarchy_level,department_scope,default_role_id,status,created_at,created_by)
            VALUES(@collegeId,@Title,@Code,@Category,@Level,@Department,@DefaultRoleId,@status,CURRENT_TIMESTAMP,@actorUserId);
            SELECT LAST_INSERT_ID();
            """;
        await using var connection = CreateConnection();
        var id = await connection.ExecuteScalarAsync<long>(sql, new
        {
            collegeId, Title=request.Title.Trim(), Code=request.Code.Trim().ToUpperInvariant(), request.Category,
            Level=request.Level, Department=request.Department, request.DefaultRoleId, status, actorUserId
        });
        _logger.LogInformation("Designation created. DesignationId={DesignationId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", id, collegeId, actorUserId);
        return id;
    }

    public async Task<bool> UpdateDesignationAsync(long designationId, long collegeId, SaveDesignationRequest request, byte status, long? actorUserId)
    {
        const string sql = """
            UPDATE designations SET title=@Title,code=@Code,category=@Category,hierarchy_level=@Level,
                department_scope=@Department,
                default_role_id=IF(@PreserveDefaultRole,default_role_id,@DefaultRoleId),status=@status,
                updated_at=CURRENT_TIMESTAMP,updated_by=@actorUserId
            WHERE designation_id=@designationId AND college_id=@collegeId AND deleted_at IS NULL;
            """;
        await using var connection = CreateConnection();
        var affected = await connection.ExecuteAsync(sql, new
        {
            designationId, collegeId, Title=request.Title.Trim(), Code=request.Code.Trim().ToUpperInvariant(),
            request.Category, Level=request.Level, Department=request.Department, request.DefaultRoleId, request.PreserveDefaultRole, status, actorUserId
        });
        return affected > 0;
    }

    public async Task<int> CountDesignationAssignmentsAsync(long designationId)
    {
        const string sql = "SELECT COUNT(*) FROM staff_access_profiles WHERE designation_id=@designationId AND status=1;";
        await using var connection = CreateConnection();
        return await connection.ExecuteScalarAsync<int>(sql, new { designationId });
    }

    public async Task<bool> SoftDeleteDesignationAsync(long designationId, long collegeId, long? actorUserId)
    {
        const string sql = """
            UPDATE designations SET status=0,deleted_at=CURRENT_TIMESTAMP,deleted_by=@actorUserId,updated_at=CURRENT_TIMESTAMP,updated_by=@actorUserId
            WHERE designation_id=@designationId AND college_id=@collegeId AND deleted_at IS NULL;
            """;
        await using var connection = CreateConnection();
        return await connection.ExecuteAsync(sql, new { designationId, collegeId, actorUserId }) > 0;
    }

    public async Task<List<StaffAccessAssignmentDto>> GetStaffAssignmentsAsync(long collegeId, string? search)
    {
        const string sql = """
            SELECT ep.employee_profile_id AS EmployeeProfileId,ep.user_id AS UserId,
                   COALESCE(NULLIF(f.faculty_code, ''), u.employee_user_id) AS EmployeeId,
                   f.faculty_code AS FacultyCode,
                   u.full_name AS FullName,u.email AS Email,ep.department_id AS DepartmentId,d.department_name AS Department,
                   COALESCE(sap.role_id,ur.role_id) AS RoleId,r.role_name AS RoleName,r.role_code AS RoleCode,
                   sap.designation_id AS DesignationId,COALESCE(des.title,ep.designation) AS Designation,
                   COALESCE(sap.access_scope,'Department-scoped') AS Scope,
                   CASE WHEN sap.employee_profile_id IS NULL THEN 0 ELSE 1 END AS IsExplicitlyAssigned,
                   sap.updated_at AS UpdatedAt
            FROM employee_profiles ep
            JOIN users u ON u.user_id=ep.user_id
            LEFT JOIN faculty f ON (f.employee_profile_id=ep.employee_profile_id OR f.user_id=ep.user_id) AND f.status=1 AND f.deleted_at IS NULL
            LEFT JOIN departments d ON d.department_id=ep.department_id
            LEFT JOIN staff_access_profiles sap ON sap.employee_profile_id=ep.employee_profile_id AND sap.status=1
            LEFT JOIN user_roles ur ON ur.user_role_id=(
                SELECT MIN(ur2.user_role_id) FROM user_roles ur2
                WHERE ur2.user_id=ep.user_id AND ur2.status=1 AND ur2.removed_at IS NULL
            )
            LEFT JOIN roles r ON r.role_id=COALESCE(sap.role_id,ur.role_id) AND r.deleted_at IS NULL
            LEFT JOIN designations des ON des.designation_id=sap.designation_id AND des.deleted_at IS NULL
            WHERE u.college_id=@collegeId AND ep.deleted_at IS NULL AND ep.status=1
              AND (r.role_code IS NULL OR UPPER(r.role_code) <> 'SUPER_ADMIN')
            ORDER BY u.full_name;
            """;
        await using var connection = CreateConnection();
        var rows = (await connection.QueryAsync<StaffAssignmentRow>(sql, new { collegeId })).ToList();

        var invStates = new Dictionary<long, BTech.Services.Invitations.InvitationMetadataRow>();
        if (rows.Count > 0)
        {
            var userIds = rows.Select(x => x.UserId).Distinct().ToArray();
            var metaRows = await connection.QueryAsync<BTech.Services.Invitations.InvitationMetadataRow>("""
                SELECT u.user_id AS UserId,
                       u.email AS Email,
                       u.status AS UserStatus,
                       u.deleted_at AS DeletedAt,
                       u.must_change_password AS MustChangePassword,
                       COALESCE(c.status=1 AND c.deleted_at IS NULL,0) AS CollegeActive,
                       (EXISTS(SELECT 1 FROM college_user_mappings m JOIN college_settings cs ON cs.college_setting_id=m.college_setting_id
                               WHERE m.user_id=u.user_id AND m.status=1 AND m.removed_at IS NULL AND cs.status=1 AND cs.college_id=u.college_id)
                        OR EXISTS(SELECT 1 FROM faculty f JOIN college_settings cs ON cs.college_id=f.college_id
                                  WHERE f.user_id=u.user_id AND f.college_id=u.college_id AND f.deleted_at IS NULL AND cs.status=1)) AS Mapped,
                       i.purpose AS Purpose,
                       i.delivery_status AS DeliveryStatus,
                       i.created_at AS IssuedAt,
                       i.last_attempt_at AS LastEmailAttempt,
                       i.expires_at AS ExpiresAt,
                       i.consumed_at AS ConsumedAt,
                       i.smtp_accepted_at AS SmtpAcceptedAt,
                       COALESCE(i.attempt_count,0) AS AttemptCount,
                       EXISTS(SELECT 1 FROM user_access_audits a WHERE a.target_user_id=u.user_id AND a.action='password_setup_completed') AS SetupCompletedEvidence
                FROM users u
                LEFT JOIN colleges c ON c.college_id=u.college_id
                LEFT JOIN user_access_invitations i ON i.user_id=u.user_id
                WHERE u.user_id IN @userIds;
                """, new { userIds });
            invStates = metaRows.ToDictionary(x => x.UserId);
        }

        var result = new List<StaffAccessAssignmentDto>(rows.Count);
        foreach (var r in rows)
        {
            var rawId = r.EmployeeId?.Trim();
            var facultyCode = r.FacultyCode?.Trim();
            string finalEmpId;
            if (!IsInternalHashOrGuid(facultyCode))
            {
                finalEmpId = facultyCode!;
            }
            else if (!IsInternalHashOrGuid(rawId))
            {
                finalEmpId = rawId!;
            }
            else
            {
                var des = (r.Designation ?? string.Empty).ToLowerInvariant();
                var roleCode = (r.RoleCode ?? string.Empty).ToLowerInvariant();
                if (des.Contains("librar"))
                    finalEmpId = $"LIB{r.EmployeeProfileId:D3}";
                else if (des.Contains("admin") || roleCode.Contains("admin") || roleCode.Contains("principal"))
                    finalEmpId = $"ADM{r.EmployeeProfileId:D3}";
                else if (des.Contains("lab") || des.Contains("assist") || des.Contains("clerk") || roleCode.Contains("non_teaching"))
                    finalEmpId = $"LAB{r.EmployeeProfileId:D3}";
                else if (roleCode.Contains("student") || des.Contains("student"))
                    finalEmpId = $"STU{r.EmployeeProfileId:D3}";
                else if (des.Contains("prof") || des.Contains("facult") || des.Contains("lectur") || des.Contains("hod") || roleCode.Contains("facult"))
                    finalEmpId = $"FAC{r.EmployeeProfileId:D3}";
                else
                    finalEmpId = $"EMP{r.EmployeeProfileId:D3}";
            }

            invStates.TryGetValue(r.UserId, out var invRow);
            var computed = invRow is not null ? BTech.Services.Invitations.UserInvitationStatusHelper.Compute(invRow) : null;

            result.Add(new StaffAccessAssignmentDto
            {
                EmployeeProfileId = r.EmployeeProfileId,
                UserId = r.UserId,
                EmployeeId = finalEmpId,
                FullName = r.FullName,
                Email = r.Email,
                DepartmentId = r.DepartmentId,
                Department = r.Department,
                RoleId = r.RoleId,
                RoleName = r.RoleName,
                RoleCode = r.RoleCode,
                DesignationId = r.DesignationId,
                Designation = r.Designation,
                Scope = r.Scope,
                IsExplicitlyAssigned = r.IsExplicitlyAssigned,
                UpdatedAt = r.UpdatedAt,
                MustChangePassword = invRow?.MustChangePassword ?? false,
                AccountStatus = computed?.AccountStatus ?? "",
                InvitationStatus = computed?.InvitationStatus ?? "",
                EmailStatus = computed?.EmailStatus ?? "",
                LastEmailAttempt = computed?.LastEmailAttempt,
                ExpiresAt = computed?.ExpiresAt,
                AttemptCount = computed?.AttemptCount ?? 0,
                RetryAfterSeconds = computed?.RetryAfterSeconds ?? 0,
                CanResendRegistrationEmail = computed?.CanResendRegistrationEmail ?? false
            });
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            result = result.Where(r =>
                (r.FullName != null && r.FullName.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.EmployeeId != null && r.EmployeeId.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Email != null && r.Email.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Department != null && r.Department.Contains(term, StringComparison.OrdinalIgnoreCase))
            ).ToList();
        }

        return result;
    }

    private static bool IsInternalHashOrGuid(string? id)
    {
        if (string.IsNullOrWhiteSpace(id)) return true;
        var trimmed = id.Trim();
        if (trimmed.Length >= 16 && System.Text.RegularExpressions.Regex.IsMatch(trimmed, @"^(USR|SYS_)?[0-9a-fA-F]+$", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            return true;
        if (System.Text.RegularExpressions.Regex.IsMatch(trimmed, @"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            return true;
        return false;
    }

    private sealed class StaffAssignmentRow
    {
        public long EmployeeProfileId { get; set; }
        public long UserId { get; set; }
        public string? EmployeeId { get; set; }
        public string? FacultyCode { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string? Email { get; set; }
        public long? DepartmentId { get; set; }
        public string? Department { get; set; }
        public long? RoleId { get; set; }
        public string? RoleName { get; set; }
        public string? RoleCode { get; set; }
        public long? DesignationId { get; set; }
        public string? Designation { get; set; }
        public string Scope { get; set; } = "Department-scoped";
        public bool IsExplicitlyAssigned { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }

    public async Task<StaffAccessAssignmentDto?> SaveStaffAssignmentAsync(long employeeProfileId, long collegeId, SaveStaffAccessAssignmentRequest request, long? actorUserId)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            const string lookup = """
                SELECT ep.user_id AS UserId, des.title AS DesignationTitle, r.role_code AS RoleCode
                FROM employee_profiles ep
                JOIN users u ON u.user_id=ep.user_id AND u.college_id=@collegeId
                JOIN roles r ON r.role_id=@RoleId AND r.status=1 AND r.deleted_at IS NULL
                    AND (r.college_id IS NULL OR r.college_id=@collegeId)
                JOIN designations des ON des.designation_id=@DesignationId AND des.college_id=@collegeId AND des.status=1 AND des.deleted_at IS NULL
                WHERE ep.employee_profile_id=@employeeProfileId AND ep.deleted_at IS NULL AND ep.status=1;
                """;
            var target = await connection.QuerySingleOrDefaultAsync<StaffTargetRow>(lookup, new { employeeProfileId, collegeId, request.RoleId, request.DesignationId }, transaction);
            if (target == null) throw new KeyNotFoundException("Employee, role, or designation was not found or is inactive.");

            var previousRoleId = await connection.ExecuteScalarAsync<long?>(
                "SELECT role_id FROM staff_access_profiles WHERE employee_profile_id=@employeeProfileId AND status=1 FOR UPDATE;",
                new { employeeProfileId }, transaction);
            if (previousRoleId != request.RoleId && target.RoleCode == "HOD")
            {
                // Check the same college override and user restrictions as the middleware.
                // Do not modify a shared role when assigning a single employee.
                const string available = """
                    SELECT pm.module_key
                    FROM permission_modules pm
                    LEFT JOIN role_permissions local_role ON local_role.module_key=pm.module_key
                        AND local_role.role_id=@RoleId AND local_role.college_id=@collegeId
                    LEFT JOIN role_permissions base_role ON base_role.module_key=pm.module_key
                        AND base_role.role_id=@RoleId AND base_role.college_id IS NULL
                    LEFT JOIN user_module_permissions personal ON personal.module_key=pm.module_key
                        AND personal.college_id=@collegeId AND personal.user_id=@UserId
                    WHERE pm.status=1 AND pm.module_key IN @modules
                      AND COALESCE(local_role.can_view,base_role.can_view,0)=1
                      AND COALESCE(personal.can_view,1)=1
                    """;
                var modules = BTech.Services.HodWorkspacePermissions.RequiredViews;
                var granted = await connection.QueryAsync<string>(available,
                    new { request.RoleId, collegeId, target.UserId, modules }, transaction);
                var missing = modules.Except(granted, StringComparer.OrdinalIgnoreCase).ToArray();
                if (missing.Length > 0)
                    throw new ArgumentException("HOD assignment was not saved. Missing View access for " +
                        string.Join(", ", missing) + ". Check the selected role and employee restrictions.");
            }
            if (previousRoleId.HasValue && previousRoleId.Value != request.RoleId)
            {
                await connection.ExecuteAsync(
                    "UPDATE user_roles SET status=0,removed_at=CURRENT_TIMESTAMP,removed_by=@actorUserId,updated_at=CURRENT_TIMESTAMP,updated_by=@actorUserId WHERE user_id=@UserId AND role_id=@previousRoleId AND status=1;",
                    new { target.UserId, previousRoleId, actorUserId }, transaction);
            }

            const string profileSql = """
                INSERT INTO staff_access_profiles(employee_profile_id,role_id,designation_id,access_scope,status,created_at,created_by,updated_at,updated_by)
                VALUES(@employeeProfileId,@RoleId,@DesignationId,@Scope,1,CURRENT_TIMESTAMP,@actorUserId,CURRENT_TIMESTAMP,@actorUserId)
                ON DUPLICATE KEY UPDATE role_id=VALUES(role_id),designation_id=VALUES(designation_id),access_scope=VALUES(access_scope),status=1,updated_at=CURRENT_TIMESTAMP,updated_by=VALUES(updated_by);
                """;
            await connection.ExecuteAsync(profileSql, new { employeeProfileId, request.RoleId, request.DesignationId, Scope=request.Scope, actorUserId }, transaction);

            const string roleSql = """
                INSERT INTO user_roles(user_id,role_id,status,assigned_at,assigned_by,updated_at,updated_by,removed_at,removed_by)
                VALUES(@UserId,@RoleId,1,CURRENT_TIMESTAMP,@actorUserId,CURRENT_TIMESTAMP,@actorUserId,NULL,NULL)
                ON DUPLICATE KEY UPDATE status=1,updated_at=CURRENT_TIMESTAMP,updated_by=VALUES(updated_by),removed_at=NULL,removed_by=NULL;
                """;
            await connection.ExecuteAsync(roleSql, new { target.UserId, request.RoleId, actorUserId }, transaction);

            await connection.ExecuteAsync(
                "UPDATE employee_profiles SET designation=@DesignationTitle,updated_at=CURRENT_TIMESTAMP,updated_by=@actorUserId WHERE employee_profile_id=@employeeProfileId;",
                new { target.DesignationTitle, actorUserId, employeeProfileId }, transaction);

            await transaction.CommitAsync();
            _logger.LogInformation("Staff access assigned. EmployeeProfileId={EmployeeProfileId}, RoleId={RoleId}, DesignationId={DesignationId}, Scope={Scope}, ActorUserId={ActorUserId}", employeeProfileId, request.RoleId, request.DesignationId, request.Scope, actorUserId);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        var rows = await GetStaffAssignmentsAsync(collegeId, null);
        return rows.FirstOrDefault(x => x.EmployeeProfileId == employeeProfileId);
    }

    public const string StudentAccessSql = """
        SELECT s.student_id AS StudentId,
               s.admission_id AS AdmissionId,
               s.user_id AS UserId,
               s.college_id AS CollegeId,
               s.student_code AS StudentCode,
               u.employee_user_id AS UserLoginId,
               spfd.form_data AS FormDataJson,
               COALESCE(NULLIF(TRIM(s.full_name), ''), TRIM(CONCAT_WS(' ', sa.FirstName, NULLIF(TRIM(sa.LastName), '')))) AS StudentName,
               COALESCE(NULLIF(TRIM(sa.AdmissionNo), ''), '') AS AdmissionNumber,
               COALESCE(NULLIF(TRIM(sa.RegistrationNo), ''), '') AS RegistrationNumber,
               COALESCE(s.course_id, sa.AcademicCourseId) AS CourseId,
               c.course_name AS Course,
               COALESCE(s.branch_id, sa.AcademicBranchId) AS BranchId,
               b.branch_name AS Branch,
               b.branch_code AS BranchCode,
               b.department_id AS DepartmentId,
               d.department_name AS Department,
               sec.section_id AS SectionId,
               sec.section_name AS Section,
               COALESCE(sec.semester, sem.semester_number) AS Semester,
               COALESCE(s.academic_year_id, sa.AcademicYearId) AS AcademicYearId,
               ay.academic_year_name AS AcademicYear,
               COALESCE(NULLIF(TRIM(s.mobile), ''), NULLIF(TRIM(sa.MobileNumber), '')) AS Mobile,
               COALESCE(NULLIF(TRIM(s.email), ''), NULLIF(TRIM(sa.StudentEmail), ''), NULLIF(TRIM(sa.Email), '')) AS Email,
               sa.AdmissionStatus AS RawAdmissionStatus,
               sa.IsApproved AS IsAdmissionApproved,
               sa.IsRejected AS IsAdmissionRejected,
               s.status AS RawStudentStatus,
               sp.ProfileStatus AS ProfileStatus,
               ur.role_id AS RoleId,
               r.role_name AS RoleName,
               r.role_code AS RoleCode,
               s.updated_at AS UpdatedAt
        FROM students s
        INNER JOIN studentadmissions sa
            ON sa.AdmissionId = s.admission_id
        LEFT JOIN student_profiles sp
            ON sp.StudentId = s.student_id
           AND sp.IsDeleted = 0
        LEFT JOIN student_profile_form_data spfd
            ON spfd.student_id = s.student_id
        LEFT JOIN users u
            ON u.user_id = s.user_id
           AND u.deleted_at IS NULL
        LEFT JOIN courses c
            ON c.course_id = COALESCE(s.course_id, sa.AcademicCourseId)
        LEFT JOIN branches b
            ON b.branch_id = COALESCE(s.branch_id, sa.AcademicBranchId)
        LEFT JOIN departments d
            ON d.department_id = b.department_id
        LEFT JOIN academicyears ay
            ON ay.academic_year_id = COALESCE(s.academic_year_id, sa.AcademicYearId)
        LEFT JOIN student_section_assignments ssa
            ON ssa.student_section_assignment_id = (
                SELECT MAX(ssa2.student_section_assignment_id)
                FROM student_section_assignments ssa2
                WHERE ssa2.student_id = s.student_id
                  AND ssa2.academic_year_id = COALESCE(s.academic_year_id, sa.AcademicYearId)
                  AND ssa2.status = 1
                  AND ssa2.removed_at IS NULL
            )
        LEFT JOIN sections sec
            ON sec.section_id = COALESCE(ssa.section_id, sa.SectionId)
           AND sec.deleted_at IS NULL
        LEFT JOIN semesters sem
            ON sem.semester_id = sec.semester_id
        LEFT JOIN user_roles ur
            ON ur.user_role_id = (
                SELECT MIN(ur2.user_role_id)
                FROM user_roles ur2
                INNER JOIN roles r2
                    ON r2.role_id = ur2.role_id
                   AND r2.deleted_at IS NULL
                   AND r2.status = 1
                WHERE ur2.user_id = s.user_id
                  AND ur2.status = 1
                  AND ur2.removed_at IS NULL
                  AND UPPER(r2.role_code) = 'STUDENT'
            )
        LEFT JOIN roles r
            ON r.role_id = ur.role_id
           AND r.deleted_at IS NULL
        WHERE s.college_id = @collegeId
          AND s.deleted_at IS NULL
          AND s.status = 1
          AND sa.IsDeleted = 0
          AND sa.IsActive = 1
          AND sa.IsRejected = 0
          AND UPPER(TRIM(COALESCE(NULLIF(sa.AdmissionStatus, ''), sa.Status, ''))) = 'APPROVED'
          AND (sp.StudentProfileId IS NULL OR (sp.IsActive = 1 AND UPPER(TRIM(COALESCE(sp.ProfileStatus, ''))) NOT IN ('INACTIVE', 'SUSPENDED')))
          AND (s.user_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM employee_profiles ep
              WHERE ep.user_id = s.user_id
                AND ep.deleted_at IS NULL
                AND ep.status = 1
          ))
          AND (@branchId IS NULL OR COALESCE(s.branch_id, sa.AcademicBranchId) = @branchId)
          AND (@academicYearId IS NULL OR COALESCE(s.academic_year_id, sa.AcademicYearId) = @academicYearId)
          AND (@sectionId IS NULL OR sec.section_id = @sectionId)
        ORDER BY s.full_name ASC, s.student_id DESC;
        """;

    public async Task<List<StudentAccessRecordDto>> GetStudentAccessAsync(
        long collegeId,
        string? search = null,
        long? branchId = null,
        long? academicYearId = null,
        long? sectionId = null)
    {
        await using var connection = CreateConnection();
        await EnsureStudentAccessSchemaAsync(connection);
        var rows = (await connection.QueryAsync<StudentAccessRow>(StudentAccessSql, new { collegeId, branchId, academicYearId, sectionId })).ToList();

        var academicByAdmNo = new Dictionary<string, StudentAcademicSnapshotResolver.AcademicDetailRow>(StringComparer.OrdinalIgnoreCase);
        var academicByRegNo = new Dictionary<string, StudentAcademicSnapshotResolver.AcademicDetailRow>(StringComparer.OrdinalIgnoreCase);
        var promotionsByStudentId = new Dictionary<long, StudentAcademicSnapshotResolver.PromotionSemesterRow>();
        var approvalsByStudentId = new Dictionary<long, StudentAccessApprovalRow>();
        if (rows.Count > 0)
        {
            var studentIds = rows.Select(x => x.StudentId).Where(id => id > 0).Distinct().ToArray();
            if (studentIds.Length > 0)
            {
                var approvalRows = await connection.QueryAsync<StudentAccessApprovalRow>("""
                    SELECT student_id AS StudentId,
                           access_status AS AccessStatus,
                           rejection_reason AS RejectionReason,
                           resubmission_notes AS ResubmissionNotes,
                           resubmission_count AS ResubmissionCount,
                           reviewed_at AS ReviewedAt,
                           resubmitted_at AS ResubmittedAt
                    FROM student_access_approvals
                    WHERE student_id IN @studentIds
                      AND college_id = @collegeId;
                    """, new { studentIds, collegeId });
                foreach (var appRow in approvalRows)
                    approvalsByStudentId[appRow.StudentId] = appRow;
            }

            (academicByAdmNo, academicByRegNo) = await StudentAcademicSnapshotResolver.LoadAcademicDetailsAsync(
                connection,
                rows.Select(x => x.AdmissionNumber),
                rows.Select(x => x.RegistrationNumber));

            var missingSemesterIds = rows.Where(x => !x.Semester.HasValue).Select(x => x.StudentId).ToArray();
            if (missingSemesterIds.Length > 0)
                promotionsByStudentId = await StudentAcademicSnapshotResolver.LoadApprovedPromotionsAsync(connection, missingSemesterIds);
        }

        var invStates = new Dictionary<long, BTech.Services.Invitations.InvitationMetadataRow>();
        var userIds = rows.Where(x => x.UserId is > 0).Select(x => x.UserId!.Value).Distinct().ToArray();
        if (userIds.Length > 0)
        {
            var metaRows = await connection.QueryAsync<BTech.Services.Invitations.InvitationMetadataRow>("""
                SELECT u.user_id AS UserId,
                       u.email AS Email,
                       u.status AS UserStatus,
                       u.deleted_at AS DeletedAt,
                       u.must_change_password AS MustChangePassword,
                       COALESCE(c.status=1 AND c.deleted_at IS NULL,0) AS CollegeActive,
                       (EXISTS(SELECT 1 FROM college_user_mappings m JOIN college_settings cs ON cs.college_setting_id=m.college_setting_id
                               WHERE m.user_id=u.user_id AND m.status=1 AND m.removed_at IS NULL AND cs.status=1 AND cs.college_id=u.college_id)) AS Mapped,
                       i.purpose AS Purpose,
                       i.delivery_status AS DeliveryStatus,
                       i.created_at AS IssuedAt,
                       i.last_attempt_at AS LastEmailAttempt,
                       i.expires_at AS ExpiresAt,
                       i.consumed_at AS ConsumedAt,
                       i.smtp_accepted_at AS SmtpAcceptedAt,
                       COALESCE(i.attempt_count,0) AS AttemptCount,
                       EXISTS(SELECT 1 FROM user_access_audits a WHERE a.target_user_id=u.user_id AND a.action='password_setup_completed') AS SetupCompletedEvidence
                FROM users u
                LEFT JOIN colleges c ON c.college_id=u.college_id
                LEFT JOIN user_access_invitations i ON i.user_id=u.user_id
                WHERE u.user_id IN @userIds;
                """, new { userIds });
            foreach (var meta in metaRows)
            {
                if (!invStates.ContainsKey(meta.UserId))
                    invStates[meta.UserId] = meta;
            }
        }

        var result = new List<StudentAccessRecordDto>(rows.Count);
        var seenStudentIds = new HashSet<long>();
        var seenAdmissionIds = new HashSet<long>();

        foreach (var r in rows)
        {
            if (!seenStudentIds.Add(r.StudentId))
                continue;
            if (r.AdmissionId is > 0 && !seenAdmissionIds.Add(r.AdmissionId.Value))
                continue;

            var detail = StudentAcademicSnapshotResolver.MatchAcademicDetail(
                academicByAdmNo,
                academicByRegNo,
                r.AdmissionNumber,
                r.RegistrationNumber);
            promotionsByStudentId.TryGetValue(r.StudentId, out var promo);
            approvalsByStudentId.TryGetValue(r.StudentId, out var approval);

            var rawCode = r.StudentCode?.Trim();
            var rollNumber = StudentRollNumberResolver.ResolveRollNumber(
                r.StudentCode,
                r.FormDataJson,
                r.UserLoginId,
                detail?.RollNumber,
                r.AdmissionNumber,
                r.RegistrationNumber);
            var resolvedSection = string.IsNullOrWhiteSpace(r.Section) ? detail?.Section : r.Section;
            var accessApprovalStatus = NormalizeAccessApprovalStatus(approval?.AccessStatus);

            BTech.Services.Invitations.InvitationMetadataRow? invRow = null;
            if (r.UserId is > 0)
                invStates.TryGetValue(r.UserId.Value, out invRow);
            var computed = invRow is not null ? BTech.Services.Invitations.UserInvitationStatusHelper.Compute(invRow) : null;

            var hasActiveStudentRole = r.RoleId is > 0
                && !accessApprovalStatus.Equals("Rejected", StringComparison.OrdinalIgnoreCase)
                && !accessApprovalStatus.Equals("Resubmitted", StringComparison.OrdinalIgnoreCase);

            result.Add(new StudentAccessRecordDto
            {
                StudentId = r.StudentId,
                AdmissionId = r.AdmissionId,
                UserId = r.UserId,
                CollegeId = r.CollegeId,
                StudentName = r.StudentName,
                StudentCode = rawCode,
                RollNumber = rollNumber,
                AdmissionNumber = string.IsNullOrWhiteSpace(r.AdmissionNumber) ? detail?.AdmissionNumber : r.AdmissionNumber,
                RegistrationNumber = string.IsNullOrWhiteSpace(r.RegistrationNumber) ? detail?.RegistrationNumber : r.RegistrationNumber,
                CourseId = r.CourseId,
                Course = r.Course,
                BranchId = r.BranchId,
                Branch = string.IsNullOrWhiteSpace(r.Branch) ? detail?.Branch : r.Branch,
                BranchCode = r.BranchCode,
                DepartmentId = r.DepartmentId,
                Department = r.Department,
                SectionId = r.SectionId,
                Section = resolvedSection,
                Semester = r.Semester ?? promo?.ToSemesterNumber,
                AcademicYearId = r.AcademicYearId,
                AcademicYear = string.IsNullOrWhiteSpace(r.AcademicYear) ? detail?.AcademicYear : r.AcademicYear,
                Mobile = r.Mobile,
                Email = r.Email,
                ApprovalStatus = "Approved",
                EnrollmentStatus = "Enrolled",
                AccessApprovalStatus = accessApprovalStatus,
                AccessRejectionReason = approval?.RejectionReason,
                AccessResubmissionNotes = approval?.ResubmissionNotes,
                AccessResubmissionCount = approval?.ResubmissionCount ?? 0,
                AccessReviewedAt = approval?.ReviewedAt,
                AccessResubmittedAt = approval?.ResubmittedAt,
                RollNumberAllocationStatus = !string.IsNullOrWhiteSpace(rollNumber) ? "Allotted" : "Not Allotted",
                SectionAssignmentStatus = !string.IsNullOrWhiteSpace(resolvedSection) ? "Assigned" : "Not Assigned",
                RoleId = hasActiveStudentRole ? r.RoleId : null,
                RoleName = hasActiveStudentRole ? (string.IsNullOrWhiteSpace(r.RoleName) ? "Student" : r.RoleName) : null,
                RoleCode = hasActiveStudentRole ? (string.IsNullOrWhiteSpace(r.RoleCode) ? "STUDENT" : r.RoleCode) : null,
                AccountStatus = computed?.AccountStatus ?? (r.UserId is > 0 ? "Active" : "Not Provisioned"),
                InvitationStatus = computed?.InvitationStatus ?? string.Empty,
                EmailStatus = computed?.EmailStatus ?? string.Empty,
                MustChangePassword = invRow?.MustChangePassword ?? false,
                RetryAfterSeconds = computed?.RetryAfterSeconds ?? 0,
                CanResendRegistrationEmail = computed?.CanResendRegistrationEmail ?? false,
                UpdatedAt = r.UpdatedAt
            });
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            result = result.Where(r =>
                (r.StudentName != null && r.StudentName.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.RollNumber != null && r.RollNumber.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.StudentCode != null && r.StudentCode.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.AdmissionNumber != null && r.AdmissionNumber.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.RegistrationNumber != null && r.RegistrationNumber.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Branch != null && r.Branch.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Section != null && r.Section.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.AcademicYear != null && r.AcademicYear.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Mobile != null && r.Mobile.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (r.Email != null && r.Email.Contains(term, StringComparison.OrdinalIgnoreCase))
            ).ToList();
        }

        return result;
    }

    public async Task<StudentAccessRecordDto?> ApproveStudentAccessAsync(
        long studentId,
        long collegeId,
        string? remarks,
        long? actorUserId)
    {
        await using var connection = CreateConnection();
        await EnsureStudentAccessSchemaAsync(connection);
        if (connection.State != System.Data.ConnectionState.Open)
            await connection.OpenAsync();

        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            var target = await LoadEligibleStudentTargetAsync(connection, transaction, studentId, collegeId);
            if (target is null)
            {
                await transaction.RollbackAsync();
                return null;
            }

            await connection.ExecuteAsync("""
                INSERT INTO student_access_approvals (
                    student_id, college_id, access_status, rejection_reason,
                    reviewed_by, reviewed_at, created_at, updated_at
                ) VALUES (
                    @studentId, @collegeId, 'Approved', NULL,
                    @actorUserId, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                ON DUPLICATE KEY UPDATE
                    college_id = VALUES(college_id),
                    access_status = 'Approved',
                    rejection_reason = NULL,
                    reviewed_by = VALUES(reviewed_by),
                    reviewed_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP;
                """, new { studentId, collegeId, actorUserId }, transaction);

            if (target.UserId is > 0)
            {
                await connection.ExecuteAsync("""
                    UPDATE users
                    SET status = 1, updated_at = CURRENT_TIMESTAMP, updated_by = @actorUserId
                    WHERE user_id = @userId AND deleted_at IS NULL;
                    """, new { userId = target.UserId.Value, actorUserId }, transaction);

                var studentRoleId = await connection.ExecuteScalarAsync<long?>(
                    "SELECT role_id FROM roles WHERE UPPER(TRIM(role_code)) = 'STUDENT' AND status = 1 AND deleted_at IS NULL LIMIT 1;",
                    transaction: transaction);
                if (studentRoleId is > 0)
                {
                    var reactivated = await connection.ExecuteAsync("""
                        UPDATE user_roles
                        SET status = 1,
                            removed_at = NULL,
                            removed_by = NULL,
                            updated_at = CURRENT_TIMESTAMP,
                            updated_by = @actorUserId
                        WHERE user_id = @userId
                          AND role_id = @roleId;
                        """, new { userId = target.UserId.Value, roleId = studentRoleId.Value, actorUserId }, transaction);
                    if (reactivated == 0)
                    {
                        await connection.ExecuteAsync("""
                            INSERT INTO user_roles (user_id, role_id, status, assigned_at, assigned_by, updated_at, updated_by, removed_at, removed_by)
                            VALUES (@userId, @roleId, 1, CURRENT_TIMESTAMP, @actorUserId, CURRENT_TIMESTAMP, @actorUserId, NULL, NULL);
                            """, new { userId = target.UserId.Value, roleId = studentRoleId.Value, actorUserId }, transaction);
                    }
                }

                await TryAuditStudentAccessAsync(connection, transaction, actorUserId, target.UserId.Value, collegeId, "student_access_approved");
            }

            await transaction.CommitAsync();
            _logger.LogInformation("Student access approved. StudentId={StudentId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", studentId, collegeId, actorUserId);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        return (await GetStudentAccessAsync(collegeId)).FirstOrDefault(x => x.StudentId == studentId);
    }

    public async Task<StudentAccessRecordDto?> RejectStudentAccessAsync(
        long studentId,
        long collegeId,
        string reason,
        long? actorUserId)
    {
        await using var connection = CreateConnection();
        await EnsureStudentAccessSchemaAsync(connection);
        if (connection.State != System.Data.ConnectionState.Open)
            await connection.OpenAsync();

        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            var target = await LoadEligibleStudentTargetAsync(connection, transaction, studentId, collegeId);
            if (target is null)
            {
                await transaction.RollbackAsync();
                return null;
            }

            await connection.ExecuteAsync("""
                INSERT INTO student_access_approvals (
                    student_id, college_id, access_status, rejection_reason,
                    reviewed_by, reviewed_at, created_at, updated_at
                ) VALUES (
                    @studentId, @collegeId, 'Rejected', @reason,
                    @actorUserId, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                ON DUPLICATE KEY UPDATE
                    college_id = VALUES(college_id),
                    access_status = 'Rejected',
                    rejection_reason = VALUES(rejection_reason),
                    reviewed_by = VALUES(reviewed_by),
                    reviewed_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP;
                """, new { studentId, collegeId, reason, actorUserId }, transaction);

            if (target.UserId is > 0)
            {
                await connection.ExecuteAsync("""
                    UPDATE user_roles ur
                    INNER JOIN roles r ON r.role_id = ur.role_id
                    SET ur.status = 0,
                        ur.removed_at = CURRENT_TIMESTAMP,
                        ur.removed_by = @actorUserId,
                        ur.updated_at = CURRENT_TIMESTAMP,
                        ur.updated_by = @actorUserId
                    WHERE ur.user_id = @userId
                      AND UPPER(TRIM(r.role_code)) = 'STUDENT'
                      AND ur.status = 1
                      AND ur.removed_at IS NULL;
                    """, new { userId = target.UserId.Value, actorUserId }, transaction);

                await TryAuditStudentAccessAsync(connection, transaction, actorUserId, target.UserId.Value, collegeId, "student_access_rejected");
            }

            await transaction.CommitAsync();
            _logger.LogInformation("Student access rejected. StudentId={StudentId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", studentId, collegeId, actorUserId);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        return (await GetStudentAccessAsync(collegeId)).FirstOrDefault(x => x.StudentId == studentId);
    }

    public async Task<StudentAccessRecordDto?> ReconsiderStudentAccessAsync(
        long studentId,
        long collegeId,
        string? notes,
        long? actorUserId)
    {
        await using var connection = CreateConnection();
        await EnsureStudentAccessSchemaAsync(connection);
        if (connection.State != System.Data.ConnectionState.Open)
            await connection.OpenAsync();

        await using var transaction = await connection.BeginTransactionAsync();
        try
        {
            var target = await LoadEligibleStudentTargetAsync(connection, transaction, studentId, collegeId);
            if (target is null)
            {
                await transaction.RollbackAsync();
                return null;
            }

            var currentStatus = await connection.ExecuteScalarAsync<string?>(
                "SELECT access_status FROM student_access_approvals WHERE student_id = @studentId AND college_id = @collegeId FOR UPDATE;",
                new { studentId, collegeId }, transaction);
            if (!string.Equals(NormalizeAccessApprovalStatus(currentStatus), "Rejected", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Only rejected student access records can be resubmitted for reconsideration.");

            await connection.ExecuteAsync("""
                UPDATE student_access_approvals
                SET access_status = 'Resubmitted',
                    resubmission_notes = COALESCE(@notes, resubmission_notes),
                    resubmission_count = resubmission_count + 1,
                    resubmitted_by = @actorUserId,
                    resubmitted_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE student_id = @studentId AND college_id = @collegeId;
                """, new { studentId, collegeId, notes, actorUserId }, transaction);

            if (target.UserId is > 0)
                await TryAuditStudentAccessAsync(connection, transaction, actorUserId, target.UserId.Value, collegeId, "student_access_reconsidered");

            await transaction.CommitAsync();
            _logger.LogInformation("Student access reopened for reconsideration. StudentId={StudentId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", studentId, collegeId, actorUserId);
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }

        return (await GetStudentAccessAsync(collegeId)).FirstOrDefault(x => x.StudentId == studentId);
    }

    private static async Task EnsureStudentAccessSchemaAsync(MySqlConnection connection)
    {
        if (connection.State != System.Data.ConnectionState.Open)
            await connection.OpenAsync();

        var cacheKey = string.IsNullOrWhiteSpace(connection.Database)
            ? null
            : $"{connection.DataSource}|{connection.Database}";
        if (cacheKey is not null && _ensuredStudentAccessSchemas.ContainsKey(cacheKey))
            return;

        await connection.ExecuteAsync("""
            CREATE TABLE IF NOT EXISTS student_access_approvals (
                student_access_approval_id BIGINT NOT NULL AUTO_INCREMENT,
                student_id BIGINT NOT NULL,
                college_id BIGINT NOT NULL,
                access_status VARCHAR(30) NOT NULL DEFAULT 'Pending',
                rejection_reason VARCHAR(500) NULL,
                resubmission_notes VARCHAR(500) NULL,
                resubmission_count INT NOT NULL DEFAULT 0,
                reviewed_by BIGINT NULL,
                reviewed_at DATETIME NULL,
                resubmitted_by BIGINT NULL,
                resubmitted_at DATETIME NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (student_access_approval_id),
                UNIQUE KEY uq_student_access_approval_student (student_id),
                KEY ix_student_access_approval_college_status (college_id, access_status)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            """);

        if (cacheKey is not null)
            _ensuredStudentAccessSchemas[cacheKey] = 1;
    }

    private static async Task<EligibleStudentTargetRow?> LoadEligibleStudentTargetAsync(
        MySqlConnection connection,
        MySqlTransaction transaction,
        long studentId,
        long collegeId)
    {
        return await connection.QuerySingleOrDefaultAsync<EligibleStudentTargetRow>("""
            SELECT s.student_id AS StudentId,
                   s.admission_id AS AdmissionId,
                   s.user_id AS UserId,
                   s.college_id AS CollegeId,
                   COALESCE(s.academic_year_id, sa.AcademicYearId) AS AcademicYearId,
                   s.student_code AS StudentCode,
                   u.employee_user_id AS UserLoginId,
                   CASE WHEN spfd.student_id IS NOT NULL THEN 1 ELSE 0 END AS HasFormDataRow,
                   spfd.form_data AS FormDataJson,
                   sa.AdmissionNo AS AdmissionNumber,
                   sa.RegistrationNo AS RegistrationNumber
            FROM students s
            INNER JOIN studentadmissions sa
                ON sa.AdmissionId = s.admission_id
            LEFT JOIN student_profiles sp
                ON sp.StudentId = s.student_id
               AND sp.IsDeleted = 0
            LEFT JOIN student_profile_form_data spfd
                ON spfd.student_id = s.student_id
            LEFT JOIN users u
                ON u.user_id = s.user_id
               AND u.deleted_at IS NULL
            WHERE s.student_id = @studentId
              AND s.college_id = @collegeId
              AND s.deleted_at IS NULL
              AND s.status = 1
              AND sa.IsDeleted = 0
              AND sa.IsActive = 1
              AND sa.IsRejected = 0
              AND UPPER(TRIM(COALESCE(NULLIF(sa.AdmissionStatus, ''), sa.Status, ''))) = 'APPROVED'
              AND (sp.StudentProfileId IS NULL OR (sp.IsActive = 1 AND UPPER(TRIM(COALESCE(sp.ProfileStatus, ''))) NOT IN ('INACTIVE', 'SUSPENDED')))
              AND (s.user_id IS NULL OR NOT EXISTS (
                  SELECT 1 FROM employee_profiles ep
                  WHERE ep.user_id = s.user_id
                    AND ep.deleted_at IS NULL
                    AND ep.status = 1
              ))
            LIMIT 1
            FOR UPDATE OF s;
            """, new { studentId, collegeId }, transaction);
    }

    private static string NormalizeAccessApprovalStatus(string? rawStatus)
    {
        var normalized = rawStatus?.Trim() ?? string.Empty;
        if (normalized.Equals("Approved", StringComparison.OrdinalIgnoreCase)) return "Approved";
        if (normalized.Equals("Rejected", StringComparison.OrdinalIgnoreCase)) return "Rejected";
        if (normalized.Equals("Resubmitted", StringComparison.OrdinalIgnoreCase)) return "Resubmitted";
        return "Pending";
    }

    private static async Task TryAuditStudentAccessAsync(
        MySqlConnection connection,
        MySqlTransaction transaction,
        long? actorUserId,
        long targetUserId,
        long collegeId,
        string action)
    {
        var auditExists = await connection.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_access_audits';
            """, transaction: transaction);
        if (auditExists == 0)
            return;

        await connection.ExecuteAsync("""
            INSERT INTO user_access_audits (actor_user_id, target_user_id, college_id, action, correlation_id)
            VALUES (@actorUserId, @targetUserId, @collegeId, @action, NULL);
            """, new { actorUserId, targetUserId, collegeId, action }, transaction);
    }

    private static bool IsAdmissionOrInternalCode(string? value) =>
        StudentRollNumberResolver.IsAdmissionOrInternalCode(value);

    private sealed class StudentAccessRow
    {
        public long StudentId { get; set; }
        public long? AdmissionId { get; set; }
        public long? UserId { get; set; }
        public long CollegeId { get; set; }
        public string? StudentCode { get; set; }
        public string? UserLoginId { get; set; }
        public string? FormDataJson { get; set; }
        public string StudentName { get; set; } = string.Empty;
        public string? AdmissionNumber { get; set; }
        public string? RegistrationNumber { get; set; }
        public long? CourseId { get; set; }
        public string? Course { get; set; }
        public long? BranchId { get; set; }
        public string? Branch { get; set; }
        public string? BranchCode { get; set; }
        public long? DepartmentId { get; set; }
        public string? Department { get; set; }
        public long? SectionId { get; set; }
        public string? Section { get; set; }
        public int? Semester { get; set; }
        public long? AcademicYearId { get; set; }
        public string? AcademicYear { get; set; }
        public string? Mobile { get; set; }
        public string? Email { get; set; }
        public string? RawAdmissionStatus { get; set; }
        public bool IsAdmissionApproved { get; set; }
        public bool IsAdmissionRejected { get; set; }
        public byte RawStudentStatus { get; set; }
        public string? ProfileStatus { get; set; }
        public long? RoleId { get; set; }
        public string? RoleName { get; set; }
        public string? RoleCode { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }

    private sealed class StudentAccessApprovalRow
    {
        public long StudentId { get; set; }
        public string? AccessStatus { get; set; }
        public string? RejectionReason { get; set; }
        public string? ResubmissionNotes { get; set; }
        public int ResubmissionCount { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public DateTime? ResubmittedAt { get; set; }
    }

    private sealed class EligibleStudentTargetRow
    {
        public long StudentId { get; set; }
        public long? AdmissionId { get; set; }
        public long? UserId { get; set; }
        public long CollegeId { get; set; }
        public long AcademicYearId { get; set; }
        public string? StudentCode { get; set; }
        public string? UserLoginId { get; set; }
        public bool HasFormDataRow { get; set; }
        public string? FormDataJson { get; set; }
        public string? AdmissionNumber { get; set; }
        public string? RegistrationNumber { get; set; }
    }

    private sealed class RolePermissionRow
    {
        public string ModuleKey { get; set; } = string.Empty;
        public bool CanView { get; set; }
        public bool CanCreate { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
        public bool CanExport { get; set; }
    }

    private sealed class StaffTargetRow
    {
        public string RoleCode { get; set; } = string.Empty;
        public long UserId { get; set; }
        public string DesignationTitle { get; set; } = string.Empty;
    }
}
