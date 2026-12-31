-- Idempotent repair for 20261222_InventoryWorkflows.sql columns on inventory_asset_assignments & inventory_maintenance_requests
SET @db := DATABASE();

SET @has_ack_at := (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = @db AND table_name = 'inventory_asset_assignments' AND column_name = 'acknowledged_at'
);
SET @has_iaa := (
    SELECT COUNT(*) FROM information_schema.tables
    WHERE table_schema = @db AND table_name = 'inventory_asset_assignments'
);
SET @sql1 := IF(@has_iaa = 1 AND @has_ack_at = 0,
    'ALTER TABLE inventory_asset_assignments ADD COLUMN acknowledged_at DATETIME(6) NULL, ADD COLUMN acknowledged_by BIGINT NULL',
    'SELECT 1');
PREPARE stmt1 FROM @sql1; EXECUTE stmt1; DEALLOCATE PREPARE stmt1;

SET @has_imr := (
    SELECT COUNT(*) FROM information_schema.tables
    WHERE table_schema = @db AND table_name = 'inventory_maintenance_requests'
);
SET @has_assign_col := (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = @db AND table_name = 'inventory_maintenance_requests' AND column_name = 'assignment_id'
);
SET @sql2 := IF(@has_imr = 1 AND @has_assign_col = 0,
    'ALTER TABLE inventory_maintenance_requests ADD COLUMN assignment_id BIGINT NULL',
    'SELECT 1');
PREPARE stmt2 FROM @sql2; EXECUTE stmt2; DEALLOCATE PREPARE stmt2;
