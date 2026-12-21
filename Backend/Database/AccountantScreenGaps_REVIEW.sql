-- MySQL 8.0.16+ | incremental review script for a selected college schema.
-- Requires the fee ledger and payroll_salary_assignments (PayrollStructuresAndBreakdowns).
-- Run once on a disposable copy first. CREATE PROCEDURE commits implicitly.
-- No replacements, grants, seed data or changes to the AccountantLedger deploy manifest.
-- The API must authorize the actor and derive p_college from the authenticated
-- tenant context. Never accept it directly from the request. Bind page size 1..200.
-- These are proposed contracts. Installing routines does not register HTTP routes.

DELIMITER $$

-- GET /api/v1/fee-collection/installment-plans?academicYearId=...&afterId=0&limit=50
-- Requires fees view. Cursor is the last returned assignmentId.
-- Gross scheduled principal only. Do not use as a payment authorization or
-- collectible quote. Fines, reimbursements and concessions require fee service checks.
CREATE PROCEDURE sp_acct_installment_plans(
    IN p_college BIGINT, IN p_year BIGINT, IN p_after BIGINT, IN p_limit INT
)
SQL SECURITY INVOKER
READS SQL DATA
BEGIN
    IF COALESCE(p_college,0) <= 0 OR COALESCE(p_year,0) <= 0
       OR COALESCE(p_after,-1) < 0 OR COALESCE(p_limit,0) NOT BETWEEN 1 AND 200 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid college, academic year or page';
    END IF;
    WITH plans AS (
        SELECT a.fee_assignment_id, s.student_id, s.full_name, fs.structure_name, fs.currency_code
        FROM fee_assignments a
        JOIN students s ON s.student_id=a.student_id AND s.college_id=p_college AND s.deleted_at IS NULL
        JOIN fee_structures fs ON fs.fee_structure_id=a.fee_structure_id
            AND fs.college_id=p_college AND fs.academic_year_id=p_year
        WHERE a.status='ACTIVE' AND a.fee_assignment_id>p_after
          AND (SELECT COUNT(*) FROM student_fees i
               WHERE i.fee_assignment_id=a.fee_assignment_id AND i.status='ACTIVE') > 1
        ORDER BY a.fee_assignment_id LIMIT p_limit
    ), amounts AS (
        SELECT a.*, i.installment_number, i.due_date,
               GREATEST(i.amount-COALESCE((SELECT SUM(p.fee_amount) FROM fee_payments p
                   WHERE p.student_fee_id=i.student_fee_id),0),0) AS remaining
        FROM plans a JOIN student_fees i ON i.fee_assignment_id=a.fee_assignment_id AND i.status='ACTIVE'
    ), ranked AS (
        SELECT amounts.*, ROW_NUMBER() OVER (PARTITION BY fee_assignment_id
            ORDER BY (remaining>0) DESC, due_date, installment_number) AS seq,
            COUNT(*) OVER (PARTITION BY fee_assignment_id) AS total_count,
            SUM(remaining=0) OVER (PARTITION BY fee_assignment_id) AS paid_count
        FROM amounts
    )
    SELECT fee_assignment_id AS assignmentId, student_id AS studentId, full_name AS studentName,
           structure_name AS planName, currency_code AS currencyCode, total_count AS installments,
           paid_count AS paidInstallments, remaining AS nextPrincipalAmount,
           CASE WHEN remaining>0 THEN due_date END AS nextDueDate
    FROM ranked WHERE seq=1 ORDER BY fee_assignment_id;
END$$

-- GET /api/v1/faculty-payroll/staff-bank-details?afterId=0&limit=50
-- Requires explicit payroll authorization. Cursor is the last returned facultyId.
-- Never expose raw account numbers or substitute employee names for account holders.
CREATE PROCEDURE sp_acct_staff_bank_details(
    IN p_college BIGINT, IN p_after BIGINT, IN p_limit INT
)
SQL SECURITY INVOKER
READS SQL DATA
BEGIN
    IF COALESCE(p_college,0) <= 0 OR COALESCE(p_after,-1) < 0
       OR COALESCE(p_limit,0) NOT BETWEEN 1 AND 200 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid college or page';
    END IF;
    SELECT f.faculty_id AS facultyId, f.faculty_code AS employeeId, f.faculty_name AS fullName,
           a.bank_name AS bankName, a.ifsc_code AS ifscCode,
           CASE WHEN TRIM(a.bank_account_no) REGEXP '^[0-9]{5,}$'
                THEN CONCAT('****',RIGHT(TRIM(a.bank_account_no),4))
                WHEN NULLIF(TRIM(a.bank_account_no),'') IS NOT NULL THEN '****'
           END AS maskedAccountNumber
    FROM faculty f
    JOIN payroll_salary_assignments a ON a.college_id=f.college_id AND a.faculty_id=f.faculty_id
        AND a.status='Active'
    WHERE f.college_id=p_college AND f.faculty_id>p_after AND f.status=1 AND f.deleted_at IS NULL
    ORDER BY f.faculty_id LIMIT p_limit;
END$$

DELIMITER ;
