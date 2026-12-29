using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using BTech.MultiTenancy;
using Dapper;

namespace BTech.Canteen.Data;

/// <summary>
/// Read-only BTech user projection. Unlike Inter's Users(UserId INT) entity,
/// BTech uses users(user_id BIGINT), user_roles and roles in EACH college tenant.
/// No changes to BTech's existing User/Role classes are needed.
/// </summary>
public sealed record BTechCanteenUser(
    long UserId,
    long CollegeId,
    string FullName,
    string? Email,
    string? Mobile,
    string EmployeeUserId,
    string? StudentCode,
    string? RoleCodes);

public sealed class BTechCanteenUserReader
{
    private readonly ITenantConnectionFactory _tenants;
    public BTechCanteenUserReader(ITenantConnectionFactory tenants) =>
        _tenants = tenants ?? throw new ArgumentNullException(nameof(tenants));

    /// <remarks>CollegeId must come from trusted BTech server-side tenant scope, not request body.</remarks>
    public async Task<BTechCanteenUser?> FindAsync(
        long userId, long collegeId, CancellationToken ct = default)
    {
        if (userId <= 0 || collegeId <= 0) throw new ArgumentOutOfRangeException(nameof(userId));
        await using var connection = _tenants.CreateConnection();
        await connection.OpenAsync(ct);
        const string sql = @"
            SELECT u.user_id AS UserId, u.college_id AS CollegeId,
                   u.full_name AS FullName, u.email AS Email,
                   u.mobile AS Mobile, u.employee_user_id AS EmployeeUserId,
                   (SELECT s.student_code
                      FROM students s
                     WHERE s.user_id = u.user_id AND s.college_id = @CollegeId
                       AND s.status = 1 AND s.deleted_at IS NULL
                     LIMIT 1) AS StudentCode,
                   (SELECT GROUP_CONCAT(DISTINCT r.role_code ORDER BY r.role_code SEPARATOR ',')
                      FROM user_roles ur
                      JOIN roles r ON r.role_id = ur.role_id
                     WHERE ur.user_id = u.user_id AND ur.status = 1
                       AND ur.removed_at IS NULL AND r.status = 1
                       AND r.deleted_at IS NULL) AS RoleCodes
              FROM users u
             WHERE u.user_id = @UserId AND u.college_id = @CollegeId
               AND u.status = 1 AND u.deleted_at IS NULL
             LIMIT 1;";
        return await connection.QuerySingleOrDefaultAsync<BTechCanteenUser>(
            new CommandDefinition(sql, new { UserId = userId, CollegeId = collegeId }, cancellationToken: ct));
    }
}
