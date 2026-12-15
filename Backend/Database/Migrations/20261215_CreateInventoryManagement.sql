-- Run on each tenant database used by the Inventory API.
-- campus_id 0 represents the college-wide scope when campus workspaces are disabled.

CREATE TABLE IF NOT EXISTS inventory_categories (
    category_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NOT NULL DEFAULT 0,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    created_by BIGINT NULL,
    PRIMARY KEY (category_id),
    UNIQUE KEY uq_inv_category_id (college_id, campus_id, category_id),
    UNIQUE KEY uq_inv_category_code (college_id, campus_id, code),
    CHECK (college_id > 0 AND campus_id >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_locations (
    location_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NOT NULL DEFAULT 0,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    created_by BIGINT NULL,
    PRIMARY KEY (location_id),
    UNIQUE KEY uq_inv_location_id (college_id, campus_id, location_id),
    UNIQUE KEY uq_inv_location_code (college_id, campus_id, code),
    CHECK (college_id > 0 AND campus_id >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_items (
    item_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NOT NULL DEFAULT 0,
    item_code VARCHAR(40) NOT NULL,
    name VARCHAR(150) NOT NULL,
    item_type VARCHAR(20) NOT NULL,
    category_id BIGINT NOT NULL,
    unit VARCHAR(30) NOT NULL,
    reorder_level DECIMAL(18,3) NOT NULL DEFAULT 0,
    description VARCHAR(500) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    created_by BIGINT NULL,
    updated_at DATETIME(6) NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP(6),
    updated_by BIGINT NULL,
    PRIMARY KEY (item_id),
    UNIQUE KEY uq_inv_item_id (college_id, campus_id, item_id),
    UNIQUE KEY uq_inv_item_code (college_id, campus_id, item_code),
    KEY ix_inv_items_category (college_id, campus_id, category_id),
    KEY ix_inv_items_status (college_id, campus_id, is_active, item_id),
    CONSTRAINT fk_inv_item_category FOREIGN KEY (college_id, campus_id, category_id)
        REFERENCES inventory_categories (college_id, campus_id, category_id),
    CHECK (item_type IN ('ASSET', 'CONSUMABLE')),
    CHECK (reorder_level >= 0),
    CHECK (is_active IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_stock_balances (
    college_id BIGINT NOT NULL,
    campus_id BIGINT NOT NULL DEFAULT 0,
    item_id BIGINT NOT NULL,
    location_id BIGINT NOT NULL,
    quantity DECIMAL(18,3) NOT NULL DEFAULT 0,
    PRIMARY KEY (college_id, campus_id, item_id, location_id),
    KEY ix_inv_balance_location (college_id, campus_id, location_id, item_id),
    CONSTRAINT fk_inv_balance_item FOREIGN KEY (college_id, campus_id, item_id)
        REFERENCES inventory_items (college_id, campus_id, item_id),
    CONSTRAINT fk_inv_balance_location FOREIGN KEY (college_id, campus_id, location_id)
        REFERENCES inventory_locations (college_id, campus_id, location_id),
    CHECK (quantity >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_stock_movements (
    movement_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NOT NULL DEFAULT 0,
    item_id BIGINT NOT NULL,
    request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    movement_type VARCHAR(20) NOT NULL,
    quantity DECIMAL(18,3) NOT NULL,
    from_location_id BIGINT NULL,
    to_location_id BIGINT NULL,
    reference_number VARCHAR(80) NULL,
    remarks VARCHAR(300) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    created_by BIGINT NOT NULL,
    PRIMARY KEY (movement_id),
    UNIQUE KEY uq_inv_movement_request (college_id, campus_id, request_id),
    KEY ix_inv_movement_item (college_id, campus_id, item_id, movement_id),
    KEY ix_inv_movement_from (college_id, campus_id, from_location_id, movement_id),
    KEY ix_inv_movement_to (college_id, campus_id, to_location_id, movement_id),
    KEY ix_inv_movement_date (college_id, campus_id, created_at, movement_id),
    CONSTRAINT fk_inv_movement_item FOREIGN KEY (college_id, campus_id, item_id)
        REFERENCES inventory_items (college_id, campus_id, item_id),
    CONSTRAINT fk_inv_movement_from FOREIGN KEY (college_id, campus_id, from_location_id)
        REFERENCES inventory_locations (college_id, campus_id, location_id),
    CONSTRAINT fk_inv_movement_to FOREIGN KEY (college_id, campus_id, to_location_id)
        REFERENCES inventory_locations (college_id, campus_id, location_id),
    CHECK (quantity > 0),
    CHECK (
        (movement_type IN ('RECEIVE', 'RETURN') AND from_location_id IS NULL AND to_location_id IS NOT NULL)
        OR (movement_type = 'ISSUE' AND from_location_id IS NOT NULL AND to_location_id IS NULL)
        OR (movement_type = 'TRANSFER' AND from_location_id IS NOT NULL AND to_location_id IS NOT NULL AND from_location_id <> to_location_id)
        OR (movement_type = 'ADJUSTMENT' AND remarks IS NOT NULL AND CHAR_LENGTH(TRIM(remarks)) > 0 AND
            ((from_location_id IS NULL AND to_location_id IS NOT NULL)
             OR (from_location_id IS NOT NULL AND to_location_id IS NULL)))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
