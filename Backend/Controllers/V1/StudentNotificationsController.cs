using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/student-portal/notifications")]
public sealed class StudentNotificationsController(ITenantConnectionFactory connections) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT")) return Forbid();
        var college = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var user = CollegeDataScope.Actor(HttpContext);
        await using var db = new MySqlConnection(connections.GetConnectionString());
        await db.OpenAsync(cancellationToken);
        var student = await db.QuerySingleOrDefaultAsync<long?>(new CommandDefinition("""
            SELECT st.student_id FROM students st
            JOIN users u ON u.user_id=st.user_id AND u.college_id=st.college_id
            WHERE st.user_id=@UserId AND st.college_id=@CollegeId AND st.status=1 AND st.deleted_at IS NULL
            ORDER BY st.student_id DESC LIMIT 1
            """, new { UserId = user, CollegeId = college }, cancellationToken: cancellationToken));
        if (!student.HasValue) return Ok(new { success = true, data = Array.Empty<object>() });
        var rows = await db.QueryAsync(new CommandDefinition("""
            SELECT notification_id AS id,title,message,module_key AS module,target_route AS targetRoute,
                   entity_type AS entityType,entity_id AS entityId,
                   CASE WHEN read_at IS NULL AND notification_status='UNREAD' THEN 0 ELSE 1 END AS `read`,
                   DATE_FORMAT(created_at,'%Y-%m-%d') AS date, DATE_FORMAT(created_at,'%H:%i') AS timestamp
            FROM student_module_notifications
            WHERE college_id=@CollegeId AND student_id=@StudentId
            ORDER BY created_at DESC, notification_id DESC LIMIT 50
            """, new { CollegeId = college, StudentId = student.Value }, cancellationToken: cancellationToken));
        return Ok(new { success = true, data = rows });
    }

    [HttpPatch("{id:long}/read")]
    public async Task<IActionResult> MarkRead(long id, CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT")) return Forbid();
        var college = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var user = CollegeDataScope.Actor(HttpContext);
        await using var db = new MySqlConnection(connections.GetConnectionString());
        await db.OpenAsync(cancellationToken);
        var count = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE student_module_notifications n JOIN students st ON st.student_id=n.student_id
            SET n.notification_status='READ', n.read_at=COALESCE(n.read_at,UTC_TIMESTAMP()), n.updated_at=UTC_TIMESTAMP(), n.updated_by=@UserId
            WHERE n.notification_id=@Id AND n.college_id=@CollegeId AND st.user_id=@UserId AND st.college_id=@CollegeId
            """, new { Id = id, CollegeId = college, UserId = user }, cancellationToken: cancellationToken));
        return count == 0 ? NotFound(new { success = false, message = "Notification not found." }) : Ok(new { success = true });
    }

    [HttpPatch("read-all")]
    public async Task<IActionResult> MarkAllRead(CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT")) return Forbid();
        var college = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var user = CollegeDataScope.Actor(HttpContext);
        await using var db = new MySqlConnection(connections.GetConnectionString());
        await db.OpenAsync(cancellationToken);
        await db.ExecuteAsync(new CommandDefinition("""
            UPDATE student_module_notifications n JOIN students st ON st.student_id=n.student_id
            SET n.notification_status='READ', n.read_at=COALESCE(n.read_at,UTC_TIMESTAMP()), n.updated_at=UTC_TIMESTAMP(), n.updated_by=@UserId
            WHERE n.college_id=@CollegeId AND st.user_id=@UserId AND st.college_id=@CollegeId AND n.read_at IS NULL
            """, new { CollegeId = college, UserId = user }, cancellationToken: cancellationToken));
        return Ok(new { success = true });
    }
}
