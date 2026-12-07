-- Consolidated SQL Migration: Library Membership Management (Students & Faculty)
-- Target: MySQL 8.0+
-- Run after the base library and history scripts, before deploying the new API.
-- Idempotent & backward compatible:
--   * Preserves all existing library records and transactions.
--   * Does NOT auto-enroll existing students or faculty.
--   * Contains no dummy data or hardcoded college IDs.

-- ============================================================
-- 1. LIBRARY MEMBERSHIPS (Separate from campus account status)
-- ============================================================
CREATE TABLE IF NOT EXISTS library_memberships (
    membership_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    member_type VARCHAR(20) NOT NULL,
    profile_id BIGINT NOT NULL,
    member_code VARCHAR(50) NULL,
    member_name VARCHAR(200) NOT NULL,
    department VARCHAR(150) NULL,
    membership_status VARCHAR(20) NOT NULL DEFAULT 'Active',
    borrow_limit INT NULL,
    enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deactivated_at DATETIME NULL,
    remarks VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    PRIMARY KEY (membership_id),
    UNIQUE KEY uq_library_member_profile (college_id, member_type, profile_id),
    KEY idx_library_member_college_status (college_id, member_type, membership_status),
    KEY idx_library_member_code (college_id, member_code),
    CONSTRAINT fk_library_member_college FOREIGN KEY (college_id) REFERENCES colleges (college_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_library_member_type CHECK (member_type IN ('Student', 'Faculty')),
    CONSTRAINT chk_library_member_status CHECK (membership_status IN ('Active', 'Inactive', 'Suspended'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 2. LIBRARY_ISSUES: Support Student & Faculty (member_type + profile_id)
-- ============================================================
SET @li_student_nullable := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_issues'
      AND COLUMN_NAME = 'student_id' AND IS_NULLABLE = 'NO'
);
SET @sql_li_student := IF(@li_student_nullable > 0,
    'ALTER TABLE library_issues MODIFY COLUMN student_id BIGINT NULL',
    'SELECT 1');
PREPARE s1 FROM @sql_li_student; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @li_has_member_type := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_issues' AND COLUMN_NAME = 'member_type'
);
SET @sql_li_member_type := IF(@li_has_member_type = 0,
    'ALTER TABLE library_issues ADD COLUMN member_type VARCHAR(20) NOT NULL DEFAULT ''Student'' AFTER student_id',
    'SELECT 1');
PREPARE s2 FROM @sql_li_member_type; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @li_has_faculty_id := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_issues' AND COLUMN_NAME = 'faculty_id'
);
SET @sql_li_faculty_id := IF(@li_has_faculty_id = 0,
    'ALTER TABLE library_issues ADD COLUMN faculty_id BIGINT NULL AFTER member_type',
    'SELECT 1');
PREPARE s3 FROM @sql_li_faculty_id; EXECUTE s3; DEALLOCATE PREPARE s3;

SET @li_has_profile_id := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_issues' AND COLUMN_NAME = 'profile_id'
);
SET @sql_li_profile_id := IF(@li_has_profile_id = 0,
    'ALTER TABLE library_issues ADD COLUMN profile_id BIGINT NULL AFTER faculty_id',
    'SELECT 1');
PREPARE s4 FROM @sql_li_profile_id; EXECUTE s4; DEALLOCATE PREPARE s4;

UPDATE library_issues
SET profile_id = CASE WHEN member_type = 'Faculty' THEN faculty_id ELSE student_id END,
    member_type = COALESCE(NULLIF(member_type, ''), 'Student')
WHERE profile_id IS NULL;

SET @li_idx_member := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_issues' AND INDEX_NAME = 'idx_library_issue_member'
);
SET @sql_li_idx := IF(@li_idx_member = 0,
    'ALTER TABLE library_issues ADD INDEX idx_library_issue_member (college_id, member_type, profile_id, status)',
    'SELECT 1');
PREPARE s5 FROM @sql_li_idx; EXECUTE s5; DEALLOCATE PREPARE s5;

SET @li_idx_faculty := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_issues' AND INDEX_NAME = 'idx_library_issue_faculty'
);
SET @sql_li_idx_f := IF(@li_idx_faculty = 0,
    'ALTER TABLE library_issues ADD INDEX idx_library_issue_faculty (faculty_id)',
    'SELECT 1');
PREPARE s6 FROM @sql_li_idx_f; EXECUTE s6; DEALLOCATE PREPARE s6;

-- ============================================================
-- 3. LIBRARY_HISTORY: Support Student & Faculty (member_type + profile_id)
-- ============================================================
SET @lh_exists := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_history'
);

SET @lh_has_member_type := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_history' AND COLUMN_NAME = 'member_type'
);
SET @sql_lh_mt := IF(@lh_exists > 0 AND @lh_has_member_type = 0,
    'ALTER TABLE library_history ADD COLUMN member_type VARCHAR(20) NULL AFTER student_id',
    'SELECT 1');
PREPARE s7 FROM @sql_lh_mt; EXECUTE s7; DEALLOCATE PREPARE s7;

SET @lh_has_faculty_id := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_history' AND COLUMN_NAME = 'faculty_id'
);
SET @sql_lh_fid := IF(@lh_exists > 0 AND @lh_has_faculty_id = 0,
    'ALTER TABLE library_history ADD COLUMN faculty_id BIGINT NULL AFTER member_type',
    'SELECT 1');
PREPARE s8 FROM @sql_lh_fid; EXECUTE s8; DEALLOCATE PREPARE s8;

SET @lh_has_profile_id := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_history' AND COLUMN_NAME = 'profile_id'
);
SET @sql_lh_pid := IF(@lh_exists > 0 AND @lh_has_profile_id = 0,
    'ALTER TABLE library_history ADD COLUMN profile_id BIGINT NULL AFTER faculty_id',
    'SELECT 1');
PREPARE s9 FROM @sql_lh_pid; EXECUTE s9; DEALLOCATE PREPARE s9;

SET @sql_lh_backfill := IF(@lh_exists > 0,
    'UPDATE library_history SET member_type = COALESCE(member_type, ''Student''), profile_id = student_id WHERE profile_id IS NULL AND student_id IS NOT NULL',
    'SELECT 1');
PREPARE s10 FROM @sql_lh_backfill; EXECUTE s10; DEALLOCATE PREPARE s10;

SET @lh_idx_member := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_history' AND INDEX_NAME = 'ix_library_history_member'
);
SET @sql_lh_idx := IF(@lh_exists > 0 AND @lh_idx_member = 0,
    'ALTER TABLE library_history ADD INDEX ix_library_history_member (college_id, member_type, profile_id)',
    'SELECT 1');
PREPARE s11 FROM @sql_lh_idx; EXECUTE s11; DEALLOCATE PREPARE s11;

-- ============================================================
-- 4. LIBRARY_RESERVATIONS: Add profile_id + member index if table exists
-- ============================================================
SET @lr_exists := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_reservations'
);

SET @lr_has_profile_id := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_reservations' AND COLUMN_NAME = 'profile_id'
);
SET @sql_lr_pid := IF(@lr_exists > 0 AND @lr_has_profile_id = 0,
    'ALTER TABLE library_reservations ADD COLUMN profile_id BIGINT NULL AFTER faculty_id',
    'SELECT 1');
PREPARE s12 FROM @sql_lr_pid; EXECUTE s12; DEALLOCATE PREPARE s12;

SET @sql_lr_backfill := IF(@lr_exists > 0,
    'UPDATE library_reservations SET profile_id = COALESCE(student_id, faculty_id) WHERE profile_id IS NULL AND (student_id IS NOT NULL OR faculty_id IS NOT NULL)',
    'SELECT 1');
PREPARE s13 FROM @sql_lr_backfill; EXECUTE s13; DEALLOCATE PREPARE s13;

SET @lr_idx_member := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_reservations' AND INDEX_NAME = 'idx_library_res_member'
);
SET @sql_lr_idx := IF(@lr_exists > 0 AND @lr_idx_member = 0,
    'ALTER TABLE library_reservations ADD INDEX idx_library_res_member (college_id, member_type, profile_id, status)',
    'SELECT 1');
PREPARE s14 FROM @sql_lr_idx; EXECUTE s14; DEALLOCATE PREPARE s14;

-- Store the original borrower on the regular and optional lost-book fine ledgers.
SET @fine_table_exists := EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_fines');
SET @fine_sql := IF(@fine_table_exists AND NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_fines' AND COLUMN_NAME='member_type'), 'ALTER TABLE library_fines ADD COLUMN member_type VARCHAR(20) NULL', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists AND NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_fines' AND COLUMN_NAME='profile_id'), 'ALTER TABLE library_fines ADD COLUMN profile_id BIGINT NULL', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists, 'UPDATE library_fines f JOIN library_issues i ON i.issue_id=f.issue_id AND i.college_id=f.college_id
    SET f.member_type=COALESCE(NULLIF(i.member_type, ''''), ''Student''), f.profile_id=i.profile_id
    WHERE f.member_type IS NULL OR f.profile_id IS NULL', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists AND NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_fines' AND INDEX_NAME='idx_library_fine_member'), 'ALTER TABLE library_fines ADD INDEX idx_library_fine_member (college_id,member_type,profile_id)', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_table_exists := EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_lost_book_fines');
SET @fine_student_type := (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_lost_book_fines' AND COLUMN_NAME='student_id' AND IS_NULLABLE='NO');
SET @fine_sql := IF(@fine_table_exists AND @fine_student_type IS NOT NULL, CONCAT('ALTER TABLE library_lost_book_fines MODIFY COLUMN student_id ', @fine_student_type, ' NULL'), 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists AND NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_lost_book_fines' AND COLUMN_NAME='member_type'), 'ALTER TABLE library_lost_book_fines ADD COLUMN member_type VARCHAR(20) NULL', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists AND NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_lost_book_fines' AND COLUMN_NAME='profile_id'), 'ALTER TABLE library_lost_book_fines ADD COLUMN profile_id BIGINT NULL', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists, 'UPDATE library_lost_book_fines f JOIN library_issues i ON i.issue_id=f.issue_id AND i.college_id=f.college_id
    SET f.member_type=COALESCE(NULLIF(i.member_type, ''''), ''Student''), f.profile_id=i.profile_id
    WHERE f.member_type IS NULL OR f.profile_id IS NULL', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

SET @fine_sql := IF(@fine_table_exists AND NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='library_lost_book_fines' AND INDEX_NAME='idx_library_lost_fine_member'), 'ALTER TABLE library_lost_book_fines ADD INDEX idx_library_lost_fine_member (college_id,member_type,profile_id)', 'SELECT 1');
PREPARE fine_stmt FROM @fine_sql; EXECUTE fine_stmt; DEALLOCATE PREPARE fine_stmt;

