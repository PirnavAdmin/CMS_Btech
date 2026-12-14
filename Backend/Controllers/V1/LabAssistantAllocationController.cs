using BTech.CampusManagement;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using System.Data.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/lab-assistant-allocations")]
public sealed class LabAssistantAllocationController(ITenantConnectionFactory connections) : ControllerBase
{
    private MySqlConnection Connection() => new(connections.GetConnectionString());

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] long employeeProfileId, [FromQuery] long? collegeId = null)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "COLLEGE_ADMIN")) return Forbid();
        var college = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var db = Connection(); await db.OpenAsync();
        var userId = await FindUser(db, employeeProfileId, college);
        if (userId is null) return NotFound(new { success = false, message = "Employee profile is not linked to a user account." });
        var rows = await db.QueryAsync("""
            SELECT c.classroom_id AS classroomId,c.classroom_code AS roomNumber,c.classroom_name AS roomName,
                   c.room_type AS roomType,c.building_block AS buildingBlock,c.floor_name AS floor,c.capacity,
                   CASE WHEN a.user_id IS NULL THEN 0 ELSE 1 END AS assigned
            FROM classrooms c LEFT JOIN lab_assistant_assignments a
              ON a.college_id=c.college_id AND a.classroom_id=c.classroom_id AND a.user_id=@UserId
            WHERE c.college_id=@CollegeId AND c.deleted_at IS NULL
              AND LOWER(COALESCE(c.room_type,'')) REGEXP 'lab|workshop|drawing'
            ORDER BY c.classroom_code;
            """, new { CollegeId = college, UserId = userId });
        return Ok(new { success = true, data = rows });
    }

    [HttpPut]
    public async Task<IActionResult> Save([FromBody] SaveRequest request, [FromQuery] long? collegeId = null)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "COLLEGE_ADMIN")) return Forbid();
        var college = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var db = Connection(); await db.OpenAsync(); await using var tx = await db.BeginTransactionAsync();
        var userId = await FindUser(db, request.EmployeeProfileId, college, tx);
        if (userId is null) return NotFound(new { success = false, message = "Employee profile is not linked to a user account." });
        var ids = request.ClassroomIds.Distinct().Where(id => id > 0).ToArray();
        var valid = (await db.QueryAsync<long>(new CommandDefinition("""
            SELECT classroom_id FROM classrooms WHERE college_id=@CollegeId AND deleted_at IS NULL
              AND classroom_id IN @Ids AND LOWER(COALESCE(room_type,'')) REGEXP 'lab|workshop|drawing';
            """, new { CollegeId = college, Ids = ids }, tx))).ToHashSet();
        if (valid.Count != ids.Length) return BadRequest(new { success = false, message = "Only laboratory, workshop, or drawing rooms can be assigned." });
        await db.ExecuteAsync(new CommandDefinition("DELETE FROM lab_assistant_assignments WHERE college_id=@CollegeId AND user_id=@UserId", new { CollegeId = college, UserId = userId }, tx));
        if (valid.Count > 0) await db.ExecuteAsync(new CommandDefinition("INSERT INTO lab_assistant_assignments(college_id,classroom_id,user_id) VALUES(@CollegeId,@ClassroomId,@UserId)", valid.Select(id => new { CollegeId = college, ClassroomId = id, UserId = userId }), tx));
        await tx.CommitAsync();
        return Ok(new { success = true, data = valid.OrderBy(id => id).ToArray() });
    }

    private static Task<long?> FindUser(MySqlConnection db, long profileId, long college, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<long?>(new CommandDefinition("SELECT user_id FROM employee_profiles WHERE employee_profile_id=@ProfileId AND deleted_at IS NULL LIMIT 1", new { ProfileId = profileId }, tx));

    public sealed record SaveRequest(long EmployeeProfileId, IReadOnlyList<long> ClassroomIds);
}
