-- Run in each college tenant database before deploying the code.
-- The empty version identifies the existing college-wide grade rules.
SET @grade_version_column_sql = (
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE grades ADD COLUMN publication_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT ''''',
        'SELECT 1')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'grades'
      AND COLUMN_NAME = 'publication_version'
);
PREPARE grade_version_column_stmt FROM @grade_version_column_sql;
EXECUTE grade_version_column_stmt;
DEALLOCATE PREPARE grade_version_column_stmt;

SET @grade_version_index_sql = (
    SELECT IF(COUNT(*) > 0,
        'ALTER TABLE grades ADD UNIQUE KEY uq_grades_college_code_version (college_id, grade_code, publication_version), DROP INDEX uq_grades_college_code',
        'SELECT 1')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'grades'
      AND INDEX_NAME = 'uq_grades_college_code'
);
PREPARE grade_version_index_stmt FROM @grade_version_index_sql;
EXECUTE grade_version_index_stmt;
DEALLOCATE PREPARE grade_version_index_stmt;
