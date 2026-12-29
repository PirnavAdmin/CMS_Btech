-- Refresh only the outdated mark-entry routine from Marks_Soft_Removal_20261101.sql.
DELIMITER $$
DROP PROCEDURE IF EXISTS `sp_marks_entry_add`$$
CREATE PROCEDURE `sp_marks_entry_add`(
    IN p_exam_id BIGINT,
    IN p_student_id BIGINT,
    IN p_subject_id BIGINT,
    IN p_section_id BIGINT,
    IN p_marks_obtained DECIMAL(7,2),
    IN p_max_marks DECIMAL(7,2),
    IN p_grade VARCHAR(10),
    IN p_remarks VARCHAR(500),
    IN p_actor_id BIGINT,
    IN p_college_id BIGINT,
    IN p_is_super_admin TINYINT
)
BEGIN
    DECLARE v_college_id BIGINT;
    DECLARE v_course_id BIGINT;
    DECLARE v_branch_id BIGINT;
    DECLARE v_semester_id BIGINT;
    DECLARE v_exam_name VARCHAR(150);
    DECLARE v_student_college BIGINT;
    DECLARE v_student_year BIGINT;
    DECLARE v_max DECIMAL(7,2);
    DECLARE v_existing BIGINT DEFAULT NULL;
    DECLARE v_status VARCHAR(20);
    DECLARE v_admin TINYINT;
    DECLARE v_new_mark_id BIGINT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;
    CALL sp_marks_assert_actor(p_actor_id,p_college_id,p_is_super_admin,'EDIT',v_admin);

    SELECT e.college_id, e.course_id, e.branch_id, e.semester_id, e.exam_name
      INTO v_college_id, v_course_id, v_branch_id, v_semester_id, v_exam_name
    FROM exams e
    WHERE e.exam_id = p_exam_id
      AND e.status = 1
      AND e.deleted_at IS NULL
    LIMIT 1;

    IF v_college_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Exam not found or inactive.';
    END IF;

    IF p_is_super_admin = 0 AND p_college_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='College information not found in token.';
    END IF;

    IF p_is_super_admin = 0 AND v_college_id <> p_college_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='You cannot enter marks for another college.';
    END IF;

    SELECT s.college_id, s.academic_year_id
      INTO v_student_college, v_student_year
    FROM students s
    WHERE s.student_id = p_student_id
      AND s.status = 1
      AND s.deleted_at IS NULL
    LIMIT 1;

    IF v_student_college IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Student not found or inactive.';
    END IF;

    IF v_student_college <> v_college_id THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Student does not belong to the exam college.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM subject_course_branches scb
        WHERE scb.subject_id = p_subject_id
          AND scb.course_id = v_course_id
          AND scb.branch_id = v_branch_id
          AND scb.status = 1
    ) OR NOT EXISTS (
        SELECT 1 FROM subject_semester_assignments ssa
        WHERE ssa.subject_id = p_subject_id
          AND ssa.semester_id = v_semester_id
          AND ssa.status = 1
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Subject is not assigned to this exam academic context.';
    END IF;

    IF p_section_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM student_section_assignments ss
        WHERE ss.student_id = p_student_id
          AND ss.section_id = p_section_id
          AND ss.academic_year_id = v_student_year
          AND ss.status = 1
          AND ss.removed_at IS NULL
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Student is not assigned to the selected section.';
    END IF;

    SELECT COALESCE(p_max_marks, NULLIF(s.external_marks,0), NULLIF(s.internal_marks,0), 100)
      INTO v_max
    FROM subjects s
    WHERE s.subject_id = p_subject_id
      AND s.status = 1
    LIMIT 1;

    IF v_max IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Subject not found or inactive.';
    END IF;

    IF p_marks_obtained < 0 OR p_marks_obtained > v_max THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Marks obtained must be between 0 and MaxMarks.';
    END IF;

    IF v_admin=0 THEN
        CALL sp_marks_assert_faculty_scope(p_actor_id,p_exam_id,p_subject_id,p_section_id);
    END IF;

    SELECT sm.mark_id, sm.workflow_status
      INTO v_existing, v_status
    FROM student_marks sm
    WHERE sm.status=1 AND sm.student_id = p_student_id
      AND sm.subject_id = p_subject_id
      AND sm.exam_id = p_exam_id
    LIMIT 1;

    IF v_existing IS NOT NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Mark entry already exists for this student, subject and exam.';
    END IF;

    INSERT INTO student_marks
    (
        college_id, student_id, subject_id, exam_id, section_id,
        exam_name, exam_date, max_marks, marks_obtained, grade, remarks,
        entered_by, entered_at, status, workflow_status, version_no
    )
    SELECT
        v_college_id, p_student_id, p_subject_id, p_exam_id, p_section_id,
        v_exam_name, NULL, v_max, p_marks_obtained,
        COALESCE(NULLIF(TRIM(p_grade),''), CASE
            WHEN p_marks_obtained / v_max * 100 >= 90 THEN 'A+'
            WHEN p_marks_obtained / v_max * 100 >= 80 THEN 'A'
            WHEN p_marks_obtained / v_max * 100 >= 70 THEN 'B+'
            WHEN p_marks_obtained / v_max * 100 >= 60 THEN 'B'
            WHEN p_marks_obtained / v_max * 100 >= 50 THEN 'C'
            WHEN p_marks_obtained / v_max * 100 >= 40 THEN 'D'
            ELSE 'F' END),
        p_remarks, p_actor_id, NOW(), 1, 'DRAFT', 1;

    SET v_new_mark_id := LAST_INSERT_ID();

    INSERT INTO marks_approvals
    (mark_id, approval_status, created_by)
    VALUES (v_new_mark_id, 'PENDING', p_actor_id)
    ON DUPLICATE KEY UPDATE
        approval_status = 'PENDING',
        updated_at = NOW(),
        updated_by = p_actor_id;

    COMMIT;

    SELECT
        sm.mark_id, sm.college_id, sm.exam_id, e.exam_code, e.exam_name,
        sm.student_id, st.student_code, st.full_name AS student_name,
        sm.subject_id, sub.subject_code, sub.subject_name,
        sm.section_id, sec.section_name,
        sm.max_marks, sm.marks_obtained,
        ROUND((sm.marks_obtained / NULLIF(sm.max_marks,0))*100,2) AS percentage,
        sm.grade, sm.remarks, sm.workflow_status, sm.version_no,
        sm.entered_by, sm.entered_at, sm.updated_by, sm.updated_at
    FROM student_marks sm
    JOIN exams e ON e.exam_id = sm.exam_id
    JOIN students st ON st.student_id = sm.student_id
    JOIN subjects sub ON sub.subject_id = sm.subject_id
    LEFT JOIN sections sec ON sec.section_id = sm.section_id
    WHERE sm.status=1 AND sm.mark_id = v_new_mark_id;
END$$
DELIMITER ;
