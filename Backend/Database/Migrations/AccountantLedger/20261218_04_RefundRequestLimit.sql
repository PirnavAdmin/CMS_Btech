-- Informational only. Creation rechecks outstanding requests under a payment lock.
DROP PROCEDURE IF EXISTS sp_fee_refund_request_limit;
DELIMITER $$
CREATE PROCEDURE sp_fee_refund_request_limit(IN p_college_id BIGINT, IN p_payment_id BIGINT)
SQL SECURITY INVOKER
BEGIN
  SELECT p.payment_id PaymentId, p.total_amount OriginalPaymentAmount,
         COALESCE(SUM(r.requested_amount),0) OpenRequestedAmount
  FROM fee_payments p
  JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
  JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
  JOIN students s ON s.student_id=fa.student_id AND s.college_id=p_college_id
  LEFT JOIN fee_refund_requests r ON r.college_id=p_college_id AND r.payment_id=p.payment_id
    AND r.status IN ('REQUESTED','UNDER_REVIEW','APPROVED')
  WHERE p.payment_id=p_payment_id
  GROUP BY p.payment_id,p.total_amount;
END$$
DELIMITER ;
