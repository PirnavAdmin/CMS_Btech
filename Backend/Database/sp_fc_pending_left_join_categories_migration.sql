-- Safe, idempotent migration for sp_fc_pending:
-- Uses LEFT JOIN fee_categories so an active student_fees installment is not hidden
-- if fee_structures.fee_category_id is missing or inactive.

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_fc_pending$$
CREATE PROCEDURE sp_fc_pending(
 IN p_college_id BIGINT,IN p_super_admin TINYINT,IN p_student_id BIGINT,IN p_academic_year_id BIGINT,
 IN p_course_id BIGINT,IN p_branch_id BIGINT,IN p_semester_id BIGINT,IN p_overdue_only TINYINT,
 IN p_search VARCHAR(150),IN p_due_from DATE,IN p_due_to DATE,IN p_offset INT,IN p_limit INT)
BEGIN
  DECLARE v_offset INT DEFAULT 0;
  DECLARE v_limit INT DEFAULT 50;

  SET v_offset = IFNULL(p_offset,0);
  IF v_offset < 0 THEN SET v_offset = 0; END IF;

  SET v_limit = IFNULL(p_limit,50);
  IF v_limit < 1 THEN SET v_limit = 50; END IF;
  IF v_limit > 500 THEN SET v_limit = 500; END IF;

  SELECT
    sf.student_fee_id StudentFeeId,
    s.student_id StudentId,
    s.student_code StudentCode,
    s.full_name StudentName,
    c.course_name CourseName,
    b.branch_name BranchName,
    fs.semester_id SemesterId,
    sf.fee_code FeeCode,
    COALESCE(fc.category_name, 'Academic') FeeCategory,
    sf.installment_number InstallmentNumber,
    fa.assigned_amount AssignedAmount,
    fa.concession_amount ConcessionAmount,
    sf.amount PayableAmount,
    COALESCE(paid.PaidAmount,0) PaidAmount,
    COALESCE(fine_pending.PendingFine,0) FinePending,
    GREATEST(sf.amount-COALESCE(paid.PaidAmount,0),0)
      + COALESCE(fine_pending.PendingFine,0) BalanceAmount,
    sf.due_date DueDate,
    (sf.due_date<CURDATE()) Overdue,
    GREATEST(DATEDIFF(CURDATE(),sf.due_date),0) DaysOverdue
  FROM student_fees sf
  JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
  JOIN students s ON s.student_id=fa.student_id
  JOIN fee_structures fs ON fs.fee_structure_id=fa.fee_structure_id
  LEFT JOIN fee_categories fc ON fc.fee_category_id=fs.fee_category_id
  LEFT JOIN courses c ON c.course_id=s.course_id
  LEFT JOIN branches b ON b.branch_id=s.branch_id
  LEFT JOIN (
    SELECT student_fee_id,SUM(fee_amount) PaidAmount
    FROM fee_payments
    GROUP BY student_fee_id
  ) paid ON paid.student_fee_id=sf.student_fee_id
  LEFT JOIN (
    SELECT
      f.student_fee_id,
      SUM(GREATEST(f.net_amount-COALESCE(fp.FinePaid,0),0)) PendingFine
    FROM fee_fines f
    LEFT JOIN (
      SELECT fine_id,SUM(fine_amount) FinePaid
      FROM fee_payments
      WHERE fine_id IS NOT NULL
      GROUP BY fine_id
    ) fp ON fp.fine_id=f.fine_id
    WHERE f.status='ACTIVE'
    GROUP BY f.student_fee_id
  ) fine_pending ON fine_pending.student_fee_id=sf.student_fee_id
  WHERE sf.status='ACTIVE'
    AND fa.status='ACTIVE'
    AND (p_super_admin=1 OR s.college_id=p_college_id)
    AND (p_student_id IS NULL OR s.student_id=p_student_id)
    AND (p_academic_year_id IS NULL OR s.academic_year_id=p_academic_year_id)
    AND (p_course_id IS NULL OR s.course_id=p_course_id)
    AND (p_branch_id IS NULL OR s.branch_id=p_branch_id)
    AND (p_semester_id IS NULL OR fs.semester_id=p_semester_id)
    AND (p_overdue_only=0 OR sf.due_date<CURDATE())
    AND (p_due_from IS NULL OR sf.due_date>=p_due_from)
    AND (p_due_to IS NULL OR sf.due_date<=p_due_to)
    AND (
      p_search IS NULL OR p_search='' OR
      s.student_code LIKE CONCAT('%',p_search,'%') OR
      s.full_name LIKE CONCAT('%',p_search,'%') OR
      sf.fee_code LIKE CONCAT('%',p_search,'%')
    )
    AND GREATEST(sf.amount-COALESCE(paid.PaidAmount,0),0)
        + COALESCE(fine_pending.PendingFine,0) > 0
  ORDER BY sf.due_date,s.full_name,s.student_id
  LIMIT v_offset,v_limit;

  SELECT COUNT(*)
  FROM student_fees sf
  JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
  JOIN students s ON s.student_id=fa.student_id
  JOIN fee_structures fs ON fs.fee_structure_id=fa.fee_structure_id
  LEFT JOIN (
    SELECT student_fee_id,SUM(fee_amount) PaidAmount
    FROM fee_payments
    GROUP BY student_fee_id
  ) paid ON paid.student_fee_id=sf.student_fee_id
  LEFT JOIN (
    SELECT
      f.student_fee_id,
      SUM(GREATEST(f.net_amount-COALESCE(fp.FinePaid,0),0)) PendingFine
    FROM fee_fines f
    LEFT JOIN (
      SELECT fine_id,SUM(fine_amount) FinePaid
      FROM fee_payments
      WHERE fine_id IS NOT NULL
      GROUP BY fine_id
    ) fp ON fp.fine_id=f.fine_id
    WHERE f.status='ACTIVE'
    GROUP BY f.student_fee_id
  ) fine_pending ON fine_pending.student_fee_id=sf.student_fee_id
  WHERE sf.status='ACTIVE'
    AND fa.status='ACTIVE'
    AND (p_super_admin=1 OR s.college_id=p_college_id)
    AND (p_student_id IS NULL OR s.student_id=p_student_id)
    AND (p_academic_year_id IS NULL OR s.academic_year_id=p_academic_year_id)
    AND (p_course_id IS NULL OR s.course_id=p_course_id)
    AND (p_branch_id IS NULL OR s.branch_id=p_branch_id)
    AND (p_semester_id IS NULL OR fs.semester_id=p_semester_id)
    AND (p_overdue_only=0 OR sf.due_date<CURDATE())
    AND (p_due_from IS NULL OR sf.due_date>=p_due_from)
    AND (p_due_to IS NULL OR sf.due_date<=p_due_to)
    AND (
      p_search IS NULL OR p_search='' OR
      s.student_code LIKE CONCAT('%',p_search,'%') OR
      s.full_name LIKE CONCAT('%',p_search,'%') OR
      sf.fee_code LIKE CONCAT('%',p_search,'%')
    )
    AND GREATEST(sf.amount-COALESCE(paid.PaidAmount,0),0)
        + COALESCE(fine_pending.PendingFine,0) > 0;
END$$

DELIMITER ;
