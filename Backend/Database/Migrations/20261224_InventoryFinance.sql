CREATE TABLE IF NOT EXISTS inventory_supplier_invoices (
    invoice_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, vendor_id BIGINT NOT NULL,
    purchase_order_id BIGINT NOT NULL, invoice_number VARCHAR(80) NOT NULL, invoice_date DATE NOT NULL,
    total DECIMAL(18,2) NOT NULL, paid DECIMAL(18,2) NOT NULL DEFAULT 0,
    status ENUM('PENDING','VERIFIED','REJECTED','PARTIALLY_PAID','PAID') NOT NULL DEFAULT 'PENDING',
    created_by BIGINT NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    decided_by BIGINT, decided_at DATETIME(6), notes VARCHAR(500),
    UNIQUE (college_id,campus_id,invoice_id),
    UNIQUE (college_id,vendor_id,invoice_number),
    FOREIGN KEY (college_id,campus_id,purchase_order_id)
        REFERENCES inventory_purchase_orders(college_id,campus_id,purchase_order_id),
    CHECK (total > 0 AND paid BETWEEN 0 AND total)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inventory_invoice_receipts (
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, invoice_id BIGINT NOT NULL, receipt_id BIGINT NOT NULL,
    PRIMARY KEY (college_id,campus_id,invoice_id,receipt_id),
    FOREIGN KEY (college_id,campus_id,invoice_id)
        REFERENCES inventory_supplier_invoices(college_id,campus_id,invoice_id),
    FOREIGN KEY (college_id,campus_id,receipt_id)
        REFERENCES inventory_goods_receipts(college_id,campus_id,receipt_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inventory_payment_requests (
    payment_request_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, invoice_id BIGINT NOT NULL,
    amount DECIMAL(18,2) NOT NULL, payment_date DATE NOT NULL, method VARCHAR(40) NOT NULL, payment_reference VARCHAR(120),
    status ENUM('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING',
    created_by BIGINT NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    decided_by BIGINT, decided_at DATETIME(6), notes VARCHAR(500),
    INDEX (college_id,campus_id,status,payment_request_id),
    FOREIGN KEY (college_id,campus_id,invoice_id)
        REFERENCES inventory_supplier_invoices(college_id,campus_id,invoice_id),
    CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
