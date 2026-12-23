-- Add faculty payroll and identity details to tenant employee profiles.
-- Safe to re-run against tenant databases where some columns already exist.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_migrate_employee_payroll_profile_details$$
CREATE PROCEDURE sp_migrate_employee_payroll_profile_details()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'aadhaar_number') THEN
    ALTER TABLE employee_profiles ADD COLUMN aadhaar_number VARCHAR(12) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'pan_number') THEN
    ALTER TABLE employee_profiles ADD COLUMN pan_number VARCHAR(10) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'bank_name') THEN
    ALTER TABLE employee_profiles ADD COLUMN bank_name VARCHAR(120) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'bank_account_number') THEN
    ALTER TABLE employee_profiles ADD COLUMN bank_account_number VARCHAR(60) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'ifsc_code') THEN
    ALTER TABLE employee_profiles ADD COLUMN ifsc_code VARCHAR(11) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'uan_number') THEN
    ALTER TABLE employee_profiles ADD COLUMN uan_number VARCHAR(40) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_profiles' AND COLUMN_NAME = 'pf_number') THEN
    ALTER TABLE employee_profiles ADD COLUMN pf_number VARCHAR(30) NULL;
  END IF;
END$$
CALL sp_migrate_employee_payroll_profile_details()$$
DROP PROCEDURE sp_migrate_employee_payroll_profile_details$$
DELIMITER ;
