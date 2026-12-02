-- ============================================================================
-- Simplified Student Fee Reimbursement Migration
-- Database : cms_btech (MySQL 8.0.16+)
-- Notes    :
--   * Idempotent and safe to rerun (IF NOT EXISTS).
--   * Preserves all existing tables, columns, stored procedures, and records.
--   * Does NOT delete records or insert demo data.
--   * Compatible with MySQL generated column FK rules (ON DELETE RESTRICT / SET NULL only on non-generated columns).
--   * Do NOT execute automatically; review and run manually in MySQL Workbench.
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `student_fee_reimbursements` (
  `reimbursement_id` BIGINT NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT NOT NULL,
  `academic_year_id` BIGINT NOT NULL,
  `academic_year_label` VARCHAR(50) NOT NULL,
  `student_name` VARCHAR(200) NOT NULL,
  `hall_ticket_no` VARCHAR(100) NOT NULL,
  `entrance_exam` VARCHAR(80) NOT NULL,
  `uploaded_tuition_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `approved_reimbursement_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `reimbursement_reference_no` VARCHAR(120) NULL,
  `verification_status` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  `admission_id` BIGINT NULL,
  `student_id` BIGINT NULL,
  `fee_structure_id` BIGINT NULL,
  `plan_total_fee` DECIMAL(12,2) NULL,
  `plan_tuition_fee` DECIMAL(12,2) NULL,
  `tuition_fee_matches_plan` TINYINT(1) NULL,
  `government_received_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `government_receipt_ref` VARCHAR(150) NULL,
  `government_receipt_date` DATE NULL,
  `remarks` VARCHAR(500) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `active_guard` TINYINT GENERATED ALWAYS AS (CASE WHEN `is_active` = 1 THEN 1 ELSE NULL END) STORED,
  `created_by` BIGINT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_by` BIGINT NULL,
  `updated_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`reimbursement_id`),
  UNIQUE KEY `uq_sfr_college_year_exam_ht` (`college_id`, `academic_year_id`, `entrance_exam`, `hall_ticket_no`, `active_guard`),
  UNIQUE KEY `uq_sfr_college_year_ref` (`college_id`, `academic_year_id`, `reimbursement_reference_no`, `active_guard`),
  KEY `ix_sfr_lookup_ht` (`college_id`, `hall_ticket_no`, `is_active`),
  KEY `ix_sfr_admission_student` (`admission_id`, `student_id`),
  KEY `ix_sfr_year_status` (`college_id`, `academic_year_id`, `verification_status`),
  CONSTRAINT `fk_sfr_college` FOREIGN KEY (`college_id`) REFERENCES `colleges`(`college_id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_sfr_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academicyears`(`academic_year_id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_sfr_admission` FOREIGN KEY (`admission_id`) REFERENCES `studentadmissions`(`AdmissionId`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_sfr_student` FOREIGN KEY (`student_id`) REFERENCES `students`(`student_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_sfr_fee_structure` FOREIGN KEY (`fee_structure_id`) REFERENCES `fee_structures`(`fee_structure_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ck_sfr_amounts` CHECK (
    `uploaded_tuition_fee` >= 0
    AND `approved_reimbursement_amount` >= 0
    AND `government_received_amount` >= 0
    AND `approved_reimbursement_amount` <= `uploaded_tuition_fee`
    AND `government_received_amount` <= `approved_reimbursement_amount`
  ),
  CONSTRAINT `ck_sfr_status` CHECK (`verification_status` IN ('PENDING', 'VERIFIED', 'APPROVED', 'REJECTED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
