-- Idempotency/audit marker for the one-time college-to-campus assignment.
-- Run once in every college tenant database. No existing business rows are deleted.
CREATE TABLE IF NOT EXISTS campus_existing_data_assignments (
    assignment_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NOT NULL,
    assigned_by BIGINT NOT NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    rows_assigned BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (assignment_id),
    UNIQUE KEY uq_campus_existing_data_assignment_college (college_id),
    KEY ix_campus_existing_data_assignment_campus (college_id, campus_id)
);
