
using System.Security.Claims;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Route("api/v1/exam-incidents")]
[Authorize]
public sealed class ExamIncidentsController : ControllerBase
{
    private readonly ITenantConnectionFactory _connectionFactory;
    private readonly ILogger<ExamIncidentsController> _logger;

    private static readonly HashSet<string> AllowedSeverities =
        new(StringComparer.OrdinalIgnoreCase)
        {
            "LOW", "MEDIUM", "HIGH", "CRITICAL"
        };

    private static readonly HashSet<string> AllowedStatuses =
        new(StringComparer.OrdinalIgnoreCase)
        {
            "OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"
        };

    public ExamIncidentsController(
        ITenantConnectionFactory connectionFactory,
        ILogger<ExamIncidentsController> logger)
    {
        _connectionFactory = connectionFactory;
        _logger = logger;
    }

    private long? Actor =>
        long.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? User.FindFirstValue("user_id"),
            out var id) && id > 0 ? id : null;

    private MySqlConnection Connection()
    {
        var connectionString = _connectionFactory.GetConnectionString();

        if (string.IsNullOrWhiteSpace(connectionString))
            throw new InvalidOperationException(
                "Tenant database connection is not resolved.");

        return new MySqlConnection(connectionString);
    }

    // GET /api/v1/exam-incidents
    [HttpGet]
    public async Task<IActionResult> GetIncidents(
        [FromQuery] long? collegeId,
        [FromQuery] long? examScheduleId,
        [FromQuery] string? status,
        CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(status) &&
            !AllowedStatuses.Contains(status.Trim()))
            return BadRequest(new
            {
                success = false,
                message = "Invalid incident status."
            });

        var scopedCollegeId =
            CollegeDataScope.Resolve(HttpContext, collegeId);

        await using var connection = Connection();
        await connection.OpenAsync(ct);

        const string sql = """
            SELECT
                i.incident_id AS incidentId,
                i.exam_schedule_id AS examScheduleId,
                i.student_id AS studentId,
                s.student_code AS studentCode,
                s.full_name AS studentName,
                e.exam_name AS examName,
                es.exam_date AS examDate,
                es.start_time AS startTime,
                es.end_time AS endTime,
                i.incident_type AS incidentType,
                i.severity,
                i.description,
                i.action_taken AS actionTaken,
                i.status,
                i.reported_at AS reportedAt,
                i.reported_by AS reportedBy,
                i.created_at AS createdAt,
                i.updated_at AS updatedAt
            FROM exam_incidents i
            INNER JOIN exam_schedules es
                ON es.exam_schedule_id = i.exam_schedule_id
            INNER JOIN exams e
                ON e.exam_id = es.exam_id
            LEFT JOIN students s
                ON s.student_id = i.student_id
               AND s.college_id = e.college_id
            WHERE e.college_id = @CollegeId
              AND es.deleted_at IS NULL
              AND e.deleted_at IS NULL
              AND i.deleted_at IS NULL
              AND (@ExamScheduleId IS NULL
                   OR i.exam_schedule_id = @ExamScheduleId)
              AND (@Status IS NULL OR i.status = @Status)
            ORDER BY i.reported_at DESC, i.incident_id DESC;
            """;

        var rows = await connection.QueryAsync(
            new CommandDefinition(
                sql,
                new
                {
                    CollegeId = scopedCollegeId,
                    ExamScheduleId = examScheduleId,
                    Status = string.IsNullOrWhiteSpace(status)
                        ? null
                        : status.Trim().ToUpperInvariant()
                },
                cancellationToken: ct));

        var data = rows.ToList();

        return Ok(new
        {
            success = true,
            message = "Exam incidents retrieved successfully.",
            data,
            count = data.Count
        });
    }

    // POST /api/v1/exam-incidents
    [HttpPost]
    public async Task<IActionResult> CreateIncident(
        [FromQuery] long? collegeId,
        [FromBody] CreateExamIncidentRequest request,
        CancellationToken ct)
    {
        if (request == null ||
            request.ExamScheduleId <= 0 ||
            string.IsNullOrWhiteSpace(request.IncidentType) ||
            string.IsNullOrWhiteSpace(request.Description))
            return BadRequest(new
            {
                success = false,
                message = "Exam schedule, incident type and description are required."
            });

        if (request.IncidentType.Trim().Length > 100 ||
            request.Description.Trim().Length > 2000 ||
            (request.ActionTaken?.Length ?? 0) > 2000)
            return BadRequest(new
            {
                success = false,
                message = "One or more text fields exceed the allowed length."
            });

        var severity = string.IsNullOrWhiteSpace(request.Severity)
            ? "MEDIUM"
            : request.Severity.Trim().ToUpperInvariant();

        if (!AllowedSeverities.Contains(severity))
            return BadRequest(new
            {
                success = false,
                message = "Severity must be LOW, MEDIUM, HIGH or CRITICAL."
            });

        var scopedCollegeId =
            CollegeDataScope.Resolve(HttpContext, collegeId);

        await using var connection = Connection();
        await connection.OpenAsync(ct);

        const string scheduleSql = """
            SELECT COUNT(*)
            FROM exam_schedules es
            INNER JOIN exams e ON e.exam_id = es.exam_id
            WHERE es.exam_schedule_id = @ExamScheduleId
              AND e.college_id = @CollegeId
              AND es.deleted_at IS NULL
              AND e.deleted_at IS NULL;
            """;

        var scheduleExists = await connection.ExecuteScalarAsync<int>(
            new CommandDefinition(
                scheduleSql,
                new
                {
                    request.ExamScheduleId,
                    CollegeId = scopedCollegeId
                },
                cancellationToken: ct));

        if (scheduleExists == 0)
            return NotFound(new
            {
                success = false,
                message = "Exam schedule not found."
            });

        if (request.StudentId.HasValue)
        {
            const string studentSql = """
                SELECT COUNT(DISTINCT s.student_id)
                FROM exam_schedules es
                INNER JOIN exams e ON e.exam_id = es.exam_id
                INNER JOIN students s
                    ON s.student_id = @StudentId
                   AND s.college_id = e.college_id
                   AND s.course_id = e.course_id
                   AND s.branch_id = e.branch_id
                   AND s.academic_year_id = e.academic_year_id
                   AND s.status = 1
                   AND s.deleted_at IS NULL
                INNER JOIN student_sections ss
                    ON ss.student_id = s.student_id
                   AND ss.section_id = es.section_id
                   AND ss.academic_year_id = e.academic_year_id
                   AND ss.is_active = 1
                WHERE es.exam_schedule_id = @ExamScheduleId
                  AND e.college_id = @CollegeId
                  AND es.deleted_at IS NULL
                  AND e.deleted_at IS NULL;
                """;

            var studentExists = await connection.ExecuteScalarAsync<int>(
                new CommandDefinition(
                    studentSql,
                    new
                    {
                        request.StudentId,
                        request.ExamScheduleId,
                        CollegeId = scopedCollegeId
                    },
                    cancellationToken: ct));

            if (studentExists == 0)
                return BadRequest(new
                {
                    success = false,
                    message = "Student is not assigned to this exam schedule."
                });
        }

        const string insertSql = """
            INSERT INTO exam_incidents
            (
                exam_schedule_id,
                student_id,
                incident_type,
                severity,
                description,
                action_taken,
                status,
                reported_at,
                reported_by,
                created_by
            )
            VALUES
            (
                @ExamScheduleId,
                @StudentId,
                @IncidentType,
                @Severity,
                @Description,
                @ActionTaken,
                'OPEN',
                CURRENT_TIMESTAMP,
                @Actor,
                @Actor
            );

            SELECT LAST_INSERT_ID();
            """;

        var incidentId = await connection.ExecuteScalarAsync<long>(
            new CommandDefinition(
                insertSql,
                new
                {
                    request.ExamScheduleId,
                    request.StudentId,
                    IncidentType = request.IncidentType.Trim(),
                    Severity = severity,
                    Description = request.Description.Trim(),
                    ActionTaken = request.ActionTaken?.Trim(),
                    Actor
                },
                cancellationToken: ct));

        return Ok(new
        {
            success = true,
            message = "Exam incident reported successfully.",
            incidentId
        });
    }

    // PUT /api/v1/exam-incidents/{incidentId}
    [HttpPut("{incidentId:long}")]
    public async Task<IActionResult> UpdateIncident(
        long incidentId,
        [FromQuery] long? collegeId,
        [FromBody] UpdateExamIncidentRequest request,
        CancellationToken ct)
    {
        if (incidentId <= 0)
            return BadRequest(new
            {
                success = false,
                message = "Invalid incident ID."
            });

        if (request == null ||
            string.IsNullOrWhiteSpace(request.IncidentType) ||
            string.IsNullOrWhiteSpace(request.Description))
            return BadRequest(new
            {
                success = false,
                message = "Incident type and description are required."
            });

        if (request.IncidentType.Trim().Length > 100 ||
            request.Description.Trim().Length > 2000 ||
            (request.ActionTaken?.Length ?? 0) > 2000)
            return BadRequest(new
            {
                success = false,
                message = "One or more text fields exceed the allowed length."
            });

        var severity = request.Severity.Trim().ToUpperInvariant();
        var status = request.Status.Trim().ToUpperInvariant();

        if (!AllowedSeverities.Contains(severity) ||
            !AllowedStatuses.Contains(status))
            return BadRequest(new
            {
                success = false,
                message = "Invalid severity or status."
            });

        var scopedCollegeId =
            CollegeDataScope.Resolve(HttpContext, collegeId);

        await using var connection = Connection();
        await connection.OpenAsync(ct);

        const string updateSql = """
            UPDATE exam_incidents i
            INNER JOIN exam_schedules es
                ON es.exam_schedule_id = i.exam_schedule_id
            INNER JOIN exams e
                ON e.exam_id = es.exam_id
            SET
                i.incident_type = @IncidentType,
                i.severity = @Severity,
                i.description = @Description,
                i.action_taken = @ActionTaken,
                i.status = @Status,
                i.updated_at = CURRENT_TIMESTAMP,
                i.updated_by = @Actor
            WHERE i.incident_id = @IncidentId
              AND e.college_id = @CollegeId
              AND i.deleted_at IS NULL
              AND es.deleted_at IS NULL
              AND e.deleted_at IS NULL;
            """;

        var affected = await connection.ExecuteAsync(
            new CommandDefinition(
                updateSql,
                new
                {
                    IncidentId = incidentId,
                    CollegeId = scopedCollegeId,
                    IncidentType = request.IncidentType.Trim(),
                    Severity = severity,
                    Description = request.Description.Trim(),
                    ActionTaken = request.ActionTaken?.Trim(),
                    Status = status,
                    Actor
                },
                cancellationToken: ct));

        if (affected == 0)
            return NotFound(new
            {
                success = false,
                message = "Incident not found or no changes were made."
            });

        return Ok(new
        {
            success = true,
            message = "Exam incident updated successfully."
        });
    }

    // DELETE /api/v1/exam-incidents/{incidentId}
    [HttpDelete("{incidentId:long}")]
    public async Task<IActionResult> DeleteIncident(
        long incidentId,
        [FromQuery] long? collegeId,
        CancellationToken ct)
    {
        if (incidentId <= 0)
            return BadRequest(new
            {
                success = false,
                message = "Invalid incident ID."
            });

        var scopedCollegeId =
            CollegeDataScope.Resolve(HttpContext, collegeId);

        await using var connection = Connection();
        await connection.OpenAsync(ct);

        const string sql = """
            UPDATE exam_incidents i
            INNER JOIN exam_schedules es
                ON es.exam_schedule_id = i.exam_schedule_id
            INNER JOIN exams e
                ON e.exam_id = es.exam_id
            SET
                i.deleted_at = CURRENT_TIMESTAMP,
                i.deleted_by = @Actor,
                i.updated_by = @Actor
            WHERE i.incident_id = @IncidentId
              AND e.college_id = @CollegeId
              AND i.deleted_at IS NULL
              AND es.deleted_at IS NULL
              AND e.deleted_at IS NULL;
            """;

        var affected = await connection.ExecuteAsync(
            new CommandDefinition(
                sql,
                new
                {
                    IncidentId = incidentId,
                    CollegeId = scopedCollegeId,
                    Actor
                },
                cancellationToken: ct));

        if (affected == 0)
            return NotFound(new
            {
                success = false,
                message = "Incident not found."
            });

        return Ok(new
        {
            success = true,
            message = "Exam incident deleted successfully."
        });
    }
}

public sealed class CreateExamIncidentRequest
{
    public long ExamScheduleId { get; set; }
    public long? StudentId { get; set; }
    public string IncidentType { get; set; } = string.Empty;
    public string Severity { get; set; } = "MEDIUM";
    public string Description { get; set; } = string.Empty;
    public string? ActionTaken { get; set; }
}

public sealed class UpdateExamIncidentRequest
{
    public string IncidentType { get; set; } = string.Empty;
    public string Severity { get; set; } = "MEDIUM";
    public string Description { get; set; } = string.Empty;
    public string? ActionTaken { get; set; }
    public string Status { get; set; } = "OPEN";
}
