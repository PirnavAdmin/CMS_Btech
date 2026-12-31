-- CMS_BTECH Canteen college-level scope migration.
-- MariaDB 12.3 compatible. REVIEW and execute per tenant; this file is not run by the application.
-- NULL CampusId means college-level only when combined with the authenticated CollegeId.

START TRANSACTION;

-- Preflight: do not continue if a Canteen CampusId column is missing.
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('CanteenOutlets','CanteenStaffAssignments','CanteenCategories','CanteenMenuItems',
    'CanteenOrders','CanteenInventoryItems','CanteenSettings','CanteenSlots','CanteenPurchaseOrders',
    'CanteenSuppliers','CanteenWallets','CanteenWalletTopUpRequests','CanteenWalletTransactions',
    'CanteenStockRequests','CanteenFeedbackTickets','CanteenWarehouses')
  AND column_name = 'CampusId';

-- Existing rows are preserved. Existing campus-scoped rows retain their IDs.
ALTER TABLE `CanteenOutlets` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenStaffAssignments` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenCategories` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenMenuItems` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenOrders` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenInventoryItems` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenSettings` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenSlots` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenPurchaseOrders` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenSuppliers` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenWallets` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenWalletTopUpRequests` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenWalletTransactions` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenStockRequests` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenFeedbackTickets` MODIFY COLUMN `CampusId` BIGINT NULL;
ALTER TABLE `CanteenWarehouses` MODIFY COLUMN `CampusId` BIGINT NULL;

-- Normalize only the explicit legacy college marker. Never convert arbitrary campus IDs.
UPDATE `CanteenOutlets` SET `CampusId` = NULL WHERE `CampusId` = 0;
UPDATE `CanteenStaffAssignments` SET `CampusId` = NULL WHERE `CampusId` = 0;

-- Explicit college-level uniqueness for outlets. Existing campus uniqueness remains in place.
SET @has_college_code_index := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'CanteenOutlets'
    AND index_name = 'uq_canteen_outlet_college_code'
);
SET @sql := IF(@has_college_code_index = 0,
  'ALTER TABLE `CanteenOutlets` ADD UNIQUE KEY `uq_canteen_outlet_college_code` (`CollegeId`,`Code`,`CampusId`)',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Validation before commit: no outlet may have a campus from another college.
SELECT o.OutletId, o.CollegeId, o.CampusId
FROM `CanteenOutlets` o
LEFT JOIN `campuses` c ON c.campus_id = o.CampusId
WHERE o.CampusId IS NOT NULL AND (c.campus_id IS NULL OR c.college_id <> o.CollegeId);

COMMIT;

-- Post-migration checks (read-only).
SELECT COUNT(*) AS college_level_outlets FROM `CanteenOutlets` WHERE CampusId IS NULL;
SELECT COUNT(*) AS invalid_outlet_scopes
FROM `CanteenOutlets` o
LEFT JOIN `campuses` c ON c.campus_id = o.CampusId
WHERE o.CampusId IS NOT NULL AND (c.campus_id IS NULL OR c.college_id <> o.CollegeId);

-- Rollback strategy: restore NOT NULL only after all NULL rows have been assigned to a valid campus.
-- Do not run automatically: first validate and assign rows through the approved campus workflow.
