-- Select your existing database first: USE cms_btech;
-- Additive, idempotent migration for Librarian Attendance & Leave Integration.
-- Safe to rerun: preserves all existing tables and records; inserts no demo or personal data.
-- Requires existing tables: colleges, departments, branches, academicyears, users, roles,
-- user_roles, faculty, faculty_attendance, faculty_leave_policies,
-- faculty_leave_policy_entitlements, faculty_leave_types, and faculty_leave_requests
-- (with LeavePolicyScope_20261001/01_Leave_Policy_Scope_Fix.sql applied for policy scope columns).

CREATE TABLE IF NOT EXISTS library_notifications
(
    notification_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    detail VARCHAR(1000) NOT NULL,
    notification_type VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at DATETIME NULL,
    created_by BIGINT NULL,
    PRIMARY KEY (notification_id),
    KEY idx_library_notif_col (college_id),
    KEY idx_library_notif_read (is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DELIMITER $$

DROP FUNCTION IF EXISTS fn_flp_academic_year_key$$
CREATE FUNCTION fn_flp_academic_year_key(p_year VARCHAR(50)) RETURNS VARCHAR(9) CHARSET utf8mb4
DETERMINISTIC NO SQL
BEGIN
    DECLARE v VARCHAR(50);
    DECLARE v_start INT;
    DECLARE v_end INT;
    SET v = REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(TRIM(p_year), '–', '-'), '—', '-'), '/', '-'), '[[:space:]]', '');
    IF v IS NULL OR NOT REGEXP_LIKE(v, '^[0-9]{4}-([0-9]{2}|[0-9]{4})$') THEN
        RETURN NULL;
    END IF;
    SET v_start = CAST(SUBSTRING_INDEX(v, '-', 1) AS UNSIGNED);
    SET v_end = CAST(SUBSTRING_INDEX(v, '-', -1) AS UNSIGNED);
    IF CHAR_LENGTH(SUBSTRING_INDEX(v, '-', -1)) = 2 THEN
        SET v_end = FLOOR(v_start / 100) * 100 + v_end;
        IF v_end < v_start THEN
            SET v_end = v_end + 100;
        END IF;
    END IF;
    IF v_start < 1000 OR v_end <= v_start OR v_end > 9999 THEN
        RETURN NULL;
    END IF;
    RETURN CONCAT(v_start, '-', v_end);
END$$

DROP FUNCTION IF EXISTS fn_flp_employee_type$$
CREATE FUNCTION fn_flp_employee_type(p_type VARCHAR(50)) RETURNS VARCHAR(30) CHARSET utf8mb4
DETERMINISTIC NO SQL
BEGIN
    DECLARE v VARCHAR(50);
    SET v = LOWER(REGEXP_REPLACE(TRIM(p_type), '[[:space:]_-]', ''));
    RETURN CASE
        WHEN v IN ('both', 'all') THEN 'Both'
        WHEN v IN ('teaching', 'teachingfaculty', 'teachingstaff') THEN 'Teaching'
        WHEN v IN ('nonteaching', 'nonteachingfaculty', 'nonteachingstaff') THEN 'Non-Teaching'
        ELSE NULL
    END;
END$$

DELIMITER ;
