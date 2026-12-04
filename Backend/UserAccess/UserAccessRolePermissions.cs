using Dapper;
namespace BTech.UserAccess;
public sealed partial class UserAccessService
{
    public async Task<long[]> AssignedYears(long userId)
    {await using var c=await OpenAsync();return (await c.QueryAsync<long>("SELECT academic_year_id FROM user_academic_year_access WHERE user_id=@userId ORDER BY academic_year_id",new{userId})).ToArray();}
    public async Task<object> RolePermissions(long roleId,long collegeId)
    {
        await using var c = await OpenAsync();
        return await c.QueryAsync("""
            SELECT rp.module_key AS moduleKey, rp.can_view AS canView, rp.can_create AS canCreate,
                   rp.can_edit AS canEdit, rp.can_delete AS canDelete, rp.can_export AS canExport,
                   f.role_id IS NOT NULL AS includeFutureModules
            FROM role_permissions rp
            LEFT JOIN college_admin_full_access f ON f.role_id=rp.role_id AND f.college_id=rp.college_id
            WHERE rp.role_id=@roleId AND rp.college_id=@collegeId
            """, new { roleId, collegeId });
    }
    public async Task SaveRolePermissions(long roleId,ModuleAccessRequest request,long actor,string trace)
    {
        await using var c=await OpenAsync();await using var tx=await c.BeginTransactionAsync();
        await ValidateRoles(c,tx,request.CollegeId,[roleId]);
        var scope = new { roleId, collegeId = request.CollegeId, actor };
        if (await c.ExecuteScalarAsync<long?>(
            "SELECT college_id FROM colleges WHERE college_id=@collegeId AND status=1 AND deleted_at IS NULL FOR UPDATE", scope, tx) == null)
            throw new ArgumentException("Choose an active college.");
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
            await Audit(c, tx, actor, null, request.CollegeId, "role_full_access_enabled:" + roleId, trace);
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
        if(request.Permissions.Count>100 || request.Permissions.Select(p=>p.ModuleKey.ToLowerInvariant()).Distinct().Count()!=request.Permissions.Count)throw new ArgumentException("Provide unique module keys (maximum 100).");
        foreach(var p in request.Permissions)
        {
            if(await c.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM permission_modules WHERE module_key=@key AND status=1",new{key=p.ModuleKey},tx)!=1)throw new ArgumentException("Unknown or inactive module: "+p.ModuleKey);
            await c.ExecuteAsync("""
                INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export,created_by)
                VALUES(@roleId,@collegeId,@ModuleKey,@CanView,@CanCreate,@CanEdit,@CanDelete,@CanExport,@actor)
                ON DUPLICATE KEY UPDATE can_view=VALUES(can_view),can_create=VALUES(can_create),can_edit=VALUES(can_edit),can_delete=VALUES(can_delete),can_export=VALUES(can_export),updated_by=@actor
                """,new{roleId,collegeId=request.CollegeId,p.ModuleKey,p.CanView,p.CanCreate,p.CanEdit,p.CanDelete,p.CanExport,actor},tx);
        }
        await Audit(c,tx,actor,null,request.CollegeId,"role_permissions_updated:"+roleId,trace);await tx.CommitAsync();
    }
}
