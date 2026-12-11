-- Include students in sections where the signed-in faculty member is the active
-- class teacher, even when subject-level allocations are managed separately.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_students$$
CREATE PROCEDURE sp_tf_self_students(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_section BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    DECLARE v_year BIGINT;
    CALL sp_tf_self_scope(p_user, p_college, p_campus, p_year, v_faculty, v_year);

    IF p_section IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM vw_tf_self_allocations a
        WHERE a.faculty_id = v_faculty AND a.college_id = p_college
          AND a.academic_year_id = v_year
          AND (p_campus IS NULL OR a.campus_id = p_campus)
          AND a.section_id = p_section
        UNION ALL
        SELECT 1
        FROM sections s
        JOIN faculty f ON f.faculty_id = v_faculty
                      AND f.employee_profile_id = s.class_teacher_employee_profile_id
        WHERE s.section_id = p_section AND s.college_id = p_college
          AND s.academic_year_id = v_year AND s.status = 1
          AND s.is_archived = 0 AND s.deleted_at IS NULL
          AND (p_campus IS NULL OR s.campus_id = p_campus)
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'TF_NOT_FOUND';
    END IF;

    SELECT roster.studentId, roster.rollNumber, roster.fullName, roster.email,
           roster.phone, roster.collegeId, roster.campusId, roster.sectionId,
           roster.sectionName, roster.courseId, roster.courseName, roster.branchId,
           roster.branchName, roster.semesterId, roster.semester, roster.semesterName,
           roster.academicYearId, roster.status
    FROM (
        SELECT st.student_id AS studentId, st.student_code AS rollNumber,
               st.full_name AS fullName, st.email, st.mobile AS phone,
               st.college_id AS collegeId, a.campus_id AS campusId,
               a.section_id AS sectionId, a.section_name AS sectionName,
               a.course_id AS courseId, a.course_name AS courseName,
               a.branch_id AS branchId, a.branch_name AS branchName,
               a.semester_id AS semesterId, a.semester_number AS semester,
               a.semester_name AS semesterName, a.academic_year_id AS academicYearId,
               'Active' AS status
        FROM vw_tf_self_allocations a
        JOIN student_section_assignments ss ON ss.section_id = a.section_id
             AND ss.academic_year_id = a.academic_year_id
             AND ss.status = 1 AND ss.removed_at IS NULL
        JOIN students st ON st.student_id = ss.student_id
             AND st.college_id = p_college AND st.academic_year_id = a.academic_year_id
             AND st.status = 1 AND st.deleted_at IS NULL
        WHERE a.faculty_id = v_faculty AND a.college_id = p_college
          AND a.academic_year_id = v_year
          AND (p_campus IS NULL OR a.campus_id = p_campus)
          AND (p_section IS NULL OR a.section_id = p_section)

        UNION

        SELECT st.student_id AS studentId, st.student_code AS rollNumber,
               st.full_name AS fullName, st.email, st.mobile AS phone,
               st.college_id AS collegeId, s.campus_id AS campusId,
               s.section_id AS sectionId, s.section_name AS sectionName,
               s.course_id AS courseId, c.course_name AS courseName,
               s.branch_id AS branchId, b.branch_name AS branchName,
               s.semester_id AS semesterId, se.semester_number AS semester,
               se.semester_name AS semesterName, s.academic_year_id AS academicYearId,
               'Active' AS status
        FROM sections s
        JOIN faculty f ON f.faculty_id = v_faculty
                      AND f.employee_profile_id = s.class_teacher_employee_profile_id
        JOIN student_section_assignments ss ON ss.section_id = s.section_id
             AND ss.academic_year_id = s.academic_year_id
             AND ss.status = 1 AND ss.removed_at IS NULL
        JOIN students st ON st.student_id = ss.student_id
             AND st.college_id = p_college AND st.academic_year_id = s.academic_year_id
             AND st.status = 1 AND st.deleted_at IS NULL
        JOIN courses c ON c.course_id = s.course_id AND c.college_id = s.college_id
             AND c.status = 1 AND c.deleted_at IS NULL
        JOIN branches b ON b.branch_id = s.branch_id AND b.course_id = c.course_id
             AND b.status = 1 AND b.deleted_at IS NULL
        JOIN semesters se ON se.semester_id = s.semester_id AND se.course_id = s.course_id
             AND se.branch_id = s.branch_id AND se.academic_year_id = s.academic_year_id
             AND se.is_archived = 0
        WHERE s.college_id = p_college AND s.academic_year_id = v_year
          AND s.status = 1 AND s.is_archived = 0 AND s.deleted_at IS NULL
          AND (p_campus IS NULL OR s.campus_id = p_campus)
          AND (p_section IS NULL OR s.section_id = p_section)
    ) roster
    ORDER BY roster.rollNumber;
END$$
DELIMITER ;
