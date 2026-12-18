using Dapper;
using MySqlConnector;
namespace BTech.UserAccess;
public sealed partial class UserAccessService
{
    public async Task<long[]> AssignedYears(long userId)
    {await using var c=await OpenAsync();return (await c.QueryAsync<long>("SELECT academic_year_id FROM user_academic_year_access WHERE user_id=@userId ORDER BY academic_year_id",new{userId})).ToArray();}
    public async Task<object> RolePermissions(long roleId,long collegeId)
    {
        // A Super Admin's current tenant can differ from the organization selected in the matrix.
        await using var c = await OpenAsync(collegeId: collegeId);
        return await c.QueryAsync("""
            SELECT rp.module_key AS moduleKey, rp.can_view AS canView, rp.can_create AS canCreate,
                   rp.can_edit AS canEdit, rp.can_delete AS canDelete, rp.can_export AS canExport,
                   f.role_id IS NOT NULL AS includeFutureModules
            FROM role_permissions rp
            LEFT JOIN college_admin_full_access f ON f.role_id=rp.role_id AND f.college_id=rp.college_id
            WHERE rp.role_id=@roleId AND rp.college_id=@collegeId
            """, new { roleId, collegeId });
    }
    public async Task SaveRolePermissions(long roleId, ModuleAccessRequest request, long actor, string trace, string authorizationRole)
    {
        var requestedCollegeId = request.CollegeId;
        if (roleId <= 0 || requestedCollegeId <= 0)
            throw new CollegeScopeValidationException(400, "INVALID_ROLE_OR_COLLEGE_ID",
                "A positive roleId and collegeId are required.", requestedCollegeId, null, null, null);

        // The organization directory is sourced from Master DB. Validate the same
        // colleges row here before resolving/opening the selected tenant database.
        await using var master = await _masterFactory.OpenConnectionAsync();
        var college = await master.QuerySingleOrDefaultAsync<CollegeScopeRow>(
            """
            SELECT college_id AS CollegeId, status AS Status, deleted_at AS DeletedAt
            FROM colleges
            WHERE college_id=@collegeId
            LIMIT 1
            """, new { collegeId = requestedCollegeId });

        var resolvedCollegeId = college?.CollegeId;
        _logger.LogInformation(
            "Role permission scope requested. UserId={UserId}, RoleId={RoleId}, RequestedCollegeId={RequestedCollegeId}, ResolvedCollegeId={ResolvedCollegeId}, CollegeStatus={CollegeStatus}, DeletedAt={DeletedAt}, AuthorizationRole={AuthorizationRole}, CorrelationId={CorrelationId}",
            actor, roleId, requestedCollegeId, resolvedCollegeId, college?.Status, college?.DeletedAt,
            authorizationRole, trace);

        if (college is null)
            throw new CollegeScopeValidationException(404, "COLLEGE_NOT_FOUND",
                $"College {requestedCollegeId} does not exist.", requestedCollegeId, null, null, null);

        if (college.Status != 1 || college.DeletedAt is not null)
            throw new CollegeScopeValidationException(409, "COLLEGE_NOT_ACTIVE",
                $"College {requestedCollegeId} is inactive or deleted. Only colleges with status = 1 and deleted_at IS NULL can receive role permissions.",
                requestedCollegeId, resolvedCollegeId, college.Status, college.DeletedAt);

        // Super Admins may select any active organization in the UI. Do not compare
        // this target against the Super Admin user's own college assignment.
        await using var c = await OpenAsync(trace, requestedCollegeId);
        await using var tx = await c.BeginTransactionAsync();
        await ValidateRoles(c, tx, requestedCollegeId, [roleId]);

        var tenantCollege = await c.QuerySingleOrDefaultAsync<CollegeScopeRow>(
            """
            SELECT college_id AS CollegeId, status AS Status, deleted_at AS DeletedAt
            FROM colleges
            WHERE college_id=@collegeId
            LIMIT 1
            FOR UPDATE
            """, new { collegeId = requestedCollegeId }, tx);

        if (tenantCollege is null || tenantCollege.Status != 1 || tenantCollege.DeletedAt is not null)
        {
            _logger.LogWarning(
                "Role permission save rejected by tenant college state. UserId={UserId}, RoleId={RoleId}, RequestedCollegeId={RequestedCollegeId}, ResolvedCollegeId={ResolvedCollegeId}, CollegeStatus={CollegeStatus}, DeletedAt={DeletedAt}, AuthorizationRole={AuthorizationRole}, CorrelationId={CorrelationId}",
                actor, roleId, requestedCollegeId, tenantCollege?.CollegeId, tenantCollege?.Status,
                tenantCollege?.DeletedAt, authorizationRole, trace);
            throw new CollegeScopeValidationException(409, "COLLEGE_NOT_ACTIVE",
                $"College {requestedCollegeId} is inactive or deleted in its tenant database. Only colleges with status = 1 and deleted_at IS NULL can receive role permissions.",
                requestedCollegeId, tenantCollege?.CollegeId, tenantCollege?.Status, tenantCollege?.DeletedAt);
        }

        var scope = new { roleId, collegeId = requestedCollegeId, actor };
        var isCollegeAdmin = await c.ExecuteScalarAsync<bool>(
            "SELECT role_code='COLLEGE_ADMIN' FROM roles WHERE role_id=@roleId", scope, tx);
        if (request.IncludeFutureModules && !isCollegeAdmin)
            throw new ArgumentException("Automatic access to future modules is available only for College Admin.");
        if (request.IncludeFutureModules)
        {
            await c.ExecuteAsync("""
                INSERT INTO college_admin_full_access(role_id,college_id,granted_by)
                VALUES(@roleId,@collegeId,@actor)
                ON DUPLICATE KEY UPDATE granted_by=@actor;
                INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export,created_by)
                SELECT @roleId,@collegeId,module_key,1,1,1,1,1,@actor FROM permission_modules WHERE status=1
                ON DUPLICATE KEY UPDATE can_view=1,can_create=1,can_edit=1,can_delete=1,can_export=1,updated_by=@actor;
                """, scope, tx);
            await Audit(c, tx, actor, null, requestedCollegeId, "role_full_access_enabled:" + roleId, trace);
            await tx.CommitAsync();
            return;
        }
        if (isCollegeAdmin && await c.ExecuteAsync("""
            DELETE FROM college_admin_full_access WHERE role_id=@roleId AND college_id=@collegeId
            """, scope, tx) > 0)
        {
            await c.ExecuteAsync("""
                UPDATE role_permissions SET can_view=0,can_create=0,can_edit=0,can_delete=0,can_export=0,updated_by=@actor
                WHERE role_id=@roleId AND college_id=@collegeId
                """, scope, tx);
        }
        if (request.Permissions.Count > 100 ||
            request.Permissions.Any(p => string.IsNullOrWhiteSpace(p.ModuleKey)) ||
            request.Permissions.Select(p => p.ModuleKey.ToLowerInvariant()).Distinct().Count() != request.Permissions.Count)
            throw new ArgumentException("Provide unique module keys (maximum 100).");
        foreach (var p in request.Permissions)
        {
            if (await c.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM permission_modules WHERE module_key=@key AND status=1", new { key = p.ModuleKey }, tx) != 1)
                throw new ArgumentException("Unknown or inactive module: " + p.ModuleKey);
            await c.ExecuteAsync("""
                INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export,created_by)
                VALUES(@roleId,@collegeId,@ModuleKey,@CanView,@CanCreate,@CanEdit,@CanDelete,@CanExport,@actor)
                ON DUPLICATE KEY UPDATE can_view=VALUES(can_view),can_create=VALUES(can_create),can_edit=VALUES(can_edit),can_delete=VALUES(can_delete),can_export=VALUES(can_export),updated_by=@actor
                """, new { roleId, collegeId = requestedCollegeId, p.ModuleKey, p.CanView, p.CanCreate, p.CanEdit, p.CanDelete, p.CanExport, actor }, tx);
        }
        await Audit(c, tx, actor, null, requestedCollegeId, "role_permissions_updated:" + roleId, trace);
        await tx.CommitAsync();
    }

    private sealed class CollegeScopeRow
    {
        public long CollegeId { get; set; }
        public int Status { get; set; }
        public DateTime? DeletedAt { get; set; }
    }
}

public sealed class CollegeScopeValidationException : Exception
{
    public int HttpStatusCode { get; }
    public string Code { get; }
    public long RequestedCollegeId { get; }
    public long? ResolvedCollegeId { get; }
    public int? CollegeStatus { get; }
    public DateTime? DeletedAt { get; }

    public CollegeScopeValidationException(int httpStatusCode, string code, string message,
        long requestedCollegeId, long? resolvedCollegeId, int? collegeStatus, DateTime? deletedAt)
        : base(message)
    {
        HttpStatusCode = httpStatusCode;
        Code = code;
        RequestedCollegeId = requestedCollegeId;
        ResolvedCollegeId = resolvedCollegeId;
        CollegeStatus = collegeStatus;
        DeletedAt = deletedAt;
    }
}
