using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/student-portal/examinations")]
public sealed class StudentExaminationsController(IConfiguration configuration) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            throw new ContractException(403, "STUDENT_REQUIRED", "An active student role is required.");

        var userId = CollegeDataScope.Actor(HttpContext);
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var connection = new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
        await connection.OpenAsync(cancellationToken);
        var studentIds = (await connection.QueryAsync<long>(new CommandDefinition("""
            SELECT student_id
            FROM students
            WHERE user_id=@userId AND college_id=@collegeId AND status=1 AND deleted_at IS NULL
            LIMIT 2
            """, new { userId, collegeId }, cancellationToken: cancellationToken))).AsList();

        if (studentIds.Count != 1)
            throw new ContractException(404, "STUDENT_RECORD_UNAVAILABLE", "Your account is not linked to one active student record.");

        var hasHallAllocations = await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema=DATABASE() AND table_name='exam_hall_allocations'
            )
            """, cancellationToken: cancellationToken));

        // Older tenant schemas can still use the classroom set on the schedule.
        const string allocatedHallScope = """
            FROM exam_hall_allocations ha
            JOIN classrooms hall ON hall.classroom_id=ha.classroom_id
              AND hall.college_id=@collegeId AND hall.status=1 AND hall.deleted_at IS NULL
            WHERE ha.exam_schedule_id=es.exam_schedule_id AND ha.status=1 AND ha.deleted_at IS NULL
            """;
        var allocatedHallNames = hasHallAllocations ? $"""
            (SELECT GROUP_CONCAT(
                DISTINCT COALESCE(NULLIF(TRIM(hall.classroom_name), ''), NULLIF(TRIM(hall.classroom_code), ''))
                ORDER BY hall.classroom_name, hall.classroom_code SEPARATOR ', ')
             {allocatedHallScope})
            """ : "NULL";
        var allocatedHallCodes = hasHallAllocations ? $"""
            (SELECT GROUP_CONCAT(DISTINCT NULLIF(TRIM(hall.classroom_code), '')
                ORDER BY hall.classroom_name, hall.classroom_code SEPARATOR ', ')
             {allocatedHallScope})
            """ : "NULL";

        var rows = await connection.QueryAsync(new CommandDefinition($"""
            WITH current_section AS (
                SELECT s.section_id, s.academic_year_id, s.course_id, s.branch_id, s.semester_id,
                       s.section_code, s.section_name
                FROM student_section_assignments a
                JOIN sections s ON s.section_id=a.section_id AND s.academic_year_id=a.academic_year_id
                WHERE a.student_id=@studentId AND a.status=1 AND a.removed_at IS NULL
                  AND s.college_id=@collegeId AND s.status=1 AND s.is_archived=0 AND s.deleted_at IS NULL
                ORDER BY a.assigned_at DESC, a.student_section_assignment_id DESC
                LIMIT 1
            )
            SELECT es.exam_schedule_id AS examScheduleId, e.exam_id AS examId, e.exam_name AS examName,
                   e.description AS examDescription, et.type_name AS examTypeName, et.type_code AS examTypeCode,
                   e.semester_id AS semesterId, sem.semester_name AS semesterName,
                   ay.academic_year_name AS academicYearName, sec.section_code AS sectionCode,
                   sec.section_name AS sectionName, sub.subject_name AS subjectName, sub.subject_code AS subjectCode,
                   COALESCE(NULLIF(TRIM(cr.classroom_name), ''), NULLIF(TRIM(cr.classroom_code), ''),
                            {allocatedHallNames}) AS classroomName,
                   COALESCE(NULLIF(TRIM(cr.classroom_code), ''), {allocatedHallCodes}) AS classroomCode,
                   es.exam_date AS examDate, es.start_time AS startTime, es.end_time AS endTime,
                   TIME_FORMAT(es.reporting_time, '%H:%i:%s') AS reportingTime,
                   es.instructions, es.status AS statusValue
            FROM current_section sec
            JOIN exams e ON e.college_id=@collegeId AND e.academic_year_id=sec.academic_year_id
              AND e.course_id=sec.course_id AND e.branch_id=sec.branch_id AND e.semester_id=sec.semester_id
              AND e.status=1 AND e.deleted_at IS NULL
            JOIN exam_schedules es ON es.exam_id=e.exam_id AND es.status=1 AND es.deleted_at IS NULL
              AND (es.section_id IS NULL OR es.section_id=sec.section_id)
            JOIN exam_types et ON et.exam_type_id=e.exam_type_id AND et.college_id=e.college_id
            JOIN semesters sem ON sem.semester_id=e.semester_id
            JOIN academicyears ay ON ay.academic_year_id=e.academic_year_id
            JOIN subjects sub ON sub.subject_id=es.subject_id AND (sub.college_id IS NULL OR sub.college_id=@collegeId)
            LEFT JOIN classrooms cr ON cr.classroom_id=es.classroom_id AND cr.college_id=@collegeId
            WHERE UPPER(TRIM(COALESCE(sub.elective_type,''))) <> 'ELECTIVE'
               OR EXISTS (SELECT 1 FROM vw_elective_live_seats seat
                          WHERE seat.college_id=@collegeId AND seat.student_id=@studentId
                            AND seat.subject_id=es.subject_id AND seat.semester_id=e.semester_id
                            AND seat.academic_year_id=e.academic_year_id)
            ORDER BY es.exam_date, es.start_time, es.exam_schedule_id
            """, new { studentId = studentIds[0], collegeId }, cancellationToken: cancellationToken));

        Response.Headers.CacheControl = "no-store";
        return Ok(new { success = true, data = rows.AsList() });
    }
}
