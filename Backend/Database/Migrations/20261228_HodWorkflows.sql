-- Apply after 20261225_HodWorkspace.sql.
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_faculty_requests' AND column_name='academic_year_id'), 'DO 0',
    'ALTER TABLE hod_faculty_requests ADD COLUMN academic_year_id BIGINT');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_faculty_requests' AND column_name='category'), 'DO 0',
    'ALTER TABLE hod_faculty_requests ADD COLUMN category VARCHAR(40) NOT NULL DEFAULT ''General''');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_faculty_requests' AND column_name='response_text'), 'DO 0',
    'ALTER TABLE hod_faculty_requests ADD COLUMN response_text TEXT');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_faculty_requests' AND column_name='responded_by'), 'DO 0',
    'ALTER TABLE hod_faculty_requests ADD COLUMN responded_by BIGINT');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_faculty_requests' AND column_name='responded_at'), 'DO 0',
    'ALTER TABLE hod_faculty_requests ADD COLUMN responded_at DATETIME(6)');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_admin_reports' AND column_name='academic_year_id'), 'DO 0',
    'ALTER TABLE hod_admin_reports ADD COLUMN academic_year_id BIGINT');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_admin_reports' AND column_name='reply'), 'DO 0',
    'ALTER TABLE hod_admin_reports ADD COLUMN reply TEXT');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_admin_reports' AND column_name='replied_by'), 'DO 0',
    'ALTER TABLE hod_admin_reports ADD COLUMN replied_by BIGINT');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;
SET @hod_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='hod_admin_reports' AND column_name='replied_at'), 'DO 0',
    'ALTER TABLE hod_admin_reports ADD COLUMN replied_at DATETIME(6)');
PREPARE hod_change FROM @hod_ddl;
EXECUTE hod_change;
DEALLOCATE PREPARE hod_change;

CREATE TABLE IF NOT EXISTS hod_student_followups (
    followup_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    college_id BIGINT NOT NULL, department_id BIGINT NOT NULL, academic_year_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL, note TEXT NOT NULL, due_date DATE NOT NULL,
    created_by BIGINT NOT NULL, created_at DATETIME(6) NOT NULL,
    resolution TEXT, closed_by BIGINT, closed_at DATETIME(6),
    INDEX ix_followups_student(college_id,department_id,academic_year_id,student_id,closed_at),
    INDEX ix_followups_due(college_id,department_id,academic_year_id,due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_owner$$
CREATE PROCEDURE sp_tf_self_owner(IN p_user BIGINT, IN p_college BIGINT, OUT v_faculty BIGINT)
SQL SECURITY INVOKER
BEGIN
 SET v_faculty=NULL;
 SELECT f.faculty_id INTO v_faculty FROM faculty f JOIN users u ON u.user_id=f.user_id AND u.college_id=f.college_id
 WHERE f.user_id=p_user AND f.college_id=p_college AND f.status=1 AND f.deleted_at IS NULL AND u.status=1 AND u.deleted_at IS NULL
 AND EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL AND r.status=1 AND r.deleted_at IS NULL AND (r.role_code='FACULTY' OR
        (r.role_code='HOD' AND EXISTS (SELECT 1 FROM departments d WHERE d.department_id=f.department_id
            AND d.hod_user_id=p_user AND d.college_id=p_college AND d.status=1 AND d.deleted_at IS NULL))) AND (r.college_id IS NULL OR r.college_id=p_college))
 AND NOT EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL AND r.status=1 AND r.deleted_at IS NULL AND r.role_code IN('NON_TEACHING','STUDENT','SUPER_ADMIN','COLLEGE_ADMIN'));
 IF v_faculty IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_FORBIDDEN'; END IF;
END$$
DELIMITER ;
