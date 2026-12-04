-- Consolidated SQL Migration: Examination Schedule PDF Attachments & Auto-generated Circular Numbers
-- Target: MySQL 8.0+
-- Idempotent & backward compatible: Preserves all existing tables, columns, and records.
-- No test data or college-specific records are included.

CREATE TABLE IF NOT EXISTS college_announcement_attachments (
    attachment_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    announcement_id BIGINT NOT NULL,
    college_id BIGINT NOT NULL,
    attachment_kind VARCHAR(40) NOT NULL DEFAULT 'EXAM_SCHEDULE',
    original_file_name VARCHAR(255) NOT NULL,
    stored_file_name VARCHAR(80) NOT NULL,
    content_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    file_size_bytes BIGINT NOT NULL,
    sha256_hash CHAR(64) NOT NULL,
    uploaded_by BIGINT NOT NULL,
    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME NULL,
    deleted_by BIGINT NULL,
    INDEX idx_caa_announcement (announcement_id, deleted_at),
    INDEX idx_caa_college_announcement (college_id, announcement_id, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS college_announcement_sequences (
    college_id BIGINT NOT NULL,
    category_code VARCHAR(16) NOT NULL,
    academic_year_code VARCHAR(24) NOT NULL,
    last_seq INT NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (college_id, category_code, academic_year_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Add unique index on (college_id, reference_no) if college_announcements exists,
-- the index does not already exist, and there are no legacy duplicate non-null values.
SET @ca_table_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'college_announcements'
);

SET @ca_ref_idx_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'college_announcements'
      AND INDEX_NAME = 'uq_ca_college_reference_no'
);

SET @ca_dup_refs := IF(
    @ca_table_exists > 0,
    (
        SELECT COUNT(*)
        FROM (
            SELECT college_id, reference_no
            FROM college_announcements
            WHERE reference_no IS NOT NULL
            GROUP BY college_id, reference_no
            HAVING COUNT(*) > 1
        ) AS dup_refs
    ),
    0
);

SET @add_ref_idx_sql := IF(
    @ca_table_exists > 0 AND @ca_ref_idx_exists = 0 AND @ca_dup_refs = 0,
    'ALTER TABLE college_announcements ADD UNIQUE INDEX uq_ca_college_reference_no (college_id, reference_no)',
    'SELECT 1'
);

PREPARE stmt_add_ref_idx FROM @add_ref_idx_sql;
EXECUTE stmt_add_ref_idx;
DEALLOCATE PREPARE stmt_add_ref_idx;
