-- Apply to an existing CMS database after the Marks Workflow procedures are installed.
-- Replaces only the workflow and pending approval procedures.

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_marks_workflow_apply$$
CREATE PROCEDURE sp_marks_workflow_apply(
    IN p_action VARCHAR(20), IN p_exam_id BIGINT, IN p_mark_ids_json JSON,
    IN p_section_id BIGINT, IN p_subject_id BIGINT, IN p_remarks VARCHAR(500),
    IN p_actor_id BIGINT, IN p_college_id BIGINT, IN p_is_super_admin TINYINT,
    IN p_expected_version INT
)
BEGIN
    DECLARE v_admin TINYINT DEFAULT 0;
    DECLARE v_can_review_own TINYINT DEFAULT 0;
    DECLARE v_done TINYINT DEFAULT 0;
    DECLARE v_found TINYINT DEFAULT 0;
    DECLARE v_mark_id BIGINT;
    DECLARE v_exam_college BIGINT DEFAULT NULL;
    DECLARE v_mark_college BIGINT;
    DECLARE v_mark_exam BIGINT;
    DECLARE v_subject BIGINT;
    DECLARE v_section BIGINT;
    DECLARE v_entered_by BIGINT;
    DECLARE v_status VARCHAR(20);
    DECLARE v_active TINYINT;
    DECLARE v_version INT;
    DECLARE v_max DECIMAL(7,2);
    DECLARE v_marks DECIMAL(7,2);
    DECLARE v_approval_id BIGINT;
    DECLARE v_approval_status VARCHAR(20);
    DECLARE v_submitted_by BIGINT;
    DECLARE v_count INT DEFAULT 0;
    DECLARE v_message VARCHAR(128);
    DECLARE c_marks CURSOR FOR
        SELECT j.mark_id FROM JSON_TABLE(p_mark_ids_json,'$[*]'
            COLUMNS(mark_id BIGINT PATH '$' ERROR ON EMPTY ERROR ON ERROR)) j ORDER BY j.mark_id;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done=1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF p_action IS NULL OR p_action NOT IN ('SUBMITTED','APPROVED','REJECTED') THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='Invalid workflow action.';
    END IF;
    IF p_exam_id IS NULL OR p_exam_id<=0 OR (p_section_id IS NOT NULL AND p_section_id<=0)
        OR (p_subject_id IS NOT NULL AND p_subject_id<=0) THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='ExamId and supplied scope IDs must be positive.';
    END IF;
    IF p_mark_ids_json IS NULL OR JSON_TYPE(p_mark_ids_json)<>'ARRAY'
        OR JSON_LENGTH(p_mark_ids_json)=0 OR JSON_LENGTH(p_mark_ids_json)>1000 THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='Provide an array of 1 to 1000 positive MarkIds.';
    END IF;
    IF EXISTS (
        SELECT 1 FROM JSON_TABLE(p_mark_ids_json,'$[*]' COLUMNS(n FOR ORDINALITY)) j
        WHERE JSON_TYPE(JSON_EXTRACT(p_mark_ids_json,CONCAT('$[',j.n-1,']')))<>'INTEGER'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='MarkIds must be JSON integers.';
    END IF;
    SELECT COUNT(DISTINCT j.mark_id) INTO v_count FROM JSON_TABLE(p_mark_ids_json,'$[*]'
        COLUMNS(mark_id BIGINT PATH '$' ERROR ON EMPTY ERROR ON ERROR)) j WHERE j.mark_id>0;
    IF v_count<>JSON_LENGTH(p_mark_ids_json) THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='MarkIds must be positive and unique.';
    END IF;
    IF p_expected_version IS NOT NULL AND (p_expected_version<=0 OR v_count<>1) THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='ExpectedVersion must be positive and apply to one mark.';
    END IF;
    SET p_remarks=NULLIF(TRIM(p_remarks),'');
    IF p_action='REJECTED' AND p_remarks IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='Rejection remarks are required.';
    END IF;

    START TRANSACTION;
    CALL sp_marks_assert_actor(p_actor_id,p_college_id,p_is_super_admin,p_action,v_admin);
    SET v_can_review_own = p_action<>'SUBMITTED' AND v_admin=1 AND EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id
        WHERE ur.user_id=p_actor_id AND ur.status=1 AND ur.removed_at IS NULL
          AND r.status=1 AND r.deleted_at IS NULL
          AND (r.role_code='COLLEGE_ADMIN' OR (p_is_super_admin=1 AND r.role_code='SUPER_ADMIN'))
    );
    SELECT college_id INTO v_exam_college FROM exams
    WHERE exam_id=p_exam_id AND status=1 AND deleted_at IS NULL;
    IF v_exam_college IS NULL OR (p_is_super_admin=0 AND v_exam_college<>p_college_id) THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30003, MESSAGE_TEXT='Active exam not found in the authorized college.';
    END IF;
    IF v_admin=0 AND p_action<>'SUBMITTED' THEN
        CALL sp_marks_assert_hod_scope(p_actor_id,p_exam_id);
    END IF;
    SET v_done=0;
    OPEN c_marks;
    mark_loop: LOOP
        FETCH c_marks INTO v_mark_id;
        IF v_done=1 THEN LEAVE mark_loop; END IF;
        SET v_found=1;
        BEGIN
            DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_found=0;
            SELECT college_id,exam_id,subject_id,section_id,entered_by,workflow_status,status,version_no,max_marks,marks_obtained
              INTO v_mark_college,v_mark_exam,v_subject,v_section,v_entered_by,v_status,v_active,v_version,v_max,v_marks
            FROM student_marks WHERE mark_id=v_mark_id FOR UPDATE;
        END;
        IF v_found=0 OR v_mark_college IS NULL OR v_mark_college<>v_exam_college
            OR v_mark_exam IS NULL OR v_mark_exam<>p_exam_id OR v_active<>1 THEN
            SET v_message=CONCAT('MarkId ',v_mark_id,' not found in the active exam and authorized college.');
            SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30003, MESSAGE_TEXT=v_message;
        END IF;
        IF (p_section_id IS NOT NULL AND NOT (v_section<=>p_section_id))
            OR (p_subject_id IS NOT NULL AND v_subject<>p_subject_id) THEN
            SET v_message=CONCAT('MarkId ',v_mark_id,' does not match the selected subject or section.');
            SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT=v_message;
        END IF;
        IF p_expected_version IS NOT NULL AND v_version<>p_expected_version THEN
            SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30004, MESSAGE_TEXT='Marks changed since review. Refresh before making a decision.';
        END IF;
        IF p_action='SUBMITTED' THEN
            IF v_status NOT IN ('DRAFT','REJECTED') THEN
                SET v_message=CONCAT('MarkId ',v_mark_id,': only DRAFT or REJECTED marks can be submitted.');
                SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30004, MESSAGE_TEXT=v_message;
            END IF;
            IF v_max<=0 OR v_marks<0 OR v_marks>v_max THEN
                SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30001, MESSAGE_TEXT='Marks must be between zero and a positive maximum.';
            END IF;
            IF v_admin=0 THEN
                IF v_entered_by IS NULL OR v_entered_by<>p_actor_id THEN
                    SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30002, MESSAGE_TEXT='Faculty can submit only their own mark entries.';
                END IF;
                CALL sp_marks_assert_faculty_scope(p_actor_id,p_exam_id,v_subject,v_section);
            END IF;
        ELSEIF v_status<>'SUBMITTED' THEN
            SET v_message=CONCAT('MarkId ',v_mark_id,': only SUBMITTED marks can be approved or rejected.');
            SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30004, MESSAGE_TEXT=v_message;
        END IF;

        SET v_approval_id=NULL;
        SET v_submitted_by=NULL;
        BEGIN
            DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_approval_id=NULL;
            SELECT approval_id,approval_status,submitted_by INTO v_approval_id,v_approval_status,v_submitted_by
            FROM marks_approvals WHERE mark_id=v_mark_id FOR UPDATE;
        END;
        IF p_action='SUBMITTED' AND v_approval_id IS NOT NULL AND (
            (v_status='DRAFT' AND v_approval_status NOT IN ('PENDING','DRAFT')) OR
            (v_status='REJECTED' AND v_approval_status<>'REJECTED')
        ) THEN
            SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30004, MESSAGE_TEXT='Mark and approval states are inconsistent. Verify existing data before submitting.';
        END IF;
        IF p_action<>'SUBMITTED' THEN
            IF v_approval_id IS NULL OR v_approval_status<>'SUBMITTED' OR v_submitted_by IS NULL THEN
                SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30004, MESSAGE_TEXT='No valid pending submission exists for this mark.';
            END IF;
            IF v_can_review_own=0 AND (v_submitted_by=p_actor_id OR v_entered_by=p_actor_id) THEN
                SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30002, MESSAGE_TEXT='The submitter or mark creator cannot review their own marks.';
            END IF;
        END IF;

        UPDATE student_marks SET workflow_status=p_action,updated_by=p_actor_id,
            updated_at=UTC_TIMESTAMP(),version_no=version_no+1 WHERE mark_id=v_mark_id;
        IF p_action='SUBMITTED' THEN
            INSERT INTO marks_approvals(mark_id,approval_status,submitted_by,submitted_at,remarks,created_by)
            VALUES(v_mark_id,'SUBMITTED',p_actor_id,UTC_TIMESTAMP(),p_remarks,p_actor_id)
            ON DUPLICATE KEY UPDATE approval_status='SUBMITTED',submitted_by=p_actor_id,
                submitted_at=UTC_TIMESTAMP(),approved_by=NULL,approved_at=NULL,remarks=p_remarks,
                updated_by=p_actor_id,updated_at=UTC_TIMESTAMP();
        ELSE
            UPDATE marks_approvals SET approval_status=p_action,
                approved_by=IF(p_action='APPROVED',p_actor_id,NULL),
                approved_at=IF(p_action='APPROVED',UTC_TIMESTAMP(),NULL),
                remarks=p_remarks,updated_by=p_actor_id,updated_at=UTC_TIMESTAMP()
            WHERE approval_id=v_approval_id;
        END IF;
        INSERT INTO marks_approval_history(mark_id,from_status,to_status,action_by,action_at,remarks)
        VALUES(v_mark_id,v_status,p_action,p_actor_id,UTC_TIMESTAMP(),p_remarks);
    END LOOP;
    CLOSE c_marks;
    COMMIT;

    -- Counts describe THIS batch; RejectedCount retains the count of marks returned for correction.
    SELECT v_count AS RequestedCount,v_count AS ProcessedCount,
        IF(p_action='REJECTED',v_count,0) AS RejectedCount;
    SELECT j.mark_id AS MarkId FROM JSON_TABLE(p_mark_ids_json,'$[*]' COLUMNS(mark_id BIGINT PATH '$')) j ORDER BY j.mark_id;
    SELECT 0 AS RowNumber,'' AS StudentCode,'' AS SubjectCode,'' AS ErrorCode,'' AS Message WHERE 1=0;
END$$

DROP PROCEDURE IF EXISTS sp_marks_approval_pending_for_actor$$
CREATE PROCEDURE sp_marks_approval_pending_for_actor(
    IN p_exam_id BIGINT,IN p_section_id BIGINT,IN p_subject_id BIGINT,
    IN p_actor_id BIGINT,IN p_college_id BIGINT,IN p_is_super_admin TINYINT
)
BEGIN
    DECLARE v_admin TINYINT;
    DECLARE v_can_review_own TINYINT DEFAULT 0;
    CALL sp_marks_assert_actor(p_actor_id,p_college_id,p_is_super_admin,'PENDING',v_admin);
    SET v_can_review_own = v_admin=1 AND EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id
        WHERE ur.user_id=p_actor_id AND ur.status=1 AND ur.removed_at IS NULL
          AND r.status=1 AND r.deleted_at IS NULL
          AND (r.role_code='COLLEGE_ADMIN' OR (p_is_super_admin=1 AND r.role_code='SUPER_ADMIN'))
    );
    IF NOT EXISTS (SELECT 1 FROM exams WHERE exam_id=p_exam_id AND status=1 AND deleted_at IS NULL
        AND (p_is_super_admin=1 OR college_id=p_college_id)) THEN
        SIGNAL SQLSTATE '45000' SET MYSQL_ERRNO=30003, MESSAGE_TEXT='Active exam not found in the authorized college.';
    END IF;
    IF v_admin=0 THEN CALL sp_marks_assert_hod_scope(p_actor_id,p_exam_id); END IF;
    SELECT ma.approval_id AS ApprovalId,ma.mark_id AS MarkId,ma.approval_status AS ApprovalStatus,
        ma.submitted_by AS SubmittedBy,ma.submitted_at AS SubmittedAt,ma.approved_by AS ApprovedBy,
        ma.approved_at AS ApprovedAt,ma.remarks AS Remarks,sm.exam_id AS ExamId,sm.subject_id AS SubjectId,
        sm.section_id AS SectionId,sm.student_id AS StudentId,st.student_code AS StudentCode,
        st.full_name AS StudentName,sub.subject_name AS SubjectName,sec.section_name AS SectionName,
        u.full_name AS SubmittedByName,sm.marks_obtained AS MarksObtained,sm.max_marks AS MaxMarks,sm.version_no AS VersionNo
    FROM marks_approvals ma JOIN student_marks sm ON sm.mark_id=ma.mark_id
    JOIN exams e ON e.exam_id=sm.exam_id AND e.college_id=sm.college_id
    JOIN students st ON st.student_id=sm.student_id JOIN subjects sub ON sub.subject_id=sm.subject_id
    LEFT JOIN sections sec ON sec.section_id=sm.section_id LEFT JOIN users u ON u.user_id=ma.submitted_by
    WHERE sm.exam_id=p_exam_id AND sm.status=1 AND sm.workflow_status='SUBMITTED' AND ma.approval_status='SUBMITTED'
      AND ma.submitted_by IS NOT NULL
      AND (v_can_review_own=1 OR (ma.submitted_by<>p_actor_id
        AND (sm.entered_by IS NULL OR sm.entered_by<>p_actor_id)))
      AND (p_section_id IS NULL OR sm.section_id=p_section_id) AND (p_subject_id IS NULL OR sm.subject_id=p_subject_id)
      AND (p_is_super_admin=1 OR sm.college_id=p_college_id)
    ORDER BY ma.submitted_at,ma.approval_id;
END$$

DELIMITER ;
