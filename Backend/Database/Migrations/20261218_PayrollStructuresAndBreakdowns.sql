-- Port Inter CMS Payroll Salary Structures, Salary Assignments, and Component Breakdowns
-- to B.Tech CMS tenant schemas (strict multi-tenancy safe, idempotent).

CREATE TABLE IF NOT EXISTS payroll_salary_structures (
  structure_id BIGINT NOT NULL AUTO_INCREMENT,
  college_id BIGINT NOT NULL,
  structure_name VARCHAR(150) NOT NULL,
  staff_type VARCHAR(40) NOT NULL DEFAULT 'Teaching',
  department VARCHAR(120) NULL,
  designation VARCHAR(120) NULL,
  basic_pay DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  hra DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  da DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  conveyance_allowance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  medical_allowance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_allowance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  pf DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  professional_tax DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tds DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  esi DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_deductions DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  gross_salary DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_deductions DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  net_salary DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  PRIMARY KEY (structure_id),
  KEY idx_pss_college (college_id, deleted_at, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payroll_salary_assignments (
  assignment_id BIGINT NOT NULL AUTO_INCREMENT,
  college_id BIGINT NOT NULL,
  faculty_id BIGINT NOT NULL,
  structure_id BIGINT NULL,
  basic_pay DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  hra DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  da DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  conveyance_allowance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  medical_allowance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_allowance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  pf DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  professional_tax DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tds DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  esi DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  other_deductions DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  gross_salary DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_deductions DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  net_salary DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  bank_name VARCHAR(120) NULL,
  bank_account_no VARCHAR(60) NULL,
  ifsc_code VARCHAR(30) NULL,
  pan_number VARCHAR(30) NULL,
  uan_number VARCHAR(40) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (assignment_id),
  UNIQUE KEY uq_psa_college_faculty (college_id, faculty_id),
  KEY idx_psa_structure (structure_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_migrate_faculty_payroll_breakdown$$
CREATE PROCEDURE sp_migrate_faculty_payroll_breakdown()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'structure_id') THEN
    ALTER TABLE faculty_payroll ADD COLUMN structure_id BIGINT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'basic_salary') THEN
    ALTER TABLE faculty_payroll ADD COLUMN basic_salary DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'hra') THEN
    ALTER TABLE faculty_payroll ADD COLUMN hra DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'da') THEN
    ALTER TABLE faculty_payroll ADD COLUMN da DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'conveyance_allowance') THEN
    ALTER TABLE faculty_payroll ADD COLUMN conveyance_allowance DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'medical_allowance') THEN
    ALTER TABLE faculty_payroll ADD COLUMN medical_allowance DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'other_allowances') THEN
    ALTER TABLE faculty_payroll ADD COLUMN other_allowances DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'pf') THEN
    ALTER TABLE faculty_payroll ADD COLUMN pf DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'professional_tax') THEN
    ALTER TABLE faculty_payroll ADD COLUMN professional_tax DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'tds') THEN
    ALTER TABLE faculty_payroll ADD COLUMN tds DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'esi') THEN
    ALTER TABLE faculty_payroll ADD COLUMN esi DECIMAL(12,2) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'faculty_payroll' AND COLUMN_NAME = 'other_deductions') THEN
    ALTER TABLE faculty_payroll ADD COLUMN other_deductions DECIMAL(12,2) NULL;
  END IF;
END$$

CALL sp_migrate_faculty_payroll_breakdown()$$
DROP PROCEDURE IF EXISTS sp_migrate_faculty_payroll_breakdown$$

DROP PROCEDURE IF EXISTS sp_payroll_read$$
CREATE PROCEDURE sp_payroll_read(IN p_college BIGINT,IN p_own_user BIGINT,
  IN p_month DATE,IN p_id BIGINT,IN p_view VARCHAR(20))
BEGIN
 SELECT p.payroll_id AS payrollId,p.payroll_id AS id,p.faculty_id AS facultyId,
  f.college_id AS collegeId,DATE_FORMAT(p.payroll_month,'%Y-%m') AS payrollMonth,
  f.faculty_code AS employeeId,f.faculty_name AS fullName,f.designation,
  f.official_email AS email,
  c.college_name AS collegeName,
  CONCAT_WS(', ', NULLIF(c.address_line1, ''), NULLIF(c.city, ''), NULLIF(c.state, '')) AS collegeAddress,
  d.department_name AS department,
  CASE WHEN UPPER(COALESCE(f.employment_type,'')) LIKE '%NON%' THEN 'Non-Teaching' ELSE 'Teaching' END AS type,
  p.status,p.gross_salary AS grossSalary,p.deductions,p.net_salary AS netSalary,
  p.structure_id AS structureId,
  p.basic_salary AS basicSalary,
  p.hra AS hra,
  p.da AS da,
  p.conveyance_allowance AS conveyanceAllowance,
  p.medical_allowance AS medicalAllowance,
  p.other_allowances AS otherAllowances,
  p.pf AS pf,
  p.professional_tax AS professionalTax,
  p.tds AS tds,
  p.esi AS esi,
  p.other_deductions AS otherDeductions,
  a.bank_name AS bankName,
  a.bank_account_no AS bankAccountNo,
  a.ifsc_code AS ifscCode,
  a.pan_number AS panNumber,
  a.uan_number AS uanNumber,
  p.hold_reason AS holdReason,
  DATE_FORMAT(p.scheduled_payday,'%Y-%m-%d') AS payDate,
  DATE_FORMAT(p.scheduled_payday,'%Y-%m-%d') AS scheduledPayday,
  IF(p.paid_at IS NULL,NULL,DATE_FORMAT(p.paid_at,'%Y-%m-%dT%H:%i:%s.%fZ')) AS paidAt,
  p.payment_reference AS paymentReference,p.revision_no AS revisionNo,
  (p.status='Paid' AND p.paid_at IS NOT NULL AND p.scheduled_payday IS NOT NULL
   AND DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',c.timezone))>=p.scheduled_payday) AS releaseEligible
 FROM faculty_payroll p JOIN faculty f ON f.faculty_id=p.faculty_id
 JOIN colleges c ON c.college_id=f.college_id
 JOIN departments d ON d.department_id=f.department_id
 LEFT JOIN payroll_salary_assignments a ON a.college_id=f.college_id AND a.faculty_id=f.faculty_id
 WHERE (p_college IS NULL OR f.college_id=p_college)
 AND (p_own_user IS NULL OR f.user_id=p_own_user) AND f.deleted_at IS NULL
 AND (p_month IS NULL OR p.payroll_month=p_month)
 AND (p_id IS NULL OR p.payroll_id=p_id)
 AND (p_view<>'PAYSLIPS' OR (p.status='Paid' AND p.paid_at IS NOT NULL
   AND p.scheduled_payday IS NOT NULL
   AND DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',c.timezone))>=p.scheduled_payday))
 AND (p_own_user IS NULL OR p_view='SELF' OR (p.status='Paid' AND p.paid_at IS NOT NULL
   AND p.scheduled_payday IS NOT NULL
   AND DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',c.timezone))>=p.scheduled_payday))
 ORDER BY p.payroll_month DESC,p.payroll_id DESC;
END$$

DELIMITER ;
