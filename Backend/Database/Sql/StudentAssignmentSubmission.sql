-- Run in the affected college tenant database to install or update submission.
-- Requires the existing TeachingFacultySelf assignment tables, view, and owner procedure.
-- Replaces only the procedure and preserves existing submission data.
SELECT DATABASE() AS target_database;

DELIMITER $$
DROP PROCEDURE IF EXISTS `sp_tf_student_assignment_submit`$$
CREATE PROCEDURE `sp_tf_student_assignment_submit`(
    IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_name VARCHAR(255), IN p_bytes MEDIUMBLOB)
    SQL SECURITY INVOKER
BEGIN
    DECLARE v_student BIGINT;
    DECLARE v_year BIGINT;
    DECLARE v_allocation BIGINT DEFAULT NULL;
    DECLARE v_section BIGINT DEFAULT NULL;
    DECLARE v_details JSON;
    DECLARE v_submission JSON;
    DECLARE v_roster_student BIGINT DEFAULT NULL;
    DECLARE v_file BIGINT;
    DECLARE v_now DATETIME;
    DECLARE v_timestamp VARCHAR(30);
    DECLARE v_today CHAR(10);
    DECLARE v_start VARCHAR(255);
    DECLARE v_deadline VARCHAR(255);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

    START TRANSACTION;
    CALL sp_tf_student_assignment_owner(p_user, p_college, v_student, v_year);


    SELECT a.allocation_id, a.details INTO v_allocation, v_details
    FROM tf_course_assignments a
    WHERE a.id=p_id AND a.college_id=p_college AND a.status='Published'
    FOR UPDATE;
    IF v_allocation IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;

    SELECT allocation.section_id INTO v_section
    FROM vw_tf_self_allocations allocation
    JOIN tf_course_assignments a ON a.id=p_id AND a.faculty_id=allocation.faculty_id
    WHERE allocation.allocation_id=v_allocation AND allocation.college_id=p_college
      AND allocation.academic_year_id=v_year
    LIMIT 1;

    SELECT r.student_id, r.submission INTO v_roster_student, v_submission
    FROM tf_course_assignment_students r
    JOIN student_section_assignments section_roster ON section_roster.student_id=r.student_id
        AND section_roster.section_id=v_section AND section_roster.academic_year_id=v_year
        AND section_roster.status=1 AND section_roster.removed_at IS NULL
    WHERE r.assignment_id=p_id AND r.student_id=v_student
    LIMIT 1 FOR UPDATE;
    IF v_roster_student IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;

    SET v_start = JSON_UNQUOTE(JSON_EXTRACT(v_details,'$.startDate'));
    SET v_deadline = JSON_UNQUOTE(JSON_EXTRACT(v_details,'$.submissionDeadline'));
    SET v_now = UTC_TIMESTAMP() + INTERVAL 330 MINUTE;
    SET v_today = DATE_FORMAT(v_now, '%Y-%m-%d');

    -- Assignment dates are serialized as yyyy-MM-dd. Compare strings explicitly.
    IF v_start IS NULL OR v_deadline IS NULL
        OR CHAR_LENGTH(v_start) <> 10 OR CHAR_LENGTH(v_deadline) <> 10
        OR v_start NOT REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR v_deadline NOT REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR STRCMP(v_today, v_start) < 0 OR STRCMP(v_today, v_deadline) > 0
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_SUBMISSION_WINDOW'; END IF;
    IF COALESCE(JSON_TYPE(JSON_EXTRACT(v_submission,'$.marks')), 'NULL') <> 'NULL'
        OR COALESCE(JSON_TYPE(JSON_EXTRACT(v_submission,'$.evaluatedAt')), 'NULL') <> 'NULL'
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_SUBMISSION_GRADED'; END IF;
    IF JSON_UNQUOTE(JSON_EXTRACT(v_submission,'$.status')) IN ('Submitted','Late')
        AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(v_details,'$.allowResubmission')), 'false') <> 'true'
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_RESUBMISSION_DISABLED'; END IF;

    SET v_timestamp = DATE_FORMAT(v_now, '%Y-%m-%dT%H:%i:%s+05:30');
    INSERT INTO tf_course_assignment_files (assignment_id, student_id, file_name, content)
    VALUES (p_id, v_student, p_name, p_bytes);
    SET v_file = LAST_INSERT_ID();

    UPDATE tf_course_assignment_students
    SET submission = JSON_SET(COALESCE(v_submission, JSON_OBJECT()),
        '$.status', 'Submitted', '$.submittedAt', v_timestamp)
    WHERE assignment_id=p_id AND student_id=v_student;

    COMMIT;
    SELECT v_file AS FileId, v_timestamp AS SubmittedAt;
END$$
DELIMITER ;
