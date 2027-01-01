
using System.Security.Claims;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Route("api/v1/exam-attendance")]
[Authorize]
public sealed class ExamAttendanceController : ControllerBase
{
    private readonly ITenantConnectionFactory _connectionFactory;
    private readonly ILogger<ExamAttendanceController> _logger;

    private static readonly HashSet<string> AllowedStatuses =
        new(StringComparer.OrdinalIgnoreCase)
        {
            "PRESENT",
            "ABSENT",
            "LATE"
        };

    public ExamAttendanceController(
        ITenantConnectionFactory connectionFactory,
        ILogger<ExamAttendanceController> logger)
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

    // GET /api/v1/exam-attendance/schedule/{examScheduleId}
    [HttpGet("schedule/{examScheduleId:long}")]
    public async Task<IActionResult> GetAttendance(
        long examScheduleId,
        [FromQuery] long? collegeId,
        CancellationToken ct)
    {
        if (examScheduleId <= 0)
            return BadRequest(new
            {
                success = false,
                message = "Invalid exam schedule ID."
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
                    ExamScheduleId = examScheduleId,
                    CollegeId = scopedCollegeId
                },
                cancellationToken: ct));

        if (scheduleExists == 0)
            return NotFound(new
            {
                success = false,
                message = "Exam schedule not found."
            });

        const string sql = """
            SELECT
                s.student_id AS studentId,
                s.student_code AS studentCode,
                s.full_name AS fullName,
                COALESCE(ea.attendance_status, 'NOT_MARKED')
                    AS attendanceStatus,
                ea.remarks AS remarks,
                ea.marked_at AS markedAt,
                ea.marked_by AS markedBy
            FROM exam_schedules es
            INNER JOIN exams e
                ON e.exam_id = es.exam_id
            INNER JOIN students s
                ON s.college_id = e.college_id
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
            LEFT JOIN exam_attendance ea
                ON ea.exam_schedule_id = es.exam_schedule_id
               AND ea.student_id = s.student_id
            WHERE es.exam_schedule_id = @ExamScheduleId
              AND e.college_id = @CollegeId
              AND es.deleted_at IS NULL
              AND e.deleted_at IS NULL
            ORDER BY s.student_id;
            """;

        var rows = await connection.QueryAsync(
            new CommandDefinition(
                sql,
                new
                {
                    ExamScheduleId = examScheduleId,
                    CollegeId = scopedCollegeId
                },
                cancellationToken: ct));

        var data = rows.ToList();

        return Ok(new
        {
            success = true,
            message = "Exam attendance retrieved successfully.",
            data,
            count = data.Count
        });
    }

    // PUT /api/v1/exam-attendance/schedule/{examScheduleId}
    [HttpPut("schedule/{examScheduleId:long}")]
    public async Task<IActionResult> SaveAttendance(
        long examScheduleId,
        [FromQuery] long? collegeId,
        [FromBody] SaveExamAttendanceRequest request,
        CancellationToken ct)
    {
        if (examScheduleId <= 0)
            return BadRequest(new
            {
                success = false,
                message = "Invalid exam schedule ID."
            });

        if (request?.Attendance == null ||
            request.Attendance.Count == 0)
            return BadRequest(new
            {
                success = false,
                message = "At least one attendance record is required."
            });

        if (request.Attendance.Any(x =>
            x.StudentId <= 0 ||
            string.IsNullOrWhiteSpace(x.AttendanceStatus) ||
            !AllowedStatuses.Contains(x.AttendanceStatus.Trim())))
            return BadRequest(new
            {
                success = false,
                message = "Invalid student ID or attendance status. Allowed values: PRESENT, ABSENT, LATE."
            });

        if (request.Attendance
            .GroupBy(x => x.StudentId)
            .Any(g => g.Count() > 1))
            return BadRequest(new
            {
                success = false,
                message = "Duplicate student IDs are not allowed."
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
                    ExamScheduleId = examScheduleId,
                    CollegeId = scopedCollegeId
                },
                cancellationToken: ct));

        if (scheduleExists == 0)
            return NotFound(new
            {
                success = false,
                message = "Exam schedule not found."
            });

        const string studentsSql = """
            SELECT COUNT(DISTINCT s.student_id)
            FROM exam_schedules es
            INNER JOIN exams e ON e.exam_id = es.exam_id
            INNER JOIN students s
                ON s.college_id = e.college_id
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
              AND s.student_id IN @StudentIds
              AND es.deleted_at IS NULL
              AND e.deleted_at IS NULL;
            """;

        var validStudentCount = await connection.ExecuteScalarAsync<int>(
            new CommandDefinition(
                studentsSql,
                new
                {
                    ExamScheduleId = examScheduleId,
                    CollegeId = scopedCollegeId,
                    StudentIds = request.Attendance
                        .Select(x => x.StudentId).ToArray()
                },
                cancellationToken: ct));

        if (validStudentCount != request.Attendance.Count)
            return BadRequest(new
            {
                success = false,
                message = "One or more students are not assigned to this exam schedule."
            });

        await using var transaction =
            await connection.BeginTransactionAsync(ct);

        try
        {
            const string upsertSql = """
                INSERT INTO exam_attendance
                (
                    exam_schedule_id,
                    student_id,
                    attendance_status,
                    remarks,
                    marked_at,
                    marked_by,
                    created_by
                )
                VALUES
                (
                    @ExamScheduleId,
                    @StudentId,
                    @AttendanceStatus,
                    @Remarks,
                    CURRENT_TIMESTAMP,
                    @Actor,
                    @Actor
                )
                ON DUPLICATE KEY UPDATE
                    attendance_status = VALUES(attendance_status),
                    remarks = VALUES(remarks),
                    marked_at = CURRENT_TIMESTAMP,
                    marked_by = @Actor,
                    updated_by = @Actor;
                """;

            foreach (var item in request.Attendance)
            {
                await connection.ExecuteAsync(
                    new CommandDefinition(
                        upsertSql,
                        new
                        {
                            ExamScheduleId = examScheduleId,
                            item.StudentId,
                            AttendanceStatus =
                                item.AttendanceStatus.Trim().ToUpperInvariant(),
                            item.Remarks,
                            Actor
                        },
                        transaction: transaction,
                        cancellationToken: ct));
            }

            await transaction.CommitAsync(ct);

            return Ok(new
            {
                success = true,
                message = "Exam attendance saved successfully.",
                savedCount = request.Attendance.Count
            });
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync(ct);

            _logger.LogError(
                ex,
                "Failed to save exam attendance for schedule {ScheduleId}",
                examScheduleId);

            throw;
        }
    }
}

public sealed class SaveExamAttendanceRequest
{
    public List<ExamAttendanceItem> Attendance { get; set; } = [];
}

public sealed class ExamAttendanceItem
{
    public long StudentId { get; set; }
    public string AttendanceStatus { get; set; } = string.Empty;
    public string? Remarks { get; set; }
}
