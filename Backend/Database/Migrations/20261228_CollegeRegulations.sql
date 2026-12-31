CREATE TABLE IF NOT EXISTS college_regulations (
    regulation_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    regulation_code VARCHAR(20) NOT NULL,
    regulation_name VARCHAR(150) NOT NULL,
    effective_from_year INT NOT NULL,
    effective_to_year INT NULL,
    total_credits INT NOT NULL DEFAULT 160,
    duration_years INT NOT NULL DEFAULT 4,
    total_semesters INT NOT NULL DEFAULT 8,
    min_attendance_percent INT NOT NULL DEFAULT 75,
    condonation_min_percent INT NOT NULL DEFAULT 65,
    internal_pass_percent INT NOT NULL DEFAULT 35,
    external_pass_percent INT NOT NULL DEFAULT 35,
    overall_pass_percent INT NOT NULL DEFAULT 40,
    grading_scale VARCHAR(40) NOT NULL DEFAULT '10-Point CGPA',
    min_credits_for_promotion_percent INT NOT NULL DEFAULT 50,
    max_backlogs_for_promotion INT NOT NULL DEFAULT 4,
    max_supplementary_attempts INT NOT NULL DEFAULT 6,
    allow_grace_marks TINYINT(1) NOT NULL DEFAULT 1,
    max_grace_marks INT NOT NULL DEFAULT 5,
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    description VARCHAR(500) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    UNIQUE KEY uq_college_regulation_code (college_id, regulation_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @has_students_regulation_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'students'
      AND COLUMN_NAME = 'regulation_code'
);
SET @sql_add_students_regulation := IF(
    @has_students_regulation_col = 0,
    'ALTER TABLE students ADD COLUMN regulation_code VARCHAR(30) NULL;',
    'SELECT 1;'
);
PREPARE stmt_add_students_regulation FROM @sql_add_students_regulation;
EXECUTE stmt_add_students_regulation;
DEALLOCATE PREPARE stmt_add_students_regulation;
