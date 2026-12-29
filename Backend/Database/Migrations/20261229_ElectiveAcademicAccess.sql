-- Tenant MySQL 8. A student may hold only one live seat for a subject in a term.
-- Resolve pre-existing duplicates before deployment. Never discard a cancellation.
SET @seat_index = IF(EXISTS(SELECT 1 FROM information_schema.statistics
    WHERE table_schema=DATABASE() AND table_name='elective_allocations' AND index_name='uq_elective_active_subject'),
    'SELECT 1',
    'CREATE UNIQUE INDEX uq_elective_active_subject ON elective_allocations(student_id,academic_year_id,semester_id,subject_id,((CASE WHEN allocation_status IN (''ALLOCATED'',''CONFIRMED'') THEN 1 ELSE NULL END)))');
PREPARE seat_index_stmt FROM @seat_index;
EXECUTE seat_index_stmt;
DEALLOCATE PREPARE seat_index_stmt;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_elective_live_seats AS
SELECT e.student_id,e.academic_year_id,e.semester_id,e.subject_id,g.college_id,e.elective_group_id
FROM elective_allocations e
JOIN elective_groups g ON g.elective_group_id=e.elective_group_id
JOIN students st ON st.student_id=e.student_id AND st.college_id=g.college_id
WHERE e.allocation_status IN ('ALLOCATED','CONFIRMED');

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_elective_attendance_roster AS
SELECT a.attendance_session_id,sa.student_section_assignment_id,sa.student_id,
    sa.section_id,sa.academic_year_id,sa.status,sa.removed_at
FROM student_attendance a
JOIN subjects sub ON sub.subject_id=a.subject_id AND sub.college_id=a.college_id
JOIN student_section_assignments sa ON sa.section_id=a.section_id AND sa.academic_year_id=a.academic_year_id
WHERE sa.status=1 AND sa.removed_at IS NULL AND (
    UPPER(TRIM(COALESCE(sub.elective_type,'')))<>'ELECTIVE' OR EXISTS(
        SELECT 1 FROM vw_elective_live_seats e WHERE e.college_id=a.college_id AND e.student_id=sa.student_id
          AND e.academic_year_id=a.academic_year_id AND e.semester_id=a.semester_id AND e.subject_id=a.subject_id));

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_elective_assignment_exclusions AS
SELECT a.id AS assignment_id,a.college_id,r.student_id
FROM tf_course_assignments a
JOIN tf_course_assignment_students r ON r.assignment_id=a.id
JOIN vw_tf_self_allocations m ON m.allocation_id=a.allocation_id AND m.college_id=a.college_id AND m.faculty_id=a.faculty_id
JOIN subjects sub ON sub.subject_id=m.subject_id AND sub.college_id=a.college_id
WHERE UPPER(TRIM(sub.elective_type))='ELECTIVE' AND NOT EXISTS(
    SELECT 1 FROM vw_elective_live_seats e WHERE e.college_id=a.college_id AND e.student_id=r.student_id
      AND e.academic_year_id=m.academic_year_id AND e.semester_id=m.semester_id AND e.subject_id=m.subject_id);

DELIMITER $$
DROP TRIGGER IF EXISTS trg_elective_assignment_seat$$
CREATE TRIGGER trg_elective_assignment_seat BEFORE INSERT ON tf_course_assignment_students
FOR EACH ROW
BEGIN
    IF EXISTS(SELECT 1 FROM tf_course_assignments a
        JOIN vw_tf_self_allocations m ON m.allocation_id=a.allocation_id AND m.college_id=a.college_id AND m.faculty_id=a.faculty_id
        JOIN subjects sub ON sub.subject_id=m.subject_id AND sub.college_id=a.college_id
        WHERE a.id=NEW.assignment_id AND UPPER(TRIM(sub.elective_type))='ELECTIVE'
          AND NOT EXISTS(SELECT 1 FROM vw_elective_live_seats e WHERE e.college_id=a.college_id
            AND e.student_id=NEW.student_id AND e.academic_year_id=m.academic_year_id
            AND e.semester_id=m.semester_id AND e.subject_id=m.subject_id))
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID';
    END IF;
END$$

DROP TRIGGER IF EXISTS trg_elective_mark_seat$$
CREATE TRIGGER trg_elective_mark_seat BEFORE INSERT ON student_marks
FOR EACH ROW
BEGIN
    IF EXISTS(SELECT 1 FROM subjects sub WHERE sub.subject_id=NEW.subject_id AND UPPER(TRIM(sub.elective_type))='ELECTIVE')
       AND NOT EXISTS(SELECT 1 FROM exams x JOIN vw_elective_live_seats e
            ON e.college_id=x.college_id AND e.semester_id=x.semester_id AND e.academic_year_id=x.academic_year_id
            WHERE x.exam_id=NEW.exam_id AND x.college_id=NEW.college_id AND e.student_id=NEW.student_id AND e.subject_id=NEW.subject_id)
    THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Student has no published elective seat for this exam.';
    END IF;
END$$
DELIMITER ;
