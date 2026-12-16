-- Student mentoring persistence for the Teaching Faculty Placement Coordination module.
-- Run this migration in every tenant database. It stores only faculty-owned
-- preparation state; academic and interview values remain derived from source tables.

CREATE TABLE IF NOT EXISTS placement_student_mentoring (
    mentoring_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    faculty_user_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    preparation_status VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    status TINYINT NOT NULL DEFAULT 1,
    PRIMARY KEY (mentoring_id),
    UNIQUE KEY uq_placement_student_mentoring (college_id, faculty_user_id, student_id),
    KEY ix_placement_mentoring_faculty (college_id, faculty_user_id, status),
    KEY ix_placement_mentoring_student (college_id, student_id, status),
    CONSTRAINT fk_placement_mentoring_college FOREIGN KEY (college_id) REFERENCES colleges(college_id),
    CONSTRAINT fk_placement_mentoring_faculty FOREIGN KEY (faculty_user_id) REFERENCES users(user_id),
    CONSTRAINT fk_placement_mentoring_student FOREIGN KEY (student_id) REFERENCES students(student_id),
    CONSTRAINT chk_placement_mentoring_status CHECK (preparation_status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED_PREPARATION')),
    CONSTRAINT chk_placement_mentoring_active CHECK (status IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Existing faculty assignment procedures can insert/update this row when a
-- student first appears in the authenticated faculty roster. No academic data
-- is copied into this table.

DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_placement_mentoring$$
CREATE PROCEDURE sp_tf_self_placement_mentoring(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    DECLARE v_year BIGINT;
    CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
    INSERT INTO placement_student_mentoring(college_id,faculty_user_id,student_id,created_by)
    SELECT p_college,p_user,st.student_id,p_user
    FROM vw_tf_self_allocations a
    JOIN student_section_assignments ss ON ss.section_id=a.section_id AND ss.academic_year_id=a.academic_year_id AND ss.status=1 AND ss.removed_at IS NULL
    JOIN students st ON st.student_id=ss.student_id AND st.college_id=p_college AND st.status=1 AND st.deleted_at IS NULL
    WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year
      AND (p_campus IS NULL OR a.campus_id=p_campus)
    ON DUPLICATE KEY UPDATE status=1;
    SELECT m.student_id AS studentId, st.full_name AS studentName, st.student_code AS rollNumber,
           b.branch_name AS branch, m.preparation_status AS preparationStatus,
           MAX(CASE WHEN er.maximum_marks > 0 THEN (er.marks_obtained * 100 / er.maximum_marks) END) AS overallPercentage,
           NULL AS overallCgpa,
           COUNT(DISTINCT CASE WHEN sb.backlog_status IN ('PENDING','REGISTERED','REAPPEARED') AND sb.status=1 AND sb.deleted_at IS NULL THEN sb.backlog_id END) AS totalBacklogs
    FROM placement_student_mentoring m JOIN students st ON st.student_id=m.student_id
    LEFT JOIN branches b ON b.branch_id=st.branch_id
    LEFT JOIN exam_results er ON er.student_id=st.student_id AND er.status=1 AND er.deleted_at IS NULL
    LEFT JOIN student_backlogs sb ON sb.student_id=st.student_id
    WHERE m.college_id=p_college AND m.faculty_user_id=p_user AND m.status=1
    GROUP BY m.student_id,st.full_name,st.student_code,b.branch_name,m.preparation_status
    ORDER BY st.full_name;
END$$
DROP PROCEDURE IF EXISTS sp_tf_self_placement_mentoring_status$$
CREATE PROCEDURE sp_tf_self_placement_mentoring_status(IN p_user BIGINT, IN p_college BIGINT, IN p_student BIGINT, IN p_status VARCHAR(32))
SQL SECURITY INVOKER
BEGIN
    IF p_status NOT IN ('NOT_STARTED','IN_PROGRESS','COMPLETED_PREPARATION') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid preparation status'; END IF;
    UPDATE placement_student_mentoring SET preparation_status=p_status,updated_by=p_user
    WHERE college_id=p_college AND faculty_user_id=p_user AND student_id=p_student AND status=1;
    IF ROW_COUNT()=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Student is not assigned to this faculty'; END IF;
    SELECT p_student AS studentId,p_status AS preparationStatus;
END$$
DROP PROCEDURE IF EXISTS sp_tf_self_placement_mentoring_export$$
CREATE PROCEDURE sp_tf_self_placement_mentoring_export(IN p_user BIGINT, IN p_college BIGINT)
SQL SECURITY INVOKER
BEGIN
    SELECT m.student_id AS studentId, st.full_name AS studentName, st.student_code AS rollNumber,
           b.branch_name AS branch, m.preparation_status AS preparationStatus,
           MAX(CASE WHEN er.maximum_marks > 0 THEN (er.marks_obtained * 100 / er.maximum_marks) END) AS overallPercentage,
           NULL AS overallCgpa,
           COUNT(DISTINCT CASE WHEN sb.backlog_status IN ('PENDING','REGISTERED','REAPPEARED') AND sb.status=1 AND sb.deleted_at IS NULL THEN sb.backlog_id END) AS totalBacklogs
    FROM placement_student_mentoring m
    JOIN students st ON st.student_id=m.student_id AND st.college_id=p_college AND st.status=1 AND st.deleted_at IS NULL
    LEFT JOIN branches b ON b.branch_id=st.branch_id
    LEFT JOIN exam_results er ON er.student_id=st.student_id AND er.status=1 AND er.deleted_at IS NULL
    LEFT JOIN student_backlogs sb ON sb.student_id=st.student_id
    WHERE m.college_id=p_college AND m.faculty_user_id=p_user AND m.status=1
      AND m.preparation_status='COMPLETED_PREPARATION'
    GROUP BY m.student_id,st.full_name,st.student_code,b.branch_name,m.preparation_status
    ORDER BY st.full_name;
END$$
DELIMITER ;
