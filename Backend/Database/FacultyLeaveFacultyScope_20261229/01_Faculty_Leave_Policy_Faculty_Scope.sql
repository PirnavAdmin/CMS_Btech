-- Add optional single-faculty ownership to leave policies.
-- Safe to run more than once on MySQL 8.0.
SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;
DELIMITER $$
DROP PROCEDURE IF EXISTS add_faculty_leave_policy_faculty_scope$$
CREATE PROCEDURE add_faculty_leave_policy_faculty_scope()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='faculty_leave_policies' AND column_name='faculty_id'
  ) THEN
    ALTER TABLE faculty_leave_policies ADD COLUMN faculty_id BIGINT NULL AFTER branch_id;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
    WHERE table_schema=DATABASE() AND table_name='faculty_leave_policies' AND index_name='idx_flp_faculty_scope'
  ) THEN
    ALTER TABLE faculty_leave_policies ADD KEY idx_flp_faculty_scope(faculty_id,status,from_date,to_date);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_schema=DATABASE() AND table_name='faculty_leave_policies' AND constraint_name='fk_flp_faculty'
  ) THEN
    ALTER TABLE faculty_leave_policies
      ADD CONSTRAINT fk_flp_faculty FOREIGN KEY(faculty_id) REFERENCES faculty(faculty_id) ON DELETE RESTRICT;
  END IF;
END$$
CALL add_faculty_leave_policy_faculty_scope()$$
DROP PROCEDURE add_faculty_leave_policy_faculty_scope$$
DELIMITER ;
