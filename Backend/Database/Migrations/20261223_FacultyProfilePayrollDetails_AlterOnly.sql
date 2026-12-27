-- Safe, isolated faculty profile payroll columns.
-- Run once. Only employee_profiles is altered; existing rows are preserved.

ALTER TABLE employee_profiles
  ADD COLUMN aadhaar_number VARCHAR(12) NULL,
  ADD COLUMN pan_number VARCHAR(10) NULL,
  ADD COLUMN bank_name VARCHAR(120) NULL,
  ADD COLUMN bank_account_number VARCHAR(60) NULL,
  ADD COLUMN ifsc_code VARCHAR(11) NULL,
  ADD COLUMN uan_number VARCHAR(40) NULL,
  ADD COLUMN pf_number VARCHAR(30) NULL;
