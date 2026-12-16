-- Apply after 20261215_CreateInventoryManagement.sql in the same tenant database.
CREATE TABLE IF NOT EXISTS inventory_vendors (
    vendor_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL,
    code VARCHAR(40) NOT NULL, name VARCHAR(150) NOT NULL,
    contact_name VARCHAR(120) NULL, phone VARCHAR(35) NULL, email VARCHAR(254) NULL, gstin VARCHAR(15) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1, created_by BIGINT NOT NULL,
    UNIQUE KEY uq_inv_vendor_scope_id (college_id,campus_id,vendor_id),
    UNIQUE KEY uq_inv_vendor_code (college_id,campus_id,code),
    CHECK (is_active IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_assets (
    asset_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL,
    item_id BIGINT NOT NULL, location_id BIGINT NOT NULL,
    asset_tag VARCHAR(60) NOT NULL, serial_number VARCHAR(100) NOT NULL,
    warranty_until DATE NULL, condition_code VARCHAR(20) NOT NULL,
    asset_status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE', created_by BIGINT NOT NULL,
    UNIQUE KEY uq_inv_asset_scope_id (college_id,campus_id,asset_id),
    UNIQUE KEY uq_inv_asset_tag (college_id,campus_id,asset_tag),
    UNIQUE KEY uq_inv_asset_serial (college_id,campus_id,serial_number),
    CONSTRAINT fk_inv_asset_item FOREIGN KEY (college_id,campus_id,item_id)
        REFERENCES inventory_items (college_id,campus_id,item_id),
    CONSTRAINT fk_inv_asset_location FOREIGN KEY (college_id,campus_id,location_id)
        REFERENCES inventory_locations (college_id,campus_id,location_id),
    CHECK (condition_code IN ('GOOD','FAIR','NEEDS_SERVICE','DAMAGED')),
    CHECK (asset_status IN ('AVAILABLE','ASSIGNED','MAINTENANCE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_asset_assignments (
    assignment_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, asset_id BIGINT NOT NULL,
    assigned_to VARCHAR(150) NOT NULL, responsible_person VARCHAR(150) NOT NULL,
    handover_condition VARCHAR(20) NOT NULL, notes VARCHAR(300) NULL,
    assigned_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)), assigned_by BIGINT NOT NULL,
    returned_at DATETIME(6) NULL, returned_by BIGINT NULL,
    return_condition VARCHAR(20) NULL, return_notes VARCHAR(300) NULL,
    active_asset_id BIGINT GENERATED ALWAYS AS (IF(returned_at IS NULL,asset_id,NULL)) STORED,
    UNIQUE KEY uq_inv_active_assignment (college_id,campus_id,active_asset_id),
    KEY ix_inv_assignment_scope (college_id,campus_id,assignment_id),
    CONSTRAINT fk_inv_assignment_asset FOREIGN KEY (college_id,campus_id,asset_id)
        REFERENCES inventory_assets (college_id,campus_id,asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_maintenance_requests (
    maintenance_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, asset_id BIGINT NOT NULL,
    title VARCHAR(150) NOT NULL, description VARCHAR(600) NULL, priority VARCHAR(12) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN', service_provider VARCHAR(150) NULL,
    final_cost DECIMAL(18,2) NULL, resolution VARCHAR(600) NULL,
    reported_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)), reported_by BIGINT NOT NULL,
    closed_at DATETIME(6) NULL, closed_by BIGINT NULL,
    open_asset_id BIGINT GENERATED ALWAYS AS (IF(closed_at IS NULL,asset_id,NULL)) STORED,
    UNIQUE KEY uq_inv_open_maintenance (college_id,campus_id,open_asset_id),
    KEY ix_inv_maintenance_scope (college_id,campus_id,maintenance_id),
    CONSTRAINT fk_inv_maintenance_asset FOREIGN KEY (college_id,campus_id,asset_id)
        REFERENCES inventory_assets (college_id,campus_id,asset_id),
    CHECK (status IN ('OPEN','IN_PROGRESS','COMPLETED','CANCELLED')),
    CHECK (final_cost IS NULL OR final_cost >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_purchase_requests (
    purchase_request_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, request_number VARCHAR(50) NOT NULL,
    purpose VARCHAR(500) NOT NULL, department VARCHAR(150) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    requested_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)), requested_by BIGINT NOT NULL,
    decided_at DATETIME(6) NULL, decided_by BIGINT NULL, decision_notes VARCHAR(300) NULL,
    UNIQUE KEY uq_inv_pr_scope_id (college_id,campus_id,purchase_request_id),
    UNIQUE KEY uq_inv_pr_number (college_id,campus_id,request_number),
    CHECK (status IN ('PENDING','APPROVED','REJECTED','ORDERED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_purchase_request_lines (
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, purchase_request_id BIGINT NOT NULL, item_id BIGINT NOT NULL,
    quantity DECIMAL(18,3) NOT NULL, unit_price DECIMAL(18,2) NOT NULL,
    PRIMARY KEY (college_id,campus_id,purchase_request_id,item_id),
    CONSTRAINT fk_inv_pr_line_header FOREIGN KEY (college_id,campus_id,purchase_request_id)
        REFERENCES inventory_purchase_requests (college_id,campus_id,purchase_request_id),
    CONSTRAINT fk_inv_pr_line_item FOREIGN KEY (college_id,campus_id,item_id)
        REFERENCES inventory_items (college_id,campus_id,item_id),
    CHECK (quantity > 0 AND unit_price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_purchase_orders (
    purchase_order_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, purchase_request_id BIGINT NOT NULL, vendor_id BIGINT NOT NULL,
    order_number VARCHAR(50) NOT NULL, expected_date DATE NULL,
    subtotal DECIMAL(18,2) NOT NULL, gst_rate DECIMAL(5,2) NOT NULL, total_amount DECIMAL(18,2) NOT NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'ORDERED',
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)), created_by BIGINT NOT NULL,
    UNIQUE KEY uq_inv_po_scope_id (college_id,campus_id,purchase_order_id),
    UNIQUE KEY uq_inv_po_request (college_id,campus_id,purchase_request_id),
    UNIQUE KEY uq_inv_po_number (college_id,campus_id,order_number),
    CONSTRAINT fk_inv_po_request FOREIGN KEY (college_id,campus_id,purchase_request_id)
        REFERENCES inventory_purchase_requests (college_id,campus_id,purchase_request_id),
    CONSTRAINT fk_inv_po_vendor FOREIGN KEY (college_id,campus_id,vendor_id)
        REFERENCES inventory_vendors (college_id,campus_id,vendor_id),
    CHECK (status IN ('ORDERED','PARTIALLY_RECEIVED','RECEIVED')),
    CHECK (subtotal >= 0 AND total_amount >= subtotal AND gst_rate BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_goods_receipts (
    receipt_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, purchase_order_id BIGINT NOT NULL, location_id BIGINT NOT NULL,
    request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reference_number VARCHAR(80) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)), created_by BIGINT NOT NULL,
    UNIQUE KEY uq_inv_gr_scope_id (college_id,campus_id,receipt_id),
    UNIQUE KEY uq_inv_gr_request (college_id,campus_id,request_id),
    KEY ix_inv_gr_order (college_id,campus_id,purchase_order_id,receipt_id),
    CONSTRAINT fk_inv_gr_order FOREIGN KEY (college_id,campus_id,purchase_order_id)
        REFERENCES inventory_purchase_orders (college_id,campus_id,purchase_order_id),
    CONSTRAINT fk_inv_gr_location FOREIGN KEY (college_id,campus_id,location_id)
        REFERENCES inventory_locations (college_id,campus_id,location_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_goods_receipt_lines (
    college_id BIGINT NOT NULL, campus_id BIGINT NOT NULL, receipt_id BIGINT NOT NULL, item_id BIGINT NOT NULL,
    accepted_qty DECIMAL(18,3) NOT NULL, damaged_qty DECIMAL(18,3) NOT NULL,
    PRIMARY KEY (college_id,campus_id,receipt_id,item_id),
    CONSTRAINT fk_inv_gr_line_receipt FOREIGN KEY (college_id,campus_id,receipt_id)
        REFERENCES inventory_goods_receipts (college_id,campus_id,receipt_id),
    CONSTRAINT fk_inv_gr_line_item FOREIGN KEY (college_id,campus_id,item_id)
        REFERENCES inventory_items (college_id,campus_id,item_id),
    CHECK (accepted_qty >= 0 AND damaged_qty >= 0 AND accepted_qty + damaged_qty > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
