-- College-scoped staff claim and advance request tracking only.
-- No approval, repayment, payroll deduction, accounting or settlement workflow is defined here.

CREATE TABLE IF NOT EXISTS staff_finance_requests (
    request_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    employee_profile_id BIGINT NOT NULL,
    request_type VARCHAR(12) NOT NULL,
    request_code VARCHAR(40) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'REQUESTED',
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (request_id),
    UNIQUE KEY uq_staff_finance_request_college_code (college_id, request_code),
    UNIQUE KEY uq_staff_finance_request_college_id (college_id, request_id),
    KEY ix_staff_finance_request_college_type_date (college_id, request_type, created_at, request_id),
    KEY ix_staff_finance_request_employee (college_id, employee_profile_id),
    CONSTRAINT fk_staff_finance_request_college FOREIGN KEY (college_id) REFERENCES colleges (college_id),
    CONSTRAINT fk_staff_finance_request_employee FOREIGN KEY (employee_profile_id) REFERENCES employee_profiles (employee_profile_id),
    CONSTRAINT chk_staff_finance_request_college CHECK (college_id > 0),
    CONSTRAINT chk_staff_finance_request_type CHECK (request_type IN ('CLAIM', 'ADVANCE')),
    CONSTRAINT chk_staff_finance_request_amount CHECK (amount > 0),
    CONSTRAINT chk_staff_finance_request_status CHECK (status = 'REQUESTED')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS staff_finance_request_document_metadata (
    document_metadata_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    request_id BIGINT NOT NULL,
    label VARCHAR(150) NOT NULL,
    document_type VARCHAR(80) NULL,
    reference_code VARCHAR(200) NULL,
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (document_metadata_id),
    KEY ix_staff_finance_document_college_request (college_id, request_id, document_metadata_id),
    CONSTRAINT fk_staff_finance_document_request FOREIGN KEY (college_id, request_id)
        REFERENCES staff_finance_requests (college_id, request_id),
    CONSTRAINT chk_staff_finance_document_college CHECK (college_id > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS staff_finance_request_history (
    history_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    request_id BIGINT NOT NULL,
    from_status VARCHAR(24) NULL,
    to_status VARCHAR(24) NOT NULL,
    action VARCHAR(24) NOT NULL,
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (history_id),
    KEY ix_staff_finance_history_college_request (college_id, request_id, history_id),
    CONSTRAINT fk_staff_finance_history_request FOREIGN KEY (college_id, request_id)
        REFERENCES staff_finance_requests (college_id, request_id),
    CONSTRAINT chk_staff_finance_history_college CHECK (college_id > 0),
    CONSTRAINT chk_staff_finance_history_initial CHECK (from_status IS NULL AND to_status = 'REQUESTED' AND action = 'CREATED')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
