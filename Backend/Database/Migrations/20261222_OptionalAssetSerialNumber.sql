-- Make asset serial_number optional so non-serialized items (benches, chairs,
-- desks, boards, almirahs) can be registered without fake serial numbers.
-- MySQL UNIQUE index continues to enforce uniqueness for all non-NULL serials.
-- Run once per tenant database after 20261215_CreateInventoryOperations.sql.
ALTER TABLE inventory_assets
    MODIFY serial_number VARCHAR(100) NULL;
