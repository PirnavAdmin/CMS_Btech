using System.Data;
using BTech.Services;
using BTech.Settings;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

/// <summary>Read-only attendance data for the authenticated student's own record.</summary>
[ApiController]
[Route("api/v1/student-attendance/me")]
[Authorize]
public sealed class StudentAttendanceSelfController : ControllerBase
{
    private readonly CollegeGlobalSettingsStore _settings;
    private readonly ILogger<StudentAttendanceSelfController> _logger;

    public StudentAttendanceSelfController(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections, ILogger<StudentAttendanceSelfController> logger)
    {
        _settings = new CollegeGlobalSettingsStore(tenantConnections);
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Get(
        CancellationToken cancellationToken,
        [FromQuery] bool currentSemester = false,
        [FromQuery] bool includeAcademicScope = false)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return Forbid();

        long userId;
        long collegeId;
        try
        {
            userId = CollegeDataScope.Actor(HttpContext);
            collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, message = ex.Message, code = ex.Code });
        }

        try
        {
            await using var connection = new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
            await connection.OpenAsync(cancellationToken);
            var resolveAcademicScope = currentSemester || includeAcademicScope;
            await using var transaction = resolveAcademicScope
                ? await connection.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken)
                : null;
            var studentIds = (await connection.QueryAsync<long>(new CommandDefinition("""
                SELECT student_id
                FROM students
                WHERE user_id = @UserId
                  AND college_id = @CollegeId
                  AND status = 1
                  AND deleted_at IS NULL;
                """, new { UserId = userId, CollegeId = collegeId }, transaction, cancellationToken: cancellationToken))).AsList();

            if (studentIds.Count != 1)
                return NotFound(new { success = false, message = "The authenticated account is not linked to one active student record." });

            var studentId = studentIds[0];
            var academicScope = resolveAcademicScope
                ? await connection.QuerySingleOrDefaultAsync<AttendanceTerm>(new CommandDefinition("""
                    SELECT a.academic_year_id AS AcademicYearId, sem.semester_id AS SemesterId,
                           sem.semester_name AS SemesterName
                    FROM student_section_assignments a
                    JOIN students st ON st.student_id = a.student_id AND st.college_id = @CollegeId
                      AND (st.academic_year_id IS NULL OR st.academic_year_id = a.academic_year_id)
                    JOIN sections sec ON sec.section_id = a.section_id AND sec.academic_year_id = a.academic_year_id
                      AND sec.college_id = @CollegeId AND sec.status = 1 AND sec.deleted_at IS NULL AND sec.is_archived = 0
                    JOIN semesters sem ON sem.semester_id = sec.semester_id AND sem.academic_year_id = a.academic_year_id
                      AND sem.status = 1 AND sem.is_archived = 0
                      AND (sec.branch_id IS NULL OR sem.branch_id = sec.branch_id)
                      AND (st.branch_id IS NULL OR sem.branch_id = st.branch_id)
                    WHERE a.student_id = @StudentId AND a.status = 1 AND a.removed_at IS NULL
                    ORDER BY a.assigned_at DESC, a.student_section_assignment_id DESC
                    LIMIT 1
                    """, new { StudentId = studentId, CollegeId = collegeId }, transaction, cancellationToken: cancellationToken))
                : null;

            var policy = await _settings.GetAttendancePolicyAsync(collegeId, cancellationToken);

            const string sql = """
                SELECT a.attendance_session_id AS attendanceSessionId,
                       a.academic_year_id AS academicYearId,
                       ay.academic_year_name AS academicYearName,
                       a.semester_id AS semesterId,
                       sem.semester_number AS semesterNumber,
                       sem.semester_name AS semesterName,
                       a.section_id AS sectionId,
                       sec.section_code AS sectionCode,
                       sec.section_name AS sectionName,
                       a.subject_id AS subjectId,
                       sub.subject_code AS subjectCode,
                       sub.subject_name AS subjectName,
                       a.faculty_id AS facultyId,
                       f.faculty_name AS facultyName,
                       a.attendance_date AS attendanceDate,
                       ts.start_time AS startTime,
                       ts.end_time AS endTime,
                       d.attendance_status AS attendanceStatus,
                       a.remarks AS remarks,
                       @RequiredPercentage AS requiredPercentage,
                       co.course_name AS courseName,
                       br.branch_name AS branchName
                FROM student_attendance_details d
                INNER JOIN student_attendance a ON a.attendance_session_id = d.attendance_session_id
                INNER JOIN academicyears ay ON ay.academic_year_id = a.academic_year_id
                INNER JOIN semesters sem ON sem.semester_id = a.semester_id
                INNER JOIN sections sec ON sec.section_id = a.section_id
                INNER JOIN subjects sub ON sub.subject_id = a.subject_id
                INNER JOIN faculty f ON f.faculty_id = a.faculty_id
                LEFT JOIN courses co ON co.course_id = sec.course_id
                LEFT JOIN branches br ON br.branch_id = sec.branch_id
                LEFT JOIN timetable_slots ts ON ts.timetable_slot_id = a.timetable_slot_id
                WHERE d.student_id = @StudentId
                  AND (UPPER(TRIM(COALESCE(sub.elective_type,''))) <> 'ELECTIVE' OR EXISTS(
                      SELECT 1 FROM vw_elective_live_seats seat WHERE seat.college_id=a.college_id
                        AND seat.student_id=@StudentId AND seat.subject_id=a.subject_id
                        AND seat.academic_year_id=a.academic_year_id AND seat.semester_id=a.semester_id))
                  AND a.college_id = @CollegeId
                  AND a.session_status <> 'CANCELLED'
                  AND (@CurrentSemester = 0 OR (a.academic_year_id = @CurrentYearId AND a.semester_id = @CurrentSemesterId))
                ORDER BY a.academic_year_id DESC, a.semester_id DESC,
                         a.attendance_date DESC, ts.slot_number, a.attendance_session_id DESC;
                """;
            var rows = (await connection.QueryAsync(new CommandDefinition(sql,
                new
                {
                    StudentId = studentId,
                    CollegeId = collegeId,
                    CurrentSemester = currentSemester,
                    CurrentYearId = academicScope?.AcademicYearId,
                    CurrentSemesterId = academicScope?.SemesterId,
                    RequiredPercentage = policy.MinAttendancePercent
                }, transaction, cancellationToken: cancellationToken))).ToList();

            if (transaction is not null)
                await transaction.CommitAsync(cancellationToken);

            return Ok(new { success = true, message = "Your attendance records were retrieved successfully.", data = rows,
                count = rows.Count, academicScope, sectionPending = resolveAcademicScope && academicScope is null });
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Could not load personal attendance for UserId={UserId}.", userId);
            return StatusCode(StatusCodes.Status500InternalServerError,
                new { success = false, message = "Unable to retrieve your attendance records." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error loading personal attendance for UserId={UserId}.", userId);
            return StatusCode(StatusCodes.Status500InternalServerError,
                new { success = false, message = "Unable to retrieve your attendance records." });
        }
    }

    private sealed class AttendanceTerm
    {
        public long AcademicYearId { get; set; }
        public long SemesterId { get; set; }
        public string? SemesterName { get; set; }
    }
}
