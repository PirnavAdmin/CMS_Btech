-- Accountant vendor directory and expense request tracking.
-- Expense requests are records only: they do not create payables, journal entries,
-- approvals, settlements, payments, tax calculations, or document files.

CREATE TABLE IF NOT EXISTS finance_vendors (
    vendor_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    vendor_code VARCHAR(40) NOT NULL,
    vendor_name VARCHAR(200) NOT NULL,
    contact_name VARCHAR(150) NULL,
    email VARCHAR(254) NULL,
    phone VARCHAR(40) NULL,
    address VARCHAR(500) NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE',
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (vendor_id),
    UNIQUE KEY uq_finance_vendor_college_code (college_id, vendor_code),
    UNIQUE KEY uq_finance_vendor_college_id (college_id, vendor_id),
    KEY ix_finance_vendor_college_status_name (college_id, status, vendor_name),
    CONSTRAINT fk_finance_vendor_college FOREIGN KEY (college_id)
        REFERENCES colleges (college_id),
    CONSTRAINT chk_finance_vendor_college CHECK (college_id > 0),
    CONSTRAINT chk_finance_vendor_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS expense_requests (
    expense_request_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    request_code VARCHAR(40) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    vendor_id BIGINT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'REQUESTED',
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (expense_request_id),
    UNIQUE KEY uq_expense_request_college_code (college_id, request_code),
    UNIQUE KEY uq_expense_request_college_id (college_id, expense_request_id),
    KEY ix_expense_request_college_status_date (college_id, status, created_at, expense_request_id),
    KEY ix_expense_request_college_vendor (college_id, vendor_id),
    CONSTRAINT fk_expense_request_college FOREIGN KEY (college_id)
        REFERENCES colleges (college_id),
    CONSTRAINT fk_expense_request_vendor FOREIGN KEY (college_id, vendor_id)
        REFERENCES finance_vendors (college_id, vendor_id),
    CONSTRAINT chk_expense_request_college CHECK (college_id > 0),
    CONSTRAINT chk_expense_request_amount CHECK (amount > 0),
    CONSTRAINT chk_expense_request_status CHECK (status = 'REQUESTED')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS expense_request_document_metadata (
    document_metadata_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    expense_request_id BIGINT NOT NULL,
    label VARCHAR(150) NOT NULL,
    document_type VARCHAR(80) NULL,
    reference_code VARCHAR(200) NULL,
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (document_metadata_id),
    KEY ix_expense_document_college_request (college_id, expense_request_id, document_metadata_id),
    CONSTRAINT fk_expense_document_request FOREIGN KEY (college_id, expense_request_id)
        REFERENCES expense_requests (college_id, expense_request_id),
    CONSTRAINT chk_expense_document_college CHECK (college_id > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS expense_request_history (
    history_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    expense_request_id BIGINT NOT NULL,
    from_status VARCHAR(24) NULL,
    to_status VARCHAR(24) NOT NULL,
    action VARCHAR(24) NOT NULL,
    note VARCHAR(500) NULL,
    created_by BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (history_id),
    KEY ix_expense_history_college_request (college_id, expense_request_id, history_id),
    CONSTRAINT fk_expense_history_request FOREIGN KEY (college_id, expense_request_id)
        REFERENCES expense_requests (college_id, expense_request_id),
    CONSTRAINT chk_expense_history_college CHECK (college_id > 0),
    CONSTRAINT chk_expense_history_state CHECK (to_status = 'REQUESTED' AND action = 'CREATED')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
