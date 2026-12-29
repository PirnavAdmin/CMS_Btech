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
    public Task<IActionResult> Get(CancellationToken cancellationToken, [FromQuery] int? semesterNumber = null,
        [FromQuery] bool includeOverview = false)
        => ReadCurrentAcademicScope(async (connection, transaction, studentId, collegeId, semester) =>
        {
            var configuredSemesters = (await connection.QueryAsync<SemesterOption>(new CommandDefinition("""
                SELECT semester_id AS SemesterId, semester_number AS SemesterNumber, semester_name AS SemesterName
                FROM semesters
                WHERE academic_year_id=@AcademicYearId AND course_id=@CourseId AND branch_id=@BranchId
                  AND status=1 AND is_archived=0 AND semester_number>0
                ORDER BY semester_number
                """, new { semester.AcademicYearId, semester.CourseId, semester.BranchId },
                transaction, cancellationToken: cancellationToken))).ToDictionary(option => option.SemesterNumber);

            var plannedSemesters = Math.Max(semester.CourseTotalSemesters ?? 0, configuredSemesters.Keys.DefaultIfEmpty().Max());
            if (semesterNumber.HasValue && (semesterNumber.Value <= 0 || semesterNumber.Value > plannedSemesters))
                return BadRequest(new { success = false, code = "INVALID_SEMESTER_NUMBER",
                    message = "Choose a semester from your program." });

            if (semesterNumber.HasValue && semesterNumber > semester.SemesterNumber)
                return Ok(new { success = true, data = Array.Empty<SubjectRow>(), count = 0,
                    semesterStatus = "upcoming", currentSemesterName = semester.SemesterName });

            if (semesterNumber.HasValue && semesterNumber != semester.SemesterNumber)
            {
                if (!configuredSemesters.TryGetValue(semesterNumber.Value, out var selected))
                    return Ok(new { success = true, data = Array.Empty<SubjectRow>(), count = 0, semesterStatus = "unconfigured" });

                var curriculum = (await connection.QueryAsync<SubjectRow>(new CommandDefinition("""
                    SELECT sub.subject_id AS SubjectId, sub.subject_code AS SubjectCode,
                           sub.subject_name AS SubjectName, sub.subject_type AS SubjectType,
                           sub.elective_type AS ElectiveType, sub.credits AS Credits
                    FROM subject_semesters mapping
                    JOIN subjects sub ON sub.subject_id=mapping.subject_id AND sub.college_id=@CollegeId
                        AND sub.status=1 AND sub.deleted_at IS NULL
                    WHERE mapping.semester_id=@SemesterId AND mapping.course_id=@CourseId
                      AND mapping.branch_id=@BranchId AND mapping.status=1
                    ORDER BY sub.subject_code, sub.subject_id
                    """, new { CollegeId = collegeId, selected.SemesterId, semester.CourseId, semester.BranchId },
                    transaction, cancellationToken: cancellationToken))).AsList();

                return Ok(new { success = true, data = curriculum, count = curriculum.Count, semesterStatus = "curriculum" });
            }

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

            var semesterOptions = Enumerable.Range(1, plannedSemesters)
                .Select(number => new
                {
                    semesterNumber = number,
                    semesterName = configuredSemesters.TryGetValue(number, out var option) ? option.SemesterName : $"Semester {number}"
                });
            return Ok(new { success = true, data = subjects, count = subjects.Count, academicScope = semester, semesterOptions });
        }, cancellationToken, includeOverview && !semesterNumber.HasValue);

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
                      AND (UPPER(TRIM(COALESCE(sub.elective_type,''))) <> 'ELECTIVE' OR EXISTS(
                          SELECT 1 FROM vw_elective_live_seats seat WHERE seat.college_id=@CollegeId
                            AND seat.student_id=@StudentId AND seat.subject_id=es.subject_id
                            AND seat.academic_year_id=@AcademicYearId AND seat.semester_id=@SemesterId))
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
        CancellationToken cancellationToken, bool includeOverview = false)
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
            string? admissionYear = null;
            if (includeOverview)
            {
                admissionYear = await connection.QuerySingleOrDefaultAsync<string>(new CommandDefinition("""
                    SELECT COALESCE(NULLIF(TRIM(ay.academic_year_name), ''),
                                    CAST(YEAR(sa.AdmissionDate) AS CHAR))
                    FROM students st
                    JOIN studentadmissions sa ON sa.AdmissionId = st.admission_id AND sa.IsDeleted = 0
                        AND (sa.AcademicCollegeId = @CollegeId OR sa.AcademicCollegeId IS NULL)
                    LEFT JOIN academicyears ay ON ay.academic_year_id = sa.AcademicYearId
                        AND (ay.college_id = @CollegeId OR ay.college_id IS NULL)
                    WHERE st.student_id = @StudentId AND st.college_id = @CollegeId
                    """, new { StudentId = studentId, CollegeId = collegeId }, transaction, cancellationToken: cancellationToken));
            }

            var semester = await connection.QuerySingleOrDefaultAsync<AcademicScope>(new CommandDefinition("""
                SELECT s.section_id AS SectionId, s.section_name AS SectionName,
                       y.academic_year_id AS AcademicYearId,
                       y.academic_year_name AS AcademicYearName, sem.semester_id AS SemesterId,
                       sem.semester_number AS SemesterNumber, sem.semester_name AS SemesterName,
                       sem.start_date AS SemesterStartDate, sem.end_date AS SemesterEndDate,
                       c.course_id AS CourseId, b.branch_id AS BranchId,
                       c.duration_years AS CourseDurationYears, c.total_semesters AS CourseTotalSemesters
                FROM student_section_assignments a
                JOIN students st ON st.student_id = a.student_id AND st.college_id = @CollegeId
                    AND st.academic_year_id = a.academic_year_id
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
            {
                var overview = await connection.QuerySingleAsync<AcademicScope>(new CommandDefinition("""
                    SELECT st.academic_year_id AS AcademicYearId, ay.academic_year_name AS AcademicYearName,
                           c.duration_years AS CourseDurationYears, c.total_semesters AS CourseTotalSemesters,
                           CASE WHEN p.to_semester > p.from_semester AND p.is_final = 0
                                  AND COALESCE(p.promotion_type, '') NOT IN ('GRADUATION', 'ELIGIBILITY_REVIEW')
                                THEN p.to_semester END AS SemesterNumber
                    FROM students st
                    LEFT JOIN academicyears ay ON ay.academic_year_id = st.academic_year_id
                        AND (ay.college_id = @CollegeId OR ay.college_id IS NULL) AND ay.deleted_at IS NULL
                    LEFT JOIN branches b ON b.branch_id = st.branch_id AND b.deleted_at IS NULL
                    LEFT JOIN courses c ON c.course_id = COALESCE(st.course_id, b.course_id)
                        AND c.college_id = @CollegeId AND c.deleted_at IS NULL
                    LEFT JOIN student_promotions p ON p.promotion_id = (
                        SELECT recent.promotion_id FROM student_promotions recent
                        WHERE recent.student_id = st.student_id
                          AND (recent.college_id = @CollegeId OR recent.college_id IS NULL)
                          AND recent.to_academic_year_id = st.academic_year_id
                          AND (COALESCE(recent.to_branch_id, recent.from_branch_id) IS NULL
                               OR COALESCE(recent.to_branch_id, recent.from_branch_id) = st.branch_id)
                          AND (COALESCE(recent.to_course_id, recent.from_course_id) IS NULL
                               OR COALESCE(st.course_id, b.course_id) IS NULL
                               OR COALESCE(recent.to_course_id, recent.from_course_id) = COALESCE(st.course_id, b.course_id))
                          AND recent.promotion_status = 'APPROVED' AND recent.is_active = 1 AND recent.deleted_at IS NULL
                          AND (recent.effective_date IS NULL OR recent.effective_date <= UTC_TIMESTAMP())
                        ORDER BY recent.promotion_id DESC
                        LIMIT 1
                    )
                    WHERE st.student_id = @StudentId AND st.college_id = @CollegeId
                    """, new { StudentId = studentId, CollegeId = collegeId }, transaction, cancellationToken: cancellationToken));

                var promoted = overview.SemesterNumber is > 0;
                var code = promoted ? "PROMOTED_SECTION_ASSIGNMENT_REQUIRED" : "ACADEMIC_ASSIGNMENT_REQUIRED";
                var semesterName = promoted ? $"Semester {overview.SemesterNumber}" : null;
                var message = promoted
                    ? $"Congratulations! You have been promoted to {semesterName}."
                    : "No active section with a valid semester is assigned to your student record. Contact your college administrator.";

                if (!includeOverview)
                    return Conflict(new { success = false, code, message });

                var sectionName = semester?.SectionName;
                await transaction.CommitAsync(cancellationToken);
                return Ok(new
                {
                    success = true,
                    code = string.IsNullOrWhiteSpace(sectionName) ? code : "ACADEMIC_SETUP_INCOMPLETE",
                    message,
                    data = Array.Empty<SubjectRow>(),
                    academicOverview = new
                    {
                        academicYearName = semester?.AcademicYearName ?? overview.AcademicYearName,
                        courseDurationYears = semester?.CourseDurationYears ?? overview.CourseDurationYears,
                        courseTotalSemesters = semester?.CourseTotalSemesters ?? overview.CourseTotalSemesters,
                        semesterName = semesterName ?? semester?.SemesterName,
                        sectionName,
                        admissionYear
                    }
                });
            }

            semester.AdmissionYear = admissionYear;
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
        public string? SectionName { get; set; }
        public long AcademicYearId { get; set; }
        public string? AcademicYearName { get; set; }
        public string? AdmissionYear { get; set; }
        public long? SemesterId { get; set; }
        public int? SemesterNumber { get; set; }
        public string? SemesterName { get; set; }
        public DateTime? SemesterStartDate { get; set; }
        public DateTime? SemesterEndDate { get; set; }
        public long? CourseId { get; set; }
        public long? BranchId { get; set; }
        public int? CourseDurationYears { get; set; }
        public int? CourseTotalSemesters { get; set; }
    }

    private sealed class SemesterOption
    {
        public long SemesterId { get; set; }
        public int SemesterNumber { get; set; }
        public string SemesterName { get; set; } = "";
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
