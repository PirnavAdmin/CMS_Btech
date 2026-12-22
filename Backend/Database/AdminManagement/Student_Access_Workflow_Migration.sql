-- Idempotent migration for Student Access Approval & Rejection Workflow
-- Preserves all existing student, admission, section, and roll allocation records.

CREATE TABLE IF NOT EXISTS student_access_approvals (
    student_access_approval_id BIGINT NOT NULL AUTO_INCREMENT,
    student_id BIGINT NOT NULL,
    college_id BIGINT NOT NULL,
    access_status VARCHAR(30) NOT NULL DEFAULT 'Pending',
    rejection_reason VARCHAR(500) NULL,
    resubmission_notes VARCHAR(500) NULL,
    resubmission_count INT NOT NULL DEFAULT 0,
    reviewed_by BIGINT NULL,
    reviewed_at DATETIME NULL,
    resubmitted_by BIGINT NULL,
    resubmitted_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (student_access_approval_id),
    UNIQUE KEY uq_student_access_approval_student (student_id),
    KEY ix_student_access_approval_college_status (college_id, access_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
