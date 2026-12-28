-- Department/Course/Branch-wise, academic-year-wise Multi-Quota Seat Matrix configuration.
-- Non-destructive and idempotent: preserves all student, admission, branch, section, and existing config records.
-- Does not insert any dummy or default seed data.

CREATE TABLE IF NOT EXISTS department_quota_seat_matrix (
    seat_matrix_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    department_id BIGINT NOT NULL,
    course_id BIGINT NOT NULL DEFAULT 0,
    branch_id BIGINT NOT NULL DEFAULT 0,
    academic_year_id BIGINT NOT NULL DEFAULT 0,
    quota_code VARCHAR(50) NOT NULL,
    quota_label VARCHAR(100) NOT NULL,
    quota_percentage DECIMAL(5,2) NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    updated_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_dept_quota_matrix_scope (college_id, department_id, course_id, branch_id, academic_year_id, quota_code),
    INDEX ix_dept_quota_matrix_college_year (college_id, academic_year_id),
    INDEX ix_dept_quota_matrix_dept_course_branch (department_id, course_id, branch_id),
    CONSTRAINT chk_dept_quota_matrix_pct_range CHECK (quota_percentage >= 0.00 AND quota_percentage <= 100.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Idempotent column upgrade if an earlier schema of department_quota_seat_matrix exists without course_id/branch_id.
SET @dqm_add_course_sql = IF(
    EXISTS(
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'department_quota_seat_matrix'
          AND COLUMN_NAME = 'course_id'
    ),
    'SELECT 1',
    'ALTER TABLE department_quota_seat_matrix ADD COLUMN course_id BIGINT NOT NULL DEFAULT 0 AFTER department_id'
);
PREPARE dqm_stmt FROM @dqm_add_course_sql;
EXECUTE dqm_stmt;
DEALLOCATE PREPARE dqm_stmt;

SET @dqm_add_branch_sql = IF(
    EXISTS(
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'department_quota_seat_matrix'
          AND COLUMN_NAME = 'branch_id'
    ),
    'SELECT 1',
    'ALTER TABLE department_quota_seat_matrix ADD COLUMN branch_id BIGINT NOT NULL DEFAULT 0 AFTER course_id'
);
PREPARE dqm_stmt FROM @dqm_add_branch_sql;
EXECUTE dqm_stmt;
DEALLOCATE PREPARE dqm_stmt;

-- Ensure unique key includes course_id and branch_id so BTECH/PG courses and branches never collide.
SET @dqm_uq_has_branch = IF(
    EXISTS(
        SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'department_quota_seat_matrix'
          AND INDEX_NAME = 'uq_dept_quota_matrix_scope'
          AND COLUMN_NAME = 'branch_id'
    ),
    1,
    0
);
SET @dqm_drop_uq_sql = IF(
    @dqm_uq_has_branch = 0 AND EXISTS(
        SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'department_quota_seat_matrix'
          AND INDEX_NAME = 'uq_dept_quota_matrix_scope'
    ),
    'ALTER TABLE department_quota_seat_matrix DROP INDEX uq_dept_quota_matrix_scope',
    'SELECT 1'
);
PREPARE dqm_stmt FROM @dqm_drop_uq_sql;
EXECUTE dqm_stmt;
DEALLOCATE PREPARE dqm_stmt;

SET @dqm_add_uq_sql = IF(
    EXISTS(
        SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'department_quota_seat_matrix'
          AND INDEX_NAME = 'uq_dept_quota_matrix_scope'
    ),
    'SELECT 1',
    'ALTER TABLE department_quota_seat_matrix ADD UNIQUE KEY uq_dept_quota_matrix_scope (college_id, department_id, course_id, branch_id, academic_year_id, quota_code)'
);
PREPARE dqm_stmt FROM @dqm_add_uq_sql;
EXECUTE dqm_stmt;
DEALLOCATE PREPARE dqm_stmt;

-- Carry forward any previously saved Management Quota percentage from department_quota_configs
-- at department scope (course_id = 0, branch_id = 0) without modifying or deleting the source table.
SET @dqm_migrate_sql = IF(
    EXISTS(
        SELECT 1
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'department_quota_configs'
    ),
    'INSERT IGNORE INTO department_quota_seat_matrix (college_id, department_id, course_id, branch_id, academic_year_id, quota_code, quota_label, quota_percentage, display_order, is_active, updated_by, created_at, updated_at) SELECT college_id, department_id, 0, 0, academic_year_id, ''MANAGEMENT'', ''Management'', management_quota_percentage, 20, 1, updated_by, created_at, updated_at FROM department_quota_configs WHERE management_quota_percentage IS NOT NULL',
    'SELECT 1'
);
PREPARE dqm_stmt FROM @dqm_migrate_sql;
EXECUTE dqm_stmt;
DEALLOCATE PREPARE dqm_stmt;
