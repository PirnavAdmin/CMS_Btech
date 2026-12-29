-- Adds the nullable student campus key without changing college-only behavior.
-- Existing students remain college-level (campus_id NULL) until the assignment
-- migration intentionally assigns them.
SET @student_campus_column_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'students' AND column_name = 'campus_id'
);
SET @student_campus_sql := IF(
  @student_campus_column_exists = 0,
  'ALTER TABLE students ADD COLUMN campus_id BIGINT NULL AFTER college_id',
  'SELECT 1'
);
PREPARE student_campus_stmt FROM @student_campus_sql;
EXECUTE student_campus_stmt;
DEALLOCATE PREPARE student_campus_stmt;

SET @student_campus_index_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'students' AND index_name = 'ix_students_college_campus'
);
SET @student_campus_index_sql := IF(
  @student_campus_index_exists = 0,
  'ALTER TABLE students ADD INDEX ix_students_college_campus (college_id, campus_id, deleted_at)',
  'SELECT 1'
);
PREPARE student_campus_index_stmt FROM @student_campus_index_sql;
EXECUTE student_campus_index_stmt;
DEALLOCATE PREPARE student_campus_index_stmt;

-- Academic structure entities also need a nullable campus key. Existing rows
-- remain college-level until the one-time assignment operation runs.
SET @academic_campus_sql := IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='departments' AND column_name='campus_id')=0, 'ALTER TABLE departments ADD COLUMN campus_id BIGINT NULL', 'SELECT 1');
PREPARE academic_campus_stmt FROM @academic_campus_sql; EXECUTE academic_campus_stmt; DEALLOCATE PREPARE academic_campus_stmt;
SET @academic_campus_sql := IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='courses' AND column_name='campus_id')=0, 'ALTER TABLE courses ADD COLUMN campus_id BIGINT NULL', 'SELECT 1');
PREPARE academic_campus_stmt FROM @academic_campus_sql; EXECUTE academic_campus_stmt; DEALLOCATE PREPARE academic_campus_stmt;
SET @academic_campus_sql := IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='branches' AND column_name='campus_id')=0, 'ALTER TABLE branches ADD COLUMN campus_id BIGINT NULL', 'SELECT 1');
PREPARE academic_campus_stmt FROM @academic_campus_sql; EXECUTE academic_campus_stmt; DEALLOCATE PREPARE academic_campus_stmt;
