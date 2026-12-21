-- Fix sp_payroll_read CONVERT_TZ() returning NULL on MySQL servers without populated
-- time_zone_name tables, which caused PAYSLIPS / non-admin DETAIL queries to return 0 rows.
DELIMITER $$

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
   AND DATE(COALESCE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',NULLIF(c.timezone,'')), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE)))>=p.scheduled_payday) AS releaseEligible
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
   AND DATE(COALESCE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',NULLIF(c.timezone,'')), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE)))>=p.scheduled_payday))
 AND (p_own_user IS NULL OR p_view='SELF' OR (p.status='Paid' AND p.paid_at IS NOT NULL
   AND p.scheduled_payday IS NOT NULL
   AND DATE(COALESCE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',NULLIF(c.timezone,'')), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE)))>=p.scheduled_payday))
 ORDER BY p.payroll_month DESC,p.payroll_id DESC;
END$$

DELIMITER ;
