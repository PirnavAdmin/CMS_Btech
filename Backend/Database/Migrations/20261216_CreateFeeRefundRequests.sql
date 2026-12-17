-- Run manually against each intended tenant database after review.
-- This migration adds request/audit persistence only. It does not alter fee payments,
-- receipts, student balances, or create approval/settlement/reversal workflows.

CREATE TABLE IF NOT EXISTS fee_refund_requests (
    refund_request_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    refund_request_code VARCHAR(80) NOT NULL,
    payment_id BIGINT NOT NULL,
    requested_amount DECIMAL(12,2) NOT NULL,
    reason VARCHAR(500) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'REQUESTED',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NOT NULL,
    updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    PRIMARY KEY (refund_request_id),
    UNIQUE KEY uq_fee_refund_request_college_code (college_id, refund_request_code),
    UNIQUE KEY uq_fee_refund_request_college_id (college_id, refund_request_id),
    KEY ix_fee_refund_request_college_status_date (college_id, status, created_at, refund_request_id),
    KEY ix_fee_refund_request_college_payment (college_id, payment_id, refund_request_id),
    CONSTRAINT fk_fee_refund_request_payment FOREIGN KEY (payment_id)
        REFERENCES fee_payments (payment_id),
    CONSTRAINT chk_fee_refund_request_college CHECK (college_id > 0),
    CONSTRAINT chk_fee_refund_request_amount CHECK (requested_amount > 0),
    CONSTRAINT chk_fee_refund_request_status CHECK
        (status IN ('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS fee_refund_request_history (
    refund_request_history_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    refund_request_id BIGINT NOT NULL,
    from_status VARCHAR(24) NULL,
    to_status VARCHAR(24) NOT NULL,
    action VARCHAR(40) NOT NULL,
    note VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NOT NULL,
    PRIMARY KEY (refund_request_history_id),
    KEY ix_fee_refund_history_college_request (college_id, refund_request_id, refund_request_history_id),
    CONSTRAINT fk_fee_refund_history_request FOREIGN KEY (college_id, refund_request_id)
        REFERENCES fee_refund_requests (college_id, refund_request_id),
    CONSTRAINT chk_fee_refund_history_college CHECK (college_id > 0),
    CONSTRAINT chk_fee_refund_history_to_status CHECK
        (to_status IN ('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
