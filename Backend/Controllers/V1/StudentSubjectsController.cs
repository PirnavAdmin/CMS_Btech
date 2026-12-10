using System.Data;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/student-portal/subjects")]
public sealed class StudentSubjectsController(
    IConfiguration configuration,
    ILogger<StudentSubjectsController> logger) : ControllerBase
{
    [HttpGet]
    public Task<IActionResult> Get(CancellationToken cancellationToken)
        => ReadCurrentAcademicScope(async (connection, transaction, studentId, collegeId, semester) =>
        {
            var subjects = (await connection.QueryAsync<SubjectRow>(new CommandDefinition("""
                SELECT sub.subject_id AS SubjectId, sub.subject_code AS SubjectCode,
                       sub.subject_name AS SubjectName, sub.subject_type AS SubjectType,
                       sub.elective_type AS ElectiveType, sub.credits AS Credits,
                       (SELECT GROUP_CONCAT(DISTINCT f.faculty_name ORDER BY f.faculty_name SEPARATOR ', ')
                        FROM faculty_subject_allocations fa
                        JOIN faculty f ON f.faculty_id=fa.faculty_id AND f.college_id=@CollegeId
                            AND f.status=1 AND f.deleted_at IS NULL
                        WHERE fa.subject_id=sub.subject_id AND fa.section_id=@SectionId
                          AND fa.academic_year_id=@AcademicYearId AND fa.semester_id=@SemesterId
                          AND fa.branch_id=@BranchId AND (fa.course_id IS NULL OR fa.course_id=@CourseId)
                          AND fa.status=1 AND fa.deleted_at IS NULL) AS FacultyName
                FROM subjects sub
                WHERE sub.college_id = @CollegeId AND sub.status = 1 AND sub.deleted_at IS NULL
                  AND EXISTS (
                      SELECT 1
                      FROM subject_semesters m
                      WHERE m.subject_id = sub.subject_id AND m.semester_id = @SemesterId
                        AND m.course_id = @CourseId AND m.branch_id = @BranchId AND m.status = 1
                  )
                  AND (
                      UPPER(TRIM(COALESCE(sub.elective_type, ''))) <> 'ELECTIVE'
                      OR EXISTS (
                          SELECT 1
                          FROM elective_allocations e
                          WHERE e.student_id = @StudentId AND e.subject_id = sub.subject_id
                            AND e.semester_id = @SemesterId AND e.academic_year_id = @AcademicYearId
                            AND e.allocation_status IN ('ALLOCATED', 'CONFIRMED')
                      )
                  )
                ORDER BY sub.subject_code, sub.subject_id
                """, new
            {
                CollegeId = collegeId,
                StudentId = studentId,
                semester.SectionId,
                semester.SemesterId,
                semester.CourseId,
                semester.BranchId,
                semester.AcademicYearId
            }, transaction, cancellationToken: cancellationToken))).AsList();

            return Ok(new { success = true, data = subjects, count = subjects.Count, academicScope = semester });
        }, cancellationToken);

    [HttpGet("/api/v1/results/student/me/internal-marks")]
    public Task<IActionResult> GetInternalMarks(CancellationToken cancellationToken)
        => ReadCurrentAcademicScope(async (connection, transaction, studentId, collegeId, semester) =>
        {
            var marks = (await connection.QueryAsync<InternalMark>(new CommandDefinition("""
                WITH published_internal AS (
                    SELECT es.subject_id AS SubjectId, er.marks_obtained AS MarksObtained,
                           er.maximum_marks AS MaximumMarks, er.is_absent AS IsAbsent,
                           ROW_NUMBER() OVER (PARTITION BY es.subject_id ORDER BY es.exam_date DESC,
                               es.exam_schedule_id DESC, er.attempt_number DESC, er.result_id DESC) AS result_order
                    FROM exam_results er
                    JOIN exam_schedules es ON es.exam_schedule_id=er.exam_schedule_id AND es.deleted_at IS NULL
                    JOIN exams e ON e.exam_id=es.exam_id AND e.college_id=@CollegeId AND e.deleted_at IS NULL
                    JOIN exam_types et ON et.exam_type_id=e.exam_type_id AND et.college_id=e.college_id
                    JOIN subjects sub ON sub.subject_id=es.subject_id AND sub.college_id=e.college_id
                    WHERE er.student_id=@StudentId AND er.published_at IS NOT NULL
                      AND er.status=1 AND er.deleted_at IS NULL AND UPPER(TRIM(et.type_code))='INTERNAL_ASSESSMENT'
                      AND e.academic_year_id=@AcademicYearId AND e.semester_id=@SemesterId
                      AND e.course_id=@CourseId AND e.branch_id=@BranchId
                      AND (es.section_id IS NULL OR es.section_id=@SectionId)
                )
                SELECT SubjectId, MarksObtained, MaximumMarks, IsAbsent
                FROM published_internal WHERE result_order=1 ORDER BY SubjectId
                """, new
            {
                CollegeId = collegeId,
                StudentId = studentId,
                semester.SectionId,
                semester.SemesterId,
                semester.CourseId,
                semester.BranchId,
                semester.AcademicYearId
            }, transaction, cancellationToken: cancellationToken))).AsList();

            return Ok(new { success = true, data = marks });
        }, cancellationToken);

    private async Task<IActionResult> ReadCurrentAcademicScope(
        Func<MySqlConnection, MySqlTransaction, long, long, AcademicScope, Task<IActionResult>> read,
        CancellationToken cancellationToken)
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
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }

        try
        {
            await using var connection = new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
            await connection.OpenAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);

            var studentIds = (await connection.QueryAsync<long>(new CommandDefinition("""
                SELECT student_id
                FROM students
                WHERE user_id = @UserId AND college_id = @CollegeId
                  AND status = 1 AND deleted_at IS NULL
                LIMIT 2
                """, new { UserId = userId, CollegeId = collegeId }, transaction, cancellationToken: cancellationToken))).AsList();

            if (studentIds.Count != 1)
                return NotFound(new
                {
                    success = false,
                    code = "STUDENT_RECORD_UNAVAILABLE",
                    message = "Your account must be linked to one active student record. Contact your college administrator."
                });

            var studentId = studentIds[0];
            var semester = await connection.QuerySingleOrDefaultAsync<AcademicScope>(new CommandDefinition("""
                SELECT s.section_id AS SectionId, y.academic_year_id AS AcademicYearId,
                       y.academic_year_name AS AcademicYearName, sem.semester_id AS SemesterId,
                       sem.semester_number AS SemesterNumber, sem.semester_name AS SemesterName,
                       sem.start_date AS SemesterStartDate, sem.end_date AS SemesterEndDate,
                       c.course_id AS CourseId, b.branch_id AS BranchId
                FROM student_section_assignments a
                JOIN sections s ON s.section_id = a.section_id AND s.academic_year_id = a.academic_year_id
                    AND s.college_id = @CollegeId AND s.status = 1 AND s.is_archived = 0 AND s.deleted_at IS NULL
                JOIN academicyears y ON y.academic_year_id = a.academic_year_id
                    AND (y.college_id = @CollegeId OR y.college_id IS NULL)
                    AND y.is_archived = 0 AND y.deleted_at IS NULL
                LEFT JOIN semesters sem ON sem.semester_id = s.semester_id AND sem.academic_year_id = s.academic_year_id
                    AND (s.branch_id IS NULL OR sem.branch_id = s.branch_id)
                    AND sem.status = 1 AND sem.is_archived = 0
                LEFT JOIN branches b ON b.branch_id = sem.branch_id AND b.status = 1 AND b.deleted_at IS NULL
                LEFT JOIN courses c ON c.course_id = b.course_id AND c.college_id = @CollegeId
                    AND (s.course_id IS NULL OR c.course_id = s.course_id)
                    AND c.status = 1 AND c.deleted_at IS NULL
                WHERE a.student_id = @StudentId AND a.status = 1 AND a.removed_at IS NULL
                ORDER BY a.assigned_at DESC, a.student_section_assignment_id DESC
                LIMIT 1
                """, new { StudentId = studentId, CollegeId = collegeId }, transaction, cancellationToken: cancellationToken));

            if (semester?.SemesterId is null || semester.CourseId is null || semester.BranchId is null)
                return Conflict(new
                {
                    success = false,
                    code = "ACADEMIC_ASSIGNMENT_REQUIRED",
                    message = "No active section with a valid semester is assigned to your student record. Contact your college administrator."
                });

            var response = await read(connection, transaction, studentId, collegeId, semester);
            await transaction.CommitAsync(cancellationToken);
            return response;
        }
        catch (MySqlException ex) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(ex, "Could not load academics for UserId={UserId} in CollegeId={CollegeId}.", userId, collegeId);
            return StatusCode(StatusCodes.Status500InternalServerError,
                new { success = false, message = "Unable to retrieve your academic records." });
        }
    }

    private sealed class AcademicScope
    {
        public long SectionId { get; set; }
        public long AcademicYearId { get; set; }
        public string? AcademicYearName { get; set; }
        public long? SemesterId { get; set; }
        public int? SemesterNumber { get; set; }
        public string? SemesterName { get; set; }
        public DateTime? SemesterStartDate { get; set; }
        public DateTime? SemesterEndDate { get; set; }
        public long? CourseId { get; set; }
        public long? BranchId { get; set; }
    }

    private sealed class SubjectRow
    {
        public long SubjectId { get; set; }
        public string? SubjectCode { get; set; }
        public string? SubjectName { get; set; }
        public string? SubjectType { get; set; }
        public string? ElectiveType { get; set; }
        public decimal? Credits { get; set; }
        public string? FacultyName { get; set; }
    }

    private sealed class InternalMark
    {
        public long SubjectId { get; set; }
        public decimal? MarksObtained { get; set; }
        public decimal? MaximumMarks { get; set; }
        public bool IsAbsent { get; set; }
    }
}
