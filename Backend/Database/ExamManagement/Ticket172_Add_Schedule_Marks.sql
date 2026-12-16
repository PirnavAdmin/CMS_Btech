-- Persist the marks configuration shown in Examination Setup.
-- Run once on databases created before Ticket172 was applied.
ALTER TABLE exam_schedules
    ADD COLUMN maximum_marks DECIMAL(10,2) NOT NULL DEFAULT 100 AFTER end_time,
    ADD COLUMN passing_marks DECIMAL(10,2) NOT NULL DEFAULT 40 AFTER maximum_marks;

DROP PROCEDURE IF EXISTS sp_tf_self_exams;
DELIMITER $$
CREATE PROCEDURE sp_tf_self_exams(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
SELECT DISTINCT e.exam_id AS examId,e.exam_name AS examName,e.exam_code AS examCode,e.exam_type_id AS examTypeId,et.type_name AS examTypeName,e.academic_year_id AS academicYearId,e.semester_id AS semesterId,e.branch_id AS branchId,a.section_id AS sectionId,a.subject_id AS subjectId,a.subject_name AS subjectName,a.section_name AS sectionName,es.maximum_marks AS maximumMarks,es.passing_marks AS passingMarks,DATE_FORMAT(e.start_date,'%Y-%m-%d') AS startDate,DATE_FORMAT(e.end_date,'%Y-%m-%d') AS endDate
FROM vw_tf_self_allocations a JOIN exams e ON e.college_id=a.college_id AND e.academic_year_id=a.academic_year_id AND e.course_id=a.course_id AND e.branch_id=a.branch_id AND e.semester_id=a.semester_id AND e.status=1 AND e.deleted_at IS NULL
JOIN exam_types et ON et.exam_type_id=e.exam_type_id AND et.college_id=e.college_id AND et.status=1 AND et.deleted_at IS NULL
LEFT JOIN exam_schedules es ON es.exam_id=e.exam_id AND es.subject_id=a.subject_id AND (es.section_id IS NULL OR es.section_id=a.section_id) AND es.status=1 AND es.deleted_at IS NULL
WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) ORDER BY startDate,examId;
END$$
DELIMITER ;
