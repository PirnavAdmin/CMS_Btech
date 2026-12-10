using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/student-portal/events")]
public sealed class StudentEventsController(IConfiguration configuration) : ControllerBase
{
    private const string PublishedEvents = """
        SELECT e.event_id AS eventId, e.event_name AS eventName, e.description,
               e.event_type AS eventType, e.venue, e.start_at AS startAt, e.end_at AS endAt
        FROM events e
        WHERE e.college_id=@collegeId AND e.status='PUBLISHED' AND e.deleted_at IS NULL
        """;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] int page = 1, [FromQuery] int pageSize = 30,
        CancellationToken cancellationToken = default)
    {
        var collegeId = ResolveStudentCollege();
        if (page is < 1 or > 10000 || pageSize is < 1 or > 100)
            throw new ContractException(400, "INVALID_PAGING", "Page must be 1–10000 and pageSize must be 1–100.");

        await using var db = Connect();
        var rows = (await db.QueryAsync(new CommandDefinition(
            PublishedEvents + """

            ORDER BY e.start_at DESC, e.event_id DESC
            LIMIT @limit OFFSET @offset
            """, new { collegeId, limit = pageSize + 1, offset = (page - 1) * pageSize },
            cancellationToken: cancellationToken))).AsList();
        Response.Headers.CacheControl = "no-store";
        return Ok(new
        {
            success = true,
            data = rows.Take(pageSize).ToArray(),
            pagination = new { page, pageSize, hasMore = rows.Count > pageSize }
        });
    }

    [HttpGet("{eventId:long:min(1)}")]
    public async Task<IActionResult> Get(long eventId, CancellationToken cancellationToken)
    {
        var collegeId = ResolveStudentCollege();
        await using var db = Connect();
        var row = await db.QuerySingleOrDefaultAsync(new CommandDefinition(
            PublishedEvents + " AND e.event_id=@eventId",
            new { collegeId, eventId }, cancellationToken: cancellationToken));

        if (row is null)
            throw new ContractException(404, "STUDENT_EVENT_NOT_FOUND", "Event not found.");

        Response.Headers.CacheControl = "no-store";
        return Ok(new { success = true, data = row });
    }

    private long ResolveStudentCollege()
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            throw new ContractException(403, "STUDENT_REQUIRED", "An active Student role is required.");

        return CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
    }

    private MySqlConnection Connect() => new(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
}
