namespace BTech.Repositories.Implementations;

internal static class HodSql
{
    // All workflow reads and writes join a college department as d.
    internal const string Department = """
        d.college_id=@CollegeId AND d.status=1 AND d.deleted_at IS NULL
        AND d.hod_user_id=@UserId
        """;

    internal const string Year = """
        EXISTS (SELECT 1 FROM users u WHERE u.user_id=@UserId AND u.college_id=@CollegeId
          AND u.status=1 AND u.deleted_at IS NULL AND (u.academic_year_restricted=0 OR EXISTS (
            SELECT 1 FROM user_academic_year_access ya WHERE ya.user_id=u.user_id
              AND ya.college_id=u.college_id AND ya.academic_year_id=@AcademicYearId)))
        AND (@AcademicYearId IS NULL OR EXISTS (SELECT 1 FROM academicyears y
          WHERE y.college_id=@CollegeId AND y.academic_year_id=@AcademicYearId AND y.deleted_at IS NULL))
        """;

    internal const string ReportFields = """
        SELECT r.report_id AS id,r.title,r.category,r.priority,r.details,r.status,r.created_at AS date,
            r.academic_year_id AS academicYearId,r.reply,r.replied_at AS repliedAt,r.replied_by AS repliedBy
        FROM hod_admin_reports r
        WHERE r.college_id=@CollegeId AND r.department_id=@DepartmentId AND r.deleted_at IS NULL
          AND (@AcademicYearId IS NULL OR r.academic_year_id=@AcademicYearId)
          AND (@Search IS NULL OR LOCATE(@Search,CONCAT_WS(' ',r.title,r.category,r.details))>0)
        ORDER BY r.created_at DESC,r.report_id DESC
        """;

    internal const string Requests = """
        SELECT r.request_id AS id,r.faculty_id AS facultyId,f.faculty_name AS facultyName,
            r.topic,r.category,r.details,r.status,r.remarks,r.created_at AS date,
            r.academic_year_id AS academicYearId,r.response_text AS response,r.responded_at AS respondedAt,
            r.reviewed_at AS reviewedAt
        FROM hod_faculty_requests r
        JOIN faculty f ON f.faculty_id=r.faculty_id AND f.college_id=r.college_id AND f.department_id=r.department_id
        WHERE r.college_id=@CollegeId AND r.department_id=@DepartmentId
          AND (@AcademicYearId IS NULL OR r.academic_year_id=@AcademicYearId)
          AND (@Inbox=0 OR (f.user_id=@UserId AND f.status=1 AND f.deleted_at IS NULL))
          AND (@Academic=0 OR (r.category<>'General' AND r.status='SUBMITTED'))
          AND (@Search IS NULL OR LOCATE(@Search,CONCAT_WS(' ',r.topic,r.category,f.faculty_name))>0)
        ORDER BY r.created_at DESC,r.request_id DESC
        """;

    internal const string Snapshot = """
        SELECT category,COUNT(*) AS total,SUM(status='PENDING') AS pending,
            SUM(status='SUBMITTED') AS awaitingReview,SUM(status='RETURNED') AS returned,
            SUM(status IN ('REVIEWED','APPROVED')) AS approved
        FROM hod_faculty_requests WHERE college_id=@CollegeId AND department_id=@DepartmentId
          AND academic_year_id=@AcademicYearId AND category<>'General'
        GROUP BY category ORDER BY category
        """;

    internal const string Students = """
        SELECT s.student_id AS studentId,s.student_code AS studentCode,s.full_name AS studentName,
            s.email,s.mobile,s.gender,s.date_of_birth AS dateOfBirth,
            s.branch_id AS branchId,b.branch_name AS branchName,
            s.academic_year_id AS academicYearId,ay.academic_year_name AS academicYearName,
            COALESCE(sec.semester_id, sem.semester_id) AS semesterId,
            COALESCE(sem.semester_name, CASE WHEN sec.semester > 0 THEN CONCAT('Semester ', sec.semester) END) AS semesterName,
            (SELECT ROUND(100.0 * SUM(CASE WHEN d.attendance_status IN ('PRESENT','LATE') THEN 1 ELSE 0 END)
              / NULLIF(COUNT(d.attendance_detail_id), 0), 2)
             FROM student_attendance_details d
             JOIN student_attendance a ON a.attendance_session_id=d.attendance_session_id
             WHERE d.student_id=s.student_id AND a.college_id=s.college_id
               AND a.session_status<>'CANCELLED'
               AND (@AcademicYearId IS NULL OR a.academic_year_id=@AcademicYearId)) AS attendancePercentage,
            (SELECT COUNT(*) FROM student_backlogs sb WHERE sb.student_id=s.student_id
              AND sb.deleted_at IS NULL AND sb.status=1
              AND sb.backlog_status IN ('PENDING','REGISTERED','REAPPEARED')) AS backlogCount,
            (SELECT COUNT(*) FROM hod_student_followups h WHERE h.student_id=s.student_id
              AND h.college_id=@CollegeId AND h.department_id=@DepartmentId
              AND h.closed_at IS NULL AND EXISTS (SELECT 1 FROM users hu WHERE hu.user_id=@UserId
                AND (hu.academic_year_restricted=0 OR EXISTS (SELECT 1 FROM user_academic_year_access ha
                  WHERE ha.user_id=hu.user_id AND ha.college_id=@CollegeId AND ha.academic_year_id=h.academic_year_id)))) AS openFollowUps,
            (SELECT COALESCE(SUM(COALESCE(sub.credits,0)),0) FROM subjects sub
              WHERE sub.college_id=s.college_id AND sub.branch_id=s.branch_id AND sub.deleted_at IS NULL
                AND EXISTS (SELECT 1 FROM exam_results er JOIN exam_schedules es
                  ON es.exam_schedule_id=er.exam_schedule_id AND es.subject_id=sub.subject_id AND es.deleted_at IS NULL
                  WHERE er.student_id=s.student_id AND er.result_status='PASS' AND er.published_at IS NOT NULL
                    AND er.status=1 AND er.deleted_at IS NULL)) AS credits
        FROM students s JOIN branches b ON b.branch_id=s.branch_id AND b.course_id=s.course_id
        LEFT JOIN academicyears ay ON ay.academic_year_id=s.academic_year_id AND ay.college_id=s.college_id
        LEFT JOIN studentadmissions sa ON sa.AdmissionId=s.admission_id
        LEFT JOIN student_section_assignments ssa ON ssa.student_section_assignment_id=(
            SELECT MAX(ssa2.student_section_assignment_id)
            FROM student_section_assignments ssa2
            WHERE ssa2.student_id=s.student_id
              AND (ssa2.academic_year_id=COALESCE(s.academic_year_id, sa.AcademicYearId)
                   OR COALESCE(s.academic_year_id, sa.AcademicYearId) IS NULL)
              AND ssa2.status=1 AND ssa2.removed_at IS NULL)
        LEFT JOIN sections sec ON sec.section_id=COALESCE(ssa.section_id, sa.SectionId) AND sec.deleted_at IS NULL
        LEFT JOIN semesters sem ON sem.semester_id=sec.semester_id
        WHERE s.college_id=@CollegeId AND b.department_id=@DepartmentId AND b.deleted_at IS NULL
          AND s.status=1 AND s.deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM users hu WHERE hu.user_id=@UserId AND hu.college_id=@CollegeId
            AND hu.status=1 AND hu.deleted_at IS NULL AND (hu.academic_year_restricted=0 OR EXISTS (
              SELECT 1 FROM user_academic_year_access ha WHERE ha.user_id=hu.user_id
                AND ha.college_id=@CollegeId AND ha.academic_year_id=s.academic_year_id)))
          AND (@StudentId IS NULL OR s.student_id=@StudentId)
          AND (@Search IS NULL OR LOCATE(@Search,CONCAT_WS(' ',s.student_code,s.full_name))>0)
        ORDER BY s.student_code,s.student_id
        """;

    internal const string FollowUps = """
        SELECT h.followup_id AS id,h.student_id AS studentId,s.student_code AS studentCode,s.full_name AS studentName,
            h.academic_year_id AS academicYearId,ay.academic_year_name AS academicYearName,
            b.branch_name AS branchName,h.note,h.due_date AS dueDate,h.created_at AS createdAt,
            h.closed_at AS closedAt,h.resolution,h.created_by AS createdBy,h.closed_by AS closedBy
        FROM hod_student_followups h JOIN students s ON s.student_id=h.student_id AND s.college_id=h.college_id
        JOIN branches b ON b.branch_id=s.branch_id AND b.department_id=h.department_id AND b.deleted_at IS NULL
        LEFT JOIN academicyears ay ON ay.academic_year_id=h.academic_year_id AND ay.college_id=h.college_id
        WHERE h.college_id=@CollegeId AND h.department_id=@DepartmentId AND (@StudentId IS NULL OR h.student_id=@StudentId)
          AND EXISTS (SELECT 1 FROM users hu WHERE hu.user_id=@UserId AND hu.college_id=@CollegeId
            AND (hu.academic_year_restricted=0 OR EXISTS (SELECT 1 FROM user_academic_year_access ha
              WHERE ha.user_id=hu.user_id AND ha.college_id=@CollegeId AND ha.academic_year_id=h.academic_year_id)))
        ORDER BY h.due_date,h.followup_id
        """;

    internal const string Attendance = """
        SELECT a.section_id AS sectionId,s.section_name AS sectionName,a.subject_id AS subjectId,
            sub.subject_name AS subjectName, COUNT(DISTINCT a.attendance_session_id) AS sessions,
            COUNT(x.attendance_detail_id) AS marked,SUM(IF(x.attendance_status='PRESENT',1,0)) AS present,
            SUM(IF(x.attendance_status='ABSENT',1,0)) AS absent,
            ROUND(100*SUM(IF(x.attendance_status='PRESENT',1,0))/NULLIF(COUNT(x.attendance_detail_id),0),2) AS presentPercent
        FROM student_attendance a
        JOIN sections s ON s.section_id=a.section_id AND s.college_id=a.college_id
            AND s.academic_year_id=a.academic_year_id AND s.department_id=@DepartmentId AND s.deleted_at IS NULL
        JOIN subjects sub ON sub.subject_id=a.subject_id AND sub.college_id=a.college_id
        LEFT JOIN student_attendance_details x ON x.attendance_session_id=a.attendance_session_id
        WHERE a.college_id=@CollegeId AND a.academic_year_id=@AcademicYearId AND a.session_status='COMPLETED'
          AND (@StartDate IS NULL OR a.attendance_date>=@StartDate) AND (@EndDate IS NULL OR a.attendance_date<=@EndDate)
          AND (@StudentId IS NULL OR x.student_id=@StudentId)
        GROUP BY a.section_id,s.section_name,a.subject_id,sub.subject_name ORDER BY a.section_id,a.subject_id
        """;

    internal const string Exams = """
        SELECT e.exam_id AS examId,e.exam_name AS examName,x.exam_schedule_id AS scheduleId,
            x.subject_id AS subjectId,x.section_id AS sectionId,x.exam_date AS examDate,
            x.start_time AS startTime,x.end_time AS endTime,x.status,
            h.exam_hall_allocation_id AS hallAllocationId,COALESCE(h.classroom_id,x.classroom_id) AS classroomId,
            h.allocated_students AS allocatedStudents,h.invigilator_faculty_id AS invigilatorId
        FROM exams e JOIN branches b ON b.branch_id=e.branch_id AND b.department_id=@DepartmentId AND b.deleted_at IS NULL
        JOIN exam_schedules x ON x.exam_id=e.exam_id AND x.deleted_at IS NULL
        LEFT JOIN exam_hall_allocations h ON h.exam_schedule_id=x.exam_schedule_id AND h.deleted_at IS NULL
        WHERE e.college_id=@CollegeId AND e.academic_year_id=@AcademicYearId AND e.deleted_at IS NULL
          AND (@StartDate IS NULL OR x.exam_date>=@StartDate) AND (@EndDate IS NULL OR x.exam_date<=@EndDate)
          AND (@Search IS NULL OR LOCATE(@Search,e.exam_name)>0)
        ORDER BY x.exam_date,x.start_time,x.exam_schedule_id,h.exam_hall_allocation_id
        """;
}
