-- CMS_BTECH CANTEEN: fixed tenant migration (2026-12-29).
-- Applies to the SELECTED COLLEGE TENANT DATABASE only; never master.
-- Fixes three missing CollegeId inserts; verifies campus/outlet/supplier membership;
-- seeds college-scoped Canteen roles and read-only permissions; checks schema shape.
-- For existing tenant databases, run the EXPLICIT --sync-tenant-schemas command.
-- For new tenants, see separately supplied TenantProvisioningService.cs patch.
-- NOT verified by execution on a MariaDB server: first test on a disposable tenant copy.
-- Stored procedure definitions replace only sp_Canteen_*; no unrelated tables are dropped.
-- CHECK: CREATE TABLE IF NOT EXISTS does not reconcile an older incompatible schema.

-- CMS_BTECH: Canteen schema and stored procedures, extracted from uploaded CMS_Inter backend.
-- IMPORTANT: Run ONLY against a BTech college TENANT database, never cms_btech_master.
-- BTech dump dated 29 Dec 2026 has users(user_id BIGINT), colleges(college_id BIGINT), campuses(campus_id BIGINT).
-- Adapted canteen FK references to users(user_id), user identity columns to BIGINT.
-- Intentional: Inter demo data and Inter-specific Roles/RolePermissions seeds are EXCLUDED.
-- Review before execution; no CREATE DATABASE, USE, DROP TABLE, or data replacements.
-- Backend BTech tenant/claims/EF layer must be adapted separately before enabling endpoints.
-- Do not deploy in production until dry-run on a disposable BTech tenant database.

-- ==============================================================================
-- 01_Canteen_Schema_And_SPs.sql
-- Canteen Management Tables and Stored Procedures (roles in separate BTech script)
-- Target Database: BTech college TENANT database (never master)
-- ==============================================================================

-- Preflight: reject cms_btech_master or databases missing BTech tenant tables.
DROP PROCEDURE IF EXISTS `sp_Canteen_TenantGuard_20261229`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_TenantGuard_20261229`()
BEGIN
    DECLARE v_tables INT DEFAULT 0;
    IF DATABASE() IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen migration requires a selected TENANT database';
    END IF;
    SELECT COUNT(*) INTO v_tables
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants';
    IF v_tables > 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen migration refuses master database';
    END IF;
    SELECT COUNT(*) INTO v_tables
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN ('colleges', 'campuses', 'users', 'user_roles', 'roles', 'role_permissions', 'permission_modules');
    IF v_tables <> 7 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen migration needs BTech tenant core tables';
    END IF;
END $$
DELIMITER ;
CALL `sp_Canteen_TenantGuard_20261229`();
DROP PROCEDURE IF EXISTS `sp_Canteen_TenantGuard_20261229`;

-- ------------------------------------------------------------------------------
-- PART 1: CANTEEN CORE TABLES (All prefixed with Canteen* to avoid collisions)
-- ------------------------------------------------------------------------------

-- 1. CanteenOutlets
CREATE TABLE IF NOT EXISTS `CanteenOutlets` (
    `OutletId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `Code` VARCHAR(20) NOT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Location` VARCHAR(200) NULL,
    `OpenTime` VARCHAR(10) NOT NULL DEFAULT '08:00',
    `CloseTime` VARCHAR(10) NOT NULL DEFAULT '16:30',
    `FssaiLicenseNo` VARCHAR(50) NULL,
    `FssaiValidTill` DATE NULL,
    `ContactNumber` VARCHAR(20) NULL,
    `Status` VARCHAR(20) NOT NULL DEFAULT 'Active',
    `IsOrderAcceptanceEnabled` TINYINT(1) NOT NULL DEFAULT 1,
    `WorkingDays` TEXT NULL,
    `AdminContactJson` TEXT NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_outlet_campus_code` (`CampusId`, `Code`),
    INDEX `idx_canteen_outlets_tenant` (`CollegeId`, `CampusId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. CanteenOutletSettings
CREATE TABLE IF NOT EXISTS `CanteenOutletSettings` (
    `SettingId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `OutletId` INT NOT NULL,
    `AutoExpireUnpaidMinutes` INT NOT NULL DEFAULT 10,
    `PickupHoldMinutes` INT NOT NULL DEFAULT 30,
    `CancellationPolicy` VARCHAR(50) NOT NULL DEFAULT 'UntilAccepted',
    `AllowUpi` TINYINT(1) NOT NULL DEFAULT 1,
    `AllowCards` TINYINT(1) NOT NULL DEFAULT 1,
    `AllowWallet` TINYINT(1) NOT NULL DEFAULT 1,
    `AllowCash` TINYINT(1) NOT NULL DEFAULT 1,
    `UpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_outlet_settings` (`OutletId`),
    CONSTRAINT `fk_canteen_outlet_settings` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. CanteenStaffAssignments (Links CMS Users to Canteen Outlets)
CREATE TABLE IF NOT EXISTS `CanteenStaffAssignments` (
    `AssignmentId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `UserId` BIGINT NOT NULL,
    `OutletId` INT NOT NULL,
    `Role` VARCHAR(50) NOT NULL DEFAULT 'Cashier',
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `AssignedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_canteen_staff_user` (`UserId`),
    INDEX `idx_canteen_staff_outlet` (`OutletId`),
    INDEX `idx_canteen_staff_tenant` (`CollegeId`, `CampusId`),
    CONSTRAINT `fk_canteen_staff_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`user_id`) ON DELETE CASCADE,
    CONSTRAINT `fk_canteen_staff_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. CanteenCategories
CREATE TABLE IF NOT EXISTS `CanteenCategories` (
    `CategoryId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Description` TEXT NULL,
    `DisplayOrder` INT NOT NULL DEFAULT 1,
    `Status` VARCHAR(20) NOT NULL DEFAULT 'Active',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_campus_cat_name` (`CampusId`, `Name`),
    INDEX `idx_canteen_cat_tenant` (`CollegeId`, `CampusId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. CanteenMenuItems
CREATE TABLE IF NOT EXISTS `CanteenMenuItems` (
    `MenuItemId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NOT NULL,
    `CategoryId` INT NOT NULL,
    `Code` VARCHAR(30) NOT NULL,
    `Name` VARCHAR(150) NOT NULL,
    `Description` TEXT NULL,
    `FoodType` VARCHAR(20) NOT NULL DEFAULT 'Veg',
    `Price` DECIMAL(10,2) NOT NULL,
    `DiscountPercent` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    `DailyCapacity` INT NOT NULL DEFAULT 100,
    `RemainingCapacity` INT NOT NULL DEFAULT 100,
    `ExtraCapacityToday` INT NOT NULL DEFAULT 0,
    `LastResetDate` DATE NULL,
    `Availability` VARCHAR(20) NOT NULL DEFAULT 'Available',
    `Status` VARCHAR(20) NOT NULL DEFAULT 'Active',
    `PublicationStatus` VARCHAR(20) NOT NULL DEFAULT 'Published',
    `ServingSize` VARCHAR(50) NULL,
    `Calories` VARCHAR(50) NULL,
    `ImageUrl` LONGTEXT NULL,
    `AllergensJson` TEXT NULL,
    `WorkingDaysJson` TEXT NULL,
    `StartTime` VARCHAR(10) NULL,
    `EndTime` VARCHAR(10) NULL,
    `HistoricalOrderCount` INT NOT NULL DEFAULT 0,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_campus_menu_code` (`CampusId`, `Code`),
    INDEX `idx_canteen_menu_tenant` (`CollegeId`, `CampusId`),
    CONSTRAINT `fk_canteen_menu_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`),
    CONSTRAINT `fk_canteen_menu_category` FOREIGN KEY (`CategoryId`) REFERENCES `CanteenCategories` (`CategoryId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. CanteenMenuItemVariants & CanteenMenuItemAddons
CREATE TABLE IF NOT EXISTS `CanteenMenuItemVariants` (
    `VariantId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `MenuItemId` INT NOT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Price` DECIMAL(10,2) NOT NULL,
    CONSTRAINT `fk_canteen_variant_menu` FOREIGN KEY (`MenuItemId`) REFERENCES `CanteenMenuItems` (`MenuItemId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenMenuItemAddons` (
    `AddonId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `MenuItemId` INT NOT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Price` DECIMAL(10,2) NOT NULL,
    CONSTRAINT `fk_canteen_addon_menu` FOREIGN KEY (`MenuItemId`) REFERENCES `CanteenMenuItems` (`MenuItemId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. CanteenSlots
CREATE TABLE IF NOT EXISTS `CanteenSlots` (
    `SlotId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NOT NULL,
    `Session` VARCHAR(30) NOT NULL DEFAULT 'Lunch',
    `Date` DATE NOT NULL,
    `StartTime` VARCHAR(20) NOT NULL,
    `EndTime` VARCHAR(20) NOT NULL,
    `MaxCapacity` INT NOT NULL DEFAULT 50,
    `BookedOrders` INT NOT NULL DEFAULT 0,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Open',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_canteen_slot_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. CanteenOrders, OrderItems, OrderTimelines & PaymentTransactions
CREATE TABLE IF NOT EXISTS `CanteenOrders` (
    `OrderId` VARCHAR(50) NOT NULL PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NOT NULL,
    `UserId` BIGINT NULL,
    `SlotId` INT NULL,
    `Token` VARCHAR(20) NOT NULL,
    `CustomerName` VARCHAR(100) NOT NULL,
    `CustomerRole` VARCHAR(30) NOT NULL DEFAULT 'Student',
    `RollNo` VARCHAR(50) NULL,
    `Department` VARCHAR(100) NULL,
    `CustomerPhone` VARCHAR(20) NULL,
    `CustomerEmail` VARCHAR(100) NULL,
    `Subtotal` DECIMAL(10,2) NOT NULL,
    `TaxAmount` DECIMAL(10,2) NOT NULL,
    `PackagingFee` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `TotalAmount` DECIMAL(10,2) NOT NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Placed',
    `CancellationReason` TEXT NULL,
    `Notes` VARCHAR(500) NULL,
    `OrderDate` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_canteen_orders_tenant` (`CollegeId`, `CampusId`),
    INDEX `idx_canteen_orders_user` (`UserId`),
    INDEX `idx_canteen_orders_status` (`Status`),
    INDEX `idx_canteen_orders_date` (`OrderDate`),
    INDEX `idx_canteen_orders_token` (`Token`),
    CONSTRAINT `fk_canteen_order_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`),
    CONSTRAINT `fk_canteen_order_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenOrderItems` (
    `OrderItemId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `OrderId` VARCHAR(50) NOT NULL,
    `MenuItemId` INT NOT NULL,
    `ItemName` VARCHAR(150) NOT NULL,
    `VariantName` VARCHAR(100) NULL,
    `UnitPrice` DECIMAL(10,2) NOT NULL,
    `Quantity` INT NOT NULL DEFAULT 1,
    `TotalPrice` DECIMAL(10,2) NOT NULL,
    CONSTRAINT `fk_canteen_order_item_order` FOREIGN KEY (`OrderId`) REFERENCES `CanteenOrders` (`OrderId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenOrderTimelines` (
    `TimelineId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `OrderId` VARCHAR(50) NOT NULL,
    `Status` VARCHAR(30) NOT NULL,
    `Note` VARCHAR(500) NULL,
    `Timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_canteen_order_timeline_order` FOREIGN KEY (`OrderId`) REFERENCES `CanteenOrders` (`OrderId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenPaymentTransactions` (
    `TransactionId` VARCHAR(60) NOT NULL PRIMARY KEY,
    `OrderId` VARCHAR(50) NOT NULL,
    `Method` VARCHAR(30) NOT NULL DEFAULT 'UPI',
    `Status` VARCHAR(20) NOT NULL DEFAULT 'Paid',
    `Amount` DECIMAL(10,2) NOT NULL,
    `PaidAt` DATETIME NULL,
    CONSTRAINT `fk_canteen_payment_order` FOREIGN KEY (`OrderId`) REFERENCES `CanteenOrders` (`OrderId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8B. CanteenWallets, Top-Up Requests & Ledger Transactions
CREATE TABLE IF NOT EXISTS `CanteenWallets` (
    `WalletId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `UserId` BIGINT NOT NULL,
    `Balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `TotalCredited` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `TotalDebited` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(20) NOT NULL DEFAULT 'Active',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `UpdatedByUserId` BIGINT NULL,
    UNIQUE KEY `uq_canteen_wallet_campus_user` (`CampusId`, `UserId`),
    INDEX `idx_canteen_wallets_tenant` (`CollegeId`, `CampusId`),
    CONSTRAINT `fk_canteen_wallet_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenWalletTopUpRequests` (
    `TopUpRequestId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `RequestCode` VARCHAR(40) NOT NULL,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `WalletId` INT NOT NULL,
    `UserId` BIGINT NOT NULL,
    `Amount` DECIMAL(12,2) NOT NULL,
    `UtrNumber` VARCHAR(30) NOT NULL,
    `ActiveUtrLock` VARCHAR(30) GENERATED ALWAYS AS (CASE WHEN `Status` IN ('Pending', 'Approved') THEN `UtrNumber` ELSE NULL END) STORED,
    `PaymentMode` VARCHAR(30) NOT NULL DEFAULT 'UPI',
    `ProofFileName` VARCHAR(255) NULL,
    `ProofStoragePath` VARCHAR(500) NULL,
    `ProofContentType` VARCHAR(100) NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `Remarks` VARCHAR(300) NULL,
    `SubmittedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ReviewedByUserId` BIGINT NULL,
    `ReviewedByName` VARCHAR(150) NULL,
    `ReviewedByRole` VARCHAR(60) NULL,
    `ReviewedAt` DATETIME NULL,
    `RejectionReason` VARCHAR(300) NULL,
    UNIQUE KEY `uq_canteen_wallet_topup_code` (`RequestCode`),
    UNIQUE KEY `uq_canteen_wallet_topup_active_utr` (`CampusId`, `ActiveUtrLock`),
    INDEX `idx_canteen_wallet_topup_status` (`CampusId`, `Status`, `SubmittedAt`),
    INDEX `idx_canteen_wallet_topup_user` (`UserId`, `SubmittedAt`),
    CONSTRAINT `fk_canteen_wallet_topup_wallet` FOREIGN KEY (`WalletId`) REFERENCES `CanteenWallets` (`WalletId`) ON DELETE CASCADE,
    CONSTRAINT `fk_canteen_wallet_topup_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenWalletTransactions` (
    `TransactionId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `TransactionCode` VARCHAR(45) NOT NULL,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `WalletId` INT NOT NULL,
    `UserId` BIGINT NOT NULL,
    `TransactionType` VARCHAR(10) NOT NULL,
    `Category` VARCHAR(30) NOT NULL,
    `Amount` DECIMAL(12,2) NOT NULL,
    `BalanceBefore` DECIMAL(12,2) NOT NULL,
    `BalanceAfter` DECIMAL(12,2) NOT NULL,
    `UsedFor` VARCHAR(300) NOT NULL,
    `ReferenceType` VARCHAR(40) NULL,
    `ReferenceId` VARCHAR(64) NULL,
    `UtrNumber` VARCHAR(30) NULL,
    `PerformedByUserId` BIGINT NULL,
    `PerformedByName` VARCHAR(150) NULL,
    `PerformedByRole` VARCHAR(60) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_wallet_txn_code` (`TransactionCode`),
    UNIQUE KEY `uq_canteen_wallet_txn_ref` (`ReferenceType`, `ReferenceId`, `Category`),
    INDEX `idx_canteen_wallet_txn_wallet` (`WalletId`, `CreatedAt`),
    INDEX `idx_canteen_wallet_txn_user` (`UserId`, `CreatedAt`),
    CONSTRAINT `fk_canteen_wallet_txn_wallet` FOREIGN KEY (`WalletId`) REFERENCES `CanteenWallets` (`WalletId`) ON DELETE CASCADE,
    CONSTRAINT `fk_canteen_wallet_txn_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. CanteenWarehouses & Kitchen Inventory (Separate from CMS Asset Inventory)
CREATE TABLE IF NOT EXISTS `CanteenWarehouses` (
    `WarehouseId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `Code` VARCHAR(30) NOT NULL DEFAULT 'WH-CENTRAL',
    `Name` VARCHAR(100) NOT NULL DEFAULT 'Central Procurement Warehouse',
    `Location` VARCHAR(200) NULL DEFAULT 'Campus Central Logistics Block, Ground Floor',
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_warehouse_code` (`CampusId`, `Code`),
    INDEX `idx_canteen_warehouse_tenant` (`CollegeId`, `CampusId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenInventoryItems` (
    `ItemId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NULL,
    `WarehouseId` INT NULL,
    `StoreType` VARCHAR(30) NOT NULL DEFAULT 'KitchenOutlet',
    `IngredientName` VARCHAR(100) NOT NULL,
    `Category` VARCHAR(50) NOT NULL DEFAULT 'Groceries',
    `AvailableQuantity` DECIMAL(10,2) NOT NULL DEFAULT 0,
    `Unit` VARCHAR(20) NOT NULL DEFAULT 'kg',
    `ReorderLevel` DECIMAL(10,2) NOT NULL DEFAULT 10,
    `CostPerUnit` DECIMAL(10,2) NOT NULL DEFAULT 0,
    `BatchNumber` VARCHAR(50) NULL,
    `ExpiryDate` DATE NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'In Stock',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_canteen_inv_tenant` (`CollegeId`, `CampusId`),
    INDEX `idx_canteen_inv_outlet_ing` (`OutletId`, `IngredientName`),
    CONSTRAINT `fk_canteen_inv_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`) ON DELETE SET NULL,
    CONSTRAINT `fk_canteen_inv_warehouse` FOREIGN KEY (`WarehouseId`) REFERENCES `CanteenWarehouses` (`WarehouseId`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenStockMovements` (
    `MovementId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `ItemId` INT NOT NULL,
    `OutletId` INT NULL,
    `WarehouseId` INT NULL,
    `MovementType` VARCHAR(30) NOT NULL,
    `Quantity` DECIMAL(10,2) NOT NULL,
    `BatchNumber` VARCHAR(50) NULL,
    `ExpiryDate` DATE NULL,
    `Reference` VARCHAR(50) NULL,
    `Reason` VARCHAR(500) NOT NULL,
    `PerformedBy` VARCHAR(100) NOT NULL,
    `DateTime` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_canteen_movement_item` FOREIGN KEY (`ItemId`) REFERENCES `CanteenInventoryItems` (`ItemId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenStockRequests` (
    `RequestId` VARCHAR(50) NOT NULL PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NOT NULL,
    `SourceOutletId` INT NULL,
    `WarehouseId` INT NULL,
    `ItemId` INT NULL,
    `ItemCode` VARCHAR(50) NULL,
    `ItemName` VARCHAR(100) NOT NULL,
    `Category` VARCHAR(50) NOT NULL DEFAULT 'Groceries',
    `RequestedQuantity` DECIMAL(10,2) NOT NULL,
    `IssuedQuantity` DECIMAL(10,2) NULL,
    `Unit` VARCHAR(20) NOT NULL DEFAULT 'kg',
    `Urgency` VARCHAR(20) NOT NULL DEFAULT 'Normal',
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Pending Review',
    `Notes` TEXT NULL,
    `AdminNotes` TEXT NULL,
    `RejectionReason` TEXT NULL,
    `RequiredByDate` DATE NULL,
    `RequestedBy` VARCHAR(100) NOT NULL,
    `DispatchedBy` VARCHAR(100) NULL,
    `ReceivedBy` VARCHAR(100) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DispatchedAt` DATETIME NULL,
    `ReceivedAt` DATETIME NULL,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_canteen_stockreq_tenant` (`CollegeId`, `CampusId`),
    CONSTRAINT `fk_canteen_stockreq_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenSuppliers` (
    `SupplierId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `ContactPerson` VARCHAR(100) NULL,
    `Phone` VARCHAR(20) NULL,
    `Email` VARCHAR(100) NULL,
    `Address` VARCHAR(255) NULL,
    `SuppliedCategories` VARCHAR(255) NULL,
    `Gstin` VARCHAR(50) NULL,
    `FssaiNumber` VARCHAR(50) NULL,
    `Status` VARCHAR(20) NOT NULL DEFAULT 'Active',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_canteen_supplier_tenant` (`CollegeId`, `CampusId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenPurchaseOrders` (
    `PurchaseOrderId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NULL,
    `WarehouseId` INT NULL,
    `PoNumber` VARCHAR(50) NOT NULL,
    `SupplierId` INT NULL,
    `SupplierName` VARCHAR(100) NULL,
    `OrderDate` DATE NOT NULL,
    `ExpectedDelivery` DATE NULL,
    `TotalAmount` DECIMAL(10,2) NOT NULL DEFAULT 0,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Submitted',
    `ItemsJson` TEXT NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_canteen_po_tenant` (`CollegeId`, `CampusId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. CanteenFeedbackTickets & CanteenFeedbackHistories
CREATE TABLE IF NOT EXISTS `CanteenFeedbackTickets` (
    `TicketId` VARCHAR(50) NOT NULL PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `OutletId` INT NOT NULL,
    `UserId` BIGINT NULL,
    `CustomerName` VARCHAR(100) NOT NULL,
    `CustomerRole` VARCHAR(50) NULL,
    `CustomerEmail` VARCHAR(100) NULL,
    `OrderId` VARCHAR(50) NULL,
    `OrderToken` VARCHAR(20) NULL,
    `Rating` INT NOT NULL DEFAULT 5,
    `ComplaintCategory` VARCHAR(100) NOT NULL DEFAULT 'Food Quality & Taste',
    `Comments` TEXT NOT NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'New',
    `ResolutionNotes` TEXT NULL,
    `ResolvedBy` VARCHAR(100) NULL,
    `ResolvedAt` DATETIME NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_canteen_fb_tenant` (`CollegeId`, `CampusId`),
    CONSTRAINT `fk_canteen_fb_outlet` FOREIGN KEY (`OutletId`) REFERENCES `CanteenOutlets` (`OutletId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CanteenFeedbackHistories` (
    `HistoryId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `TicketId` VARCHAR(50) NOT NULL,
    `Status` VARCHAR(30) NOT NULL,
    `Note` VARCHAR(500) NULL,
    `Timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_canteen_fb_history_ticket` FOREIGN KEY (`TicketId`) REFERENCES `CanteenFeedbackTickets` (`TicketId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. CanteenSettings (Separate from CMS System Settings)
CREATE TABLE IF NOT EXISTS `CanteenSettings` (
    `SettingId` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `CollegeId` BIGINT NOT NULL,
    `CampusId` BIGINT NOT NULL,
    `Category` VARCHAR(50) NOT NULL,
    `SettingKey` VARCHAR(100) NOT NULL,
    `SettingValueJson` TEXT NOT NULL,
    `UpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_canteen_campus_cat_key` (`CampusId`, `Category`, `SettingKey`),
    INDEX `idx_canteen_settings_tenant` (`CollegeId`, `CampusId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------------------------
-- PART 4: CANTEEN STORED PROCEDURES (All prefixed with sp_Canteen_*)
-- ------------------------------------------------------------------------------

-- Stop if a Canteen table existed with missing columns or incompatible SQL data types.
-- CREATE TABLE IF NOT EXISTS alone will NOT upgrade an older schema.
DROP PROCEDURE IF EXISTS `sp_Canteen_SchemaGuard_20261229`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_SchemaGuard_20261229`()
BEGIN
    DECLARE v_bad INT DEFAULT 0;
    SELECT COUNT(*) INTO v_bad
    FROM (
        SELECT 'CanteenOutlets' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'Code' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'Location' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'OpenTime' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'CloseTime' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'FssaiLicenseNo' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'FssaiValidTill' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'ContactNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'IsOrderAcceptanceEnabled' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'WorkingDays' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'AdminContactJson' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenOutlets' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'SettingId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'AutoExpireUnpaidMinutes' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'PickupHoldMinutes' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'CancellationPolicy' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'AllowUpi' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'AllowCards' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'AllowWallet' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'AllowCash' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenOutletSettings' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'AssignmentId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'UserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'Role' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'IsActive' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'AssignedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStaffAssignments' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'CategoryId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'Description' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'DisplayOrder' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenCategories' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'MenuItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'CategoryId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Code' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Description' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'FoodType' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Price' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'DiscountPercent' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'DailyCapacity' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'RemainingCapacity' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'ExtraCapacityToday' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'LastResetDate' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Availability' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'PublicationStatus' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'ServingSize' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'Calories' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'ImageUrl' AS column_name, 'longtext' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'AllergensJson' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'WorkingDaysJson' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'StartTime' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'EndTime' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'HistoricalOrderCount' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenMenuItems' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenMenuItemVariants' AS table_name, 'VariantId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItemVariants' AS table_name, 'MenuItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItemVariants' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItemVariants' AS table_name, 'Price' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenMenuItemAddons' AS table_name, 'AddonId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItemAddons' AS table_name, 'MenuItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenMenuItemAddons' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenMenuItemAddons' AS table_name, 'Price' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'SlotId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'Session' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'Date' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'StartTime' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'EndTime' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'MaxCapacity' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'BookedOrders' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSlots' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'OrderId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'UserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'SlotId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'Token' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CustomerName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CustomerRole' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'RollNo' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'Department' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CustomerPhone' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CustomerEmail' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'Subtotal' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'TaxAmount' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'PackagingFee' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'TotalAmount' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'CancellationReason' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'Notes' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'OrderDate' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenOrders' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'OrderItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'OrderId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'MenuItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'ItemName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'VariantName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'UnitPrice' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'Quantity' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOrderItems' AS table_name, 'TotalPrice' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenOrderTimelines' AS table_name, 'TimelineId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenOrderTimelines' AS table_name, 'OrderId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrderTimelines' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrderTimelines' AS table_name, 'Note' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenOrderTimelines' AS table_name, 'Timestamp' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenPaymentTransactions' AS table_name, 'TransactionId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPaymentTransactions' AS table_name, 'OrderId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPaymentTransactions' AS table_name, 'Method' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPaymentTransactions' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPaymentTransactions' AS table_name, 'Amount' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenPaymentTransactions' AS table_name, 'PaidAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'WalletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'UserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'Balance' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'TotalCredited' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'TotalDebited' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWallets' AS table_name, 'UpdatedByUserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'TopUpRequestId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'RequestCode' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'WalletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'UserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'Amount' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'UtrNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ActiveUtrLock' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'PaymentMode' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ProofFileName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ProofStoragePath' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ProofContentType' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'Remarks' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'SubmittedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ReviewedByUserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ReviewedByName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ReviewedByRole' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'ReviewedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWalletTopUpRequests' AS table_name, 'RejectionReason' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'TransactionId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'TransactionCode' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'WalletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'UserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'TransactionType' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'Category' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'Amount' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'BalanceBefore' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'BalanceAfter' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'UsedFor' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'ReferenceType' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'ReferenceId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'UtrNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'PerformedByUserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'PerformedByName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'PerformedByRole' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWalletTransactions' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'WarehouseId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'Code' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'Location' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'IsActive' AS column_name, 'tinyint' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenWarehouses' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'ItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'WarehouseId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'StoreType' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'IngredientName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'Category' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'AvailableQuantity' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'Unit' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'ReorderLevel' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'CostPerUnit' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'BatchNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'ExpiryDate' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenInventoryItems' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'MovementId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'ItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'WarehouseId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'MovementType' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'Quantity' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'BatchNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'ExpiryDate' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'Reference' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'Reason' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'PerformedBy' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockMovements' AS table_name, 'DateTime' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'RequestId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'SourceOutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'WarehouseId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'ItemId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'ItemCode' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'ItemName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'Category' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'RequestedQuantity' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'IssuedQuantity' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'Unit' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'Urgency' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'Notes' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'AdminNotes' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'RejectionReason' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'RequiredByDate' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'RequestedBy' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'DispatchedBy' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'ReceivedBy' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'DispatchedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'ReceivedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenStockRequests' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'SupplierId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'Name' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'ContactPerson' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'Phone' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'Email' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'Address' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'SuppliedCategories' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'Gstin' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'FssaiNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSuppliers' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'PurchaseOrderId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'WarehouseId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'PoNumber' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'SupplierId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'SupplierName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'OrderDate' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'ExpectedDelivery' AS column_name, 'date' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'TotalAmount' AS column_name, 'decimal' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'ItemsJson' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenPurchaseOrders' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'TicketId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'OutletId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'UserId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'CustomerName' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'CustomerRole' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'CustomerEmail' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'OrderId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'OrderToken' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'Rating' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'ComplaintCategory' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'Comments' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'ResolutionNotes' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'ResolvedBy' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'ResolvedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenFeedbackTickets' AS table_name, 'CreatedAt' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenFeedbackHistories' AS table_name, 'HistoryId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenFeedbackHistories' AS table_name, 'TicketId' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackHistories' AS table_name, 'Status' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackHistories' AS table_name, 'Note' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenFeedbackHistories' AS table_name, 'Timestamp' AS column_name, 'datetime' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'SettingId' AS column_name, 'int' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'CollegeId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'CampusId' AS column_name, 'bigint' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'Category' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'SettingKey' AS column_name, 'varchar' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'SettingValueJson' AS column_name, 'text' AS data_type
        UNION ALL SELECT 'CanteenSettings' AS table_name, 'UpdatedAt' AS column_name, 'datetime' AS data_type
    ) expected
    LEFT JOIN information_schema.COLUMNS c
      ON c.TABLE_SCHEMA = DATABASE()
     AND c.TABLE_NAME = expected.table_name
     AND c.COLUMN_NAME = expected.column_name
    WHERE c.COLUMN_NAME IS NULL OR LOWER(c.DATA_TYPE) <> expected.data_type;
    IF v_bad > 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen schema differs; inspect existing Canteen columns before applying';
    END IF;
END $$
DELIMITER ;
CALL `sp_Canteen_SchemaGuard_20261229`();
DROP PROCEDURE IF EXISTS `sp_Canteen_SchemaGuard_20261229`;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetDashboardSummary`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetDashboardSummary`(
    IN p_CampusId INT,
    IN p_OutletId INT
)
BEGIN
    SELECT 
        COUNT(1) AS TotalOrders,
        COALESCE(SUM(CASE WHEN DATE(CONVERT_TZ(OrderDate, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30')) AND Status != 'Cancelled' THEN 1 ELSE 0 END), 0) AS TodayOrders,
        COALESCE(SUM(CASE WHEN DATE(CONVERT_TZ(OrderDate, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30')) AND Status != 'Cancelled' THEN TotalAmount ELSE 0 END), 0) AS TodayRevenue,
        COALESCE(SUM(CASE WHEN Status != 'Cancelled' THEN TotalAmount ELSE 0 END), 0) AS TotalSales,
        COALESCE(SUM(CASE WHEN Status IN ('Placed', 'Accepted', 'Preparing', 'Ready for Pickup') THEN 1 ELSE 0 END), 0) AS ActiveOrders,
        COALESCE(SUM(CASE WHEN Status = 'Placed' THEN 1 ELSE 0 END), 0) AS PendingOrders,
        COALESCE(SUM(CASE WHEN Status = 'Accepted' THEN 1 ELSE 0 END), 0) AS AcceptedOrders,
        COALESCE(SUM(CASE WHEN Status = 'Preparing' THEN 1 ELSE 0 END), 0) AS PreparingOrders,
        COALESCE(SUM(CASE WHEN Status = 'Ready for Pickup' THEN 1 ELSE 0 END), 0) AS ReadyForPickup,
        COALESCE(SUM(CASE WHEN Status IN ('Completed', 'Collected') THEN 1 ELSE 0 END), 0) AS CompletedOrders,
        COALESCE(SUM(CASE WHEN Status = 'Cancelled' THEN 1 ELSE 0 END), 0) AS CancelledOrders,
        (SELECT COUNT(1) FROM `CanteenOutlets` WHERE `CampusId` = p_CampusId AND `Status` = 'Active') AS ActiveOutlets
    FROM `CanteenOrders`
    WHERE `CampusId` = p_CampusId
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR `OutletId` = p_OutletId);
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetHourlySales`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetHourlySales`(
    IN p_CampusId INT,
    IN p_OutletId INT
)
BEGIN
    SELECT 
        DATE_FORMAT(CONVERT_TZ(OrderDate, '+00:00', '+05:30'), '%H:00') AS Hour,
        COALESCE(SUM(TotalAmount), 0) AS Sales,
        COUNT(1) AS Orders
    FROM `CanteenOrders`
    WHERE `CampusId` = p_CampusId
      AND DATE(CONVERT_TZ(OrderDate, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30'))
      AND `Status` != 'Cancelled'
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR `OutletId` = p_OutletId)
    GROUP BY DATE_FORMAT(CONVERT_TZ(OrderDate, '+00:00', '+05:30'), '%H:00')
    ORDER BY Hour ASC;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetLiveOrders`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetLiveOrders`(
    IN p_CampusId INT,
    IN p_OutletId INT
)
BEGIN
    SELECT 
        o.OrderId,
        o.OrderId AS Id,
        o.Token,
        o.CustomerName,
        o.CustomerName AS Customer,
        o.CustomerRole,
        co.Name AS OutletName,
        co.Code AS OutletCode,
        (SELECT COUNT(1) FROM `CanteenOrderItems` oi WHERE oi.OrderId = o.OrderId) AS ItemCount,
        o.TotalAmount,
        o.TotalAmount AS Total,
        o.Status,
        o.OrderDate,
        COALESCE((SELECT pt.Status FROM `CanteenPaymentTransactions` pt WHERE pt.OrderId = o.OrderId ORDER BY pt.PaidAt DESC LIMIT 1), 'Pending') AS PaymentStatus,
        COALESCE((SELECT pt.Method FROM `CanteenPaymentTransactions` pt WHERE pt.OrderId = o.OrderId ORDER BY pt.PaidAt DESC LIMIT 1), '') AS PaymentMethod,
        CONCAT(TIMESTAMPDIFF(MINUTE, o.OrderDate, UTC_TIMESTAMP()), 'm') AS ElapsedTime,
        CONCAT(TIMESTAMPDIFF(MINUTE, o.OrderDate, UTC_TIMESTAMP()), 'm') AS Slot,
        DATE_FORMAT(CONVERT_TZ(o.OrderDate, '+00:00', '+05:30'), '%h:%i %p') AS OrderTime
    FROM `CanteenOrders` o
    INNER JOIN `CanteenOutlets` co ON o.OutletId = co.OutletId
    WHERE o.CampusId = p_CampusId
      AND o.Status IN ('Placed', 'Accepted', 'Preparing', 'Ready for Pickup', 'Ready')
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR o.OutletId = p_OutletId)
    ORDER BY 
        CASE o.Status
            WHEN 'Preparing' THEN 1
            WHEN 'Ready for Pickup' THEN 2
            WHEN 'Ready' THEN 2
            WHEN 'Accepted' THEN 3
            WHEN 'Placed' THEN 4
            ELSE 5
        END,
        o.OrderDate DESC
    LIMIT 20;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetLiveOrderItems`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetLiveOrderItems`(
    IN p_OrderIds TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    SELECT 
        OrderId,
        ItemName AS Name,
        Quantity AS Qty,
        UnitPrice AS Price
    FROM `CanteenOrderItems`
    WHERE FIND_IN_SET(OrderId, p_OrderIds) > 0;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetTopSellingItems`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetTopSellingItems`(
    IN p_CampusId INT,
    IN p_OutletId INT
)
BEGIN
    SELECT 
        mi.MenuItemId AS Id,
        mi.Code,
        mi.Name,
        cat.Name AS Category,
        mi.FoodType,
        COALESCE(SUM(oi.Quantity), 0) AS Count,
        COALESCE(SUM(oi.Quantity), 0) AS QtySold,
        COALESCE(SUM(oi.TotalPrice), 0) AS Revenue
    FROM `CanteenOrderItems` oi
    INNER JOIN `CanteenOrders` o ON oi.OrderId = o.OrderId
    INNER JOIN `CanteenMenuItems` mi ON oi.MenuItemId = mi.MenuItemId
    INNER JOIN `CanteenCategories` cat ON mi.CategoryId = cat.CategoryId
    WHERE o.CampusId = p_CampusId
      AND o.Status != 'Cancelled'
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR o.OutletId = p_OutletId)
    GROUP BY mi.MenuItemId, mi.Code, mi.Name, cat.Name, mi.FoodType
    ORDER BY QtySold DESC
    LIMIT 5;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetStockAlerts`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetStockAlerts`(
    IN p_CampusId INT,
    IN p_OutletId INT
)
BEGIN
    SELECT 
        i.ItemId AS Id,
        i.ItemId,
        i.OutletId,
        COALESCE(co.Name, 'Central Warehouse') AS Outlet,
        COALESCE(co.Name, 'Central Warehouse') AS OutletName,
        i.IngredientName AS Ingredient,
        i.IngredientName,
        i.AvailableQuantity,
        CONCAT(i.AvailableQuantity, ' ', i.Unit) AS Available,
        i.Unit,
        i.ReorderLevel,
        CASE 
            WHEN i.ExpiryDate IS NOT NULL AND i.ExpiryDate < CURDATE() THEN 'Expired'
            WHEN i.AvailableQuantity <= 0 THEN 'Out of Stock'
            WHEN i.AvailableQuantity <= i.ReorderLevel THEN 'Low Stock'
            ELSE COALESCE(i.Status, 'Low Stock')
        END AS Status
    FROM `CanteenInventoryItems` i
    LEFT JOIN `CanteenOutlets` co ON i.OutletId = co.OutletId
    WHERE i.CampusId = p_CampusId
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR i.OutletId = p_OutletId)
      AND (i.AvailableQuantity <= i.ReorderLevel OR i.Status IN ('Low Stock', 'Out of Stock', 'Expired') OR (i.ExpiryDate IS NOT NULL AND i.ExpiryDate <= CURDATE()))
    ORDER BY i.AvailableQuantity ASC
    LIMIT 20;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetOutletSales`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetOutletSales`(
    IN p_CampusId INT
)
BEGIN
    SELECT 
        co.OutletId,
        co.Name,
        co.Name AS OutletName,
        COUNT(o.OrderId) AS Orders,
        COALESCE(SUM(o.TotalAmount), 0) AS Revenue,
        COALESCE(SUM(o.Subtotal), 0) AS GrossSales,
        COALESCE(SUM(o.TotalAmount), 0) AS NetSales,
        100 AS Percentage
    FROM `CanteenOutlets` co
    LEFT JOIN `CanteenOrders` o ON co.OutletId = o.OutletId
                       AND DATE(CONVERT_TZ(o.OrderDate, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30'))
                       AND o.Status != 'Cancelled'
    WHERE co.CampusId = p_CampusId
    GROUP BY co.OutletId, co.Name
    ORDER BY NetSales DESC;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetReportItemWise`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetReportItemWise`(
    IN p_CampusId INT,
    IN p_OutletId INT,
    IN p_StartDate DATETIME,
    IN p_EndDate DATETIME,
    IN p_PaymentMethod VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    SELECT 
        mi.Code AS itemCode,
        mi.Name AS name,
        cat.Name AS category,
        mi.Price AS unitPrice,
        COALESCE(SUM(oi.Quantity), 0) AS qtySold,
        COALESCE(SUM(oi.TotalPrice), 0) AS totalRevenue
    FROM `CanteenOrderItems` oi
    INNER JOIN `CanteenOrders` o ON oi.OrderId = o.OrderId
    INNER JOIN `CanteenMenuItems` mi ON oi.MenuItemId = mi.MenuItemId
    INNER JOIN `CanteenCategories` cat ON mi.CategoryId = cat.CategoryId
    WHERE o.CampusId = p_CampusId
      AND o.Status != 'Cancelled'
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR o.OutletId = p_OutletId)
      AND (p_StartDate IS NULL OR o.OrderDate >= p_StartDate)
      AND (p_EndDate IS NULL OR o.OrderDate <= p_EndDate)
      AND (p_PaymentMethod IS NULL OR p_PaymentMethod = '' OR UPPER(p_PaymentMethod) = 'ALL'
           OR EXISTS (
               SELECT 1 FROM `CanteenPaymentTransactions` pt
               WHERE pt.OrderId = o.OrderId
                 AND (
                     LOWER(pt.Method) = LOWER(p_PaymentMethod)
                     OR (LOWER(p_PaymentMethod) IN ('counter cash', 'cash', 'cash on counter') AND LOWER(pt.Method) LIKE '%cash%')
                     OR (LOWER(p_PaymentMethod) IN ('upi', 'upi dynamic qr', 'upi fast pay') AND LOWER(pt.Method) LIKE '%upi%')
                     OR (LOWER(p_PaymentMethod) IN ('campus wallet', 'wallet') AND LOWER(pt.Method) LIKE '%wallet%')
                     OR (LOWER(p_PaymentMethod) IN ('card / net banking', 'card', 'net banking') AND (LOWER(pt.Method) LIKE '%card%' OR LOWER(pt.Method) LIKE '%net%'))
                 )
           ))
    GROUP BY mi.Code, mi.Name, cat.Name, mi.Price
    ORDER BY qtySold DESC;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetReportSalesSummary`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetReportSalesSummary`(
    IN p_CampusId INT,
    IN p_OutletId INT,
    IN p_StartDate DATETIME,
    IN p_EndDate DATETIME,
    IN p_PaymentMethod VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    SELECT 
        DATE_FORMAT(CONVERT_TZ(o.OrderDate, '+00:00', '+05:30'), '%Y-%m-%d') AS date,
        co.Name AS outlet,
        COUNT(o.OrderId) AS orders,
        COALESCE(SUM(o.Subtotal), 0) AS grossSales,
        COALESCE(SUM(o.TaxAmount), 0) AS tax,
        COALESCE(SUM(o.TotalAmount), 0) AS netSales
    FROM `CanteenOrders` o
    INNER JOIN `CanteenOutlets` co ON o.OutletId = co.OutletId
    WHERE o.CampusId = p_CampusId
      AND o.Status != 'Cancelled'
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR o.OutletId = p_OutletId)
      AND (p_StartDate IS NULL OR o.OrderDate >= p_StartDate)
      AND (p_EndDate IS NULL OR o.OrderDate <= p_EndDate)
      AND (p_PaymentMethod IS NULL OR p_PaymentMethod = '' OR UPPER(p_PaymentMethod) = 'ALL'
           OR EXISTS (
               SELECT 1 FROM `CanteenPaymentTransactions` pt
               WHERE pt.OrderId = o.OrderId
                 AND (
                     LOWER(pt.Method) = LOWER(p_PaymentMethod)
                     OR (LOWER(p_PaymentMethod) IN ('counter cash', 'cash', 'cash on counter') AND LOWER(pt.Method) LIKE '%cash%')
                     OR (LOWER(p_PaymentMethod) IN ('upi', 'upi dynamic qr', 'upi fast pay') AND LOWER(pt.Method) LIKE '%upi%')
                     OR (LOWER(p_PaymentMethod) IN ('campus wallet', 'wallet') AND LOWER(pt.Method) LIKE '%wallet%')
                     OR (LOWER(p_PaymentMethod) IN ('card / net banking', 'card', 'net banking') AND (LOWER(pt.Method) LIKE '%card%' OR LOWER(pt.Method) LIKE '%net%'))
                 )
           ))
    GROUP BY DATE_FORMAT(CONVERT_TZ(o.OrderDate, '+00:00', '+05:30'), '%Y-%m-%d'), co.Name
    ORDER BY date DESC, grossSales DESC;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetCategoryDependencyCounts`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetCategoryDependencyCounts`(
    IN p_CategoryId INT
)
BEGIN
    SELECT 
        (SELECT COUNT(1) FROM `CanteenMenuItems` WHERE CategoryId = p_CategoryId) AS LinkedItemCount,
        (SELECT COUNT(1) FROM `CanteenOrderItems` oi
         INNER JOIN `CanteenMenuItems` mi ON oi.MenuItemId = mi.MenuItemId
         WHERE mi.CategoryId = p_CategoryId) AS HistoricalOrderCount;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetBatchCategoryDependencyCounts`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetBatchCategoryDependencyCounts`(
    IN p_CampusId INT
)
BEGIN
    SELECT 
        c.CategoryId,
        COUNT(DISTINCT mi.MenuItemId) AS LinkedItemCount,
        COUNT(DISTINCT oi.OrderItemId) AS HistoricalOrderCount
    FROM `CanteenCategories` c
    LEFT JOIN `CanteenMenuItems` mi ON mi.CategoryId = c.CategoryId
    LEFT JOIN `CanteenOrderItems` oi ON oi.MenuItemId = mi.MenuItemId
    WHERE c.CampusId = p_CampusId
    GROUP BY c.CategoryId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetMenuItemHistoricalOrderCount`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetMenuItemHistoricalOrderCount`(
    IN p_MenuItemId INT
)
BEGIN
    SELECT COUNT(1) AS OrderCount
    FROM `CanteenOrderItems`
    WHERE MenuItemId = p_MenuItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GenerateNextDailyToken`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GenerateNextDailyToken`(
    IN p_OutletId INT,
    IN p_OrderDate DATE
)
BEGIN
    SELECT CONCAT(
        'T-',
        GREATEST(
            100,
            COALESCE(MAX(CAST(SUBSTRING_INDEX(Token, '-', -1) AS UNSIGNED)), 100)
        ) + 1
    ) AS NextToken
    FROM `CanteenOrders`
    WHERE OutletId = p_OutletId
      AND (
          DATE(CONVERT_TZ(OrderDate, '+00:00', '+05:30')) = p_OrderDate
          OR Status IN ('Placed', 'Accepted', 'Preparing', 'Ready for Pickup', 'Ready')
      );
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetCanteenOutletStats`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetCanteenOutletStats`(
    IN p_CampusId INT
)
BEGIN
    SELECT 
        COUNT(*) AS TotalOutlets,
        COALESCE(SUM(CASE WHEN Status = 'Active' THEN 1 ELSE 0 END), 0) AS ActiveOutlets,
        COALESCE(SUM(CASE WHEN Status != 'Active' THEN 1 ELSE 0 END), 0) AS InactiveOutlets,
        (SELECT COUNT(1) FROM `CanteenMenuItems` WHERE CampusId = p_CampusId) AS TotalMenuItems,
        (SELECT COUNT(1) FROM `CanteenOrders` WHERE CampusId = p_CampusId AND DATE(CONVERT_TZ(OrderDate, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30'))) AS OrdersToday,
        (SELECT COALESCE(SUM(TotalAmount), 0) FROM `CanteenOrders` WHERE CampusId = p_CampusId AND Status != 'Cancelled' AND DATE(CONVERT_TZ(OrderDate, '+00:00', '+05:30')) = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30'))) AS RevenueToday
    FROM `CanteenOutlets`
    WHERE CampusId = p_CampusId;
END $$
DELIMITER ;

-- Suppliers & Purchase Orders SPs
DROP PROCEDURE IF EXISTS `sp_Canteen_GetSuppliers`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetSuppliers`(IN p_CampusId INT)
BEGIN
    SELECT SupplierId, CollegeId, CampusId, Name, ContactPerson, Phone, Email, Address, SuppliedCategories, Gstin, FssaiNumber, Status, CreatedAt
    FROM `CanteenSuppliers`
    WHERE CampusId = p_CampusId
    ORDER BY Name ASC;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetSupplierById`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetSupplierById`(IN p_SupplierId INT, IN p_CampusId INT)
BEGIN
    SELECT SupplierId, CollegeId, CampusId, Name, ContactPerson, Phone, Email, Address, SuppliedCategories, Gstin, FssaiNumber, Status, CreatedAt
    FROM `CanteenSuppliers`
    WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId
    LIMIT 1;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_CreateSupplier`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_CreateSupplier`(
    IN p_CampusId BIGINT,
    IN p_Name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ContactPerson VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Phone VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Email VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Address VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_SuppliedCategories VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Status VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    DECLARE v_CollegeId BIGINT DEFAULT NULL;
    SELECT c.college_id INTO v_CollegeId
    FROM `campuses` c
    INNER JOIN `colleges` college ON college.college_id = c.college_id
    WHERE c.campus_id = p_CampusId AND c.status = 1 AND c.deleted_at IS NULL
      AND college.status = 1 AND college.deleted_at IS NULL
    LIMIT 1;
    IF v_CollegeId IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen supplier: invalid/inactive campus';
    END IF;

    INSERT INTO `CanteenSuppliers`
        (CollegeId, CampusId, Name, ContactPerson, Phone, Email, Address, SuppliedCategories, Status, CreatedAt)
    VALUES
        (v_CollegeId, p_CampusId, p_Name, p_ContactPerson, p_Phone, p_Email, p_Address,
         p_SuppliedCategories, COALESCE(p_Status, 'Active'), UTC_TIMESTAMP());

    SELECT SupplierId, CollegeId, CampusId, Name, ContactPerson, Phone, Email,
           Address, SuppliedCategories, Gstin, FssaiNumber, Status, CreatedAt
    FROM `CanteenSuppliers` WHERE SupplierId = LAST_INSERT_ID();
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_UpdateSupplier`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_UpdateSupplier`(
    IN p_SupplierId INT,
    IN p_CampusId INT,
    IN p_Name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ContactPerson VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Phone VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Email VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Address VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_SuppliedCategories VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Gstin VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_FssaiNumber VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Status VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    UPDATE `CanteenSuppliers`
    SET Name = p_Name,
        ContactPerson = p_ContactPerson,
        Phone = p_Phone,
        Email = p_Email,
        Address = p_Address,
        SuppliedCategories = p_SuppliedCategories,
        Gstin = CASE WHEN p_Gstin IS NOT NULL THEN p_Gstin ELSE Gstin END,
        FssaiNumber = CASE WHEN p_FssaiNumber IS NOT NULL THEN p_FssaiNumber ELSE FssaiNumber END,
        Status = COALESCE(p_Status, Status)
    WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId;

    SELECT SupplierId, CollegeId, CampusId, Name, ContactPerson, Phone, Email, Address, SuppliedCategories, Gstin, FssaiNumber, Status, CreatedAt
    FROM `CanteenSuppliers`
    WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId
    LIMIT 1;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_DeleteSupplier`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_DeleteSupplier`(IN p_SupplierId INT, IN p_CampusId INT)
BEGIN
    DECLARE v_PoCount INT DEFAULT 0;
    SELECT COUNT(1) INTO v_PoCount FROM `CanteenPurchaseOrders` WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId;
    IF v_PoCount > 0 THEN
        UPDATE `CanteenSuppliers` SET Status = 'Inactive' WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId;
        SELECT 1 AS Success, 'SOFT_DELETED' AS ActionTaken, v_PoCount AS LinkedPOCount;
    ELSE
        DELETE FROM `CanteenSuppliers` WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId;
        SELECT 1 AS Success, 'HARD_DELETED' AS ActionTaken, 0 AS LinkedPOCount;
    END IF;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_ToggleSupplierStatus`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_ToggleSupplierStatus`(IN p_SupplierId INT, IN p_CampusId INT, IN p_Status VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci)
BEGIN
    UPDATE `CanteenSuppliers` SET Status = p_Status WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId;
    SELECT SupplierId, CollegeId, CampusId, Name, ContactPerson, Phone, Email, Address, SuppliedCategories, Gstin, FssaiNumber, Status, CreatedAt
    FROM `CanteenSuppliers` WHERE SupplierId = p_SupplierId AND CampusId = p_CampusId LIMIT 1;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_CreatePurchaseOrder`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_CreatePurchaseOrder`(
    IN p_CampusId BIGINT,
    IN p_OutletId INT,
    IN p_PoNumber VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_SupplierId INT,
    IN p_SupplierName VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_OrderDate DATE,
    IN p_ExpectedDelivery DATE,
    IN p_TotalAmount DECIMAL(10,2),
    IN p_Status VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ItemsJson TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    DECLARE v_CollegeId BIGINT DEFAULT NULL;
    SELECT c.college_id INTO v_CollegeId
    FROM `campuses` c
    INNER JOIN `colleges` college ON college.college_id = c.college_id
    WHERE c.campus_id = p_CampusId AND c.status = 1 AND c.deleted_at IS NULL
      AND college.status = 1 AND college.deleted_at IS NULL
    LIMIT 1;
    IF v_CollegeId IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen PO: invalid/inactive campus';
    END IF;
    IF NULLIF(p_OutletId, 0) IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM `CanteenOutlets` o
        WHERE o.OutletId = p_OutletId AND o.CampusId = p_CampusId AND o.CollegeId = v_CollegeId
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen PO: outlet belongs to another campus';
    END IF;
    IF NULLIF(p_SupplierId, 0) IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM `CanteenSuppliers` s
        WHERE s.SupplierId = p_SupplierId AND s.CampusId = p_CampusId AND s.CollegeId = v_CollegeId
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen PO: supplier belongs to another campus';
    END IF;

    INSERT INTO `CanteenPurchaseOrders`
        (CollegeId, CampusId, OutletId, PoNumber, SupplierId, SupplierName, OrderDate,
         ExpectedDelivery, TotalAmount, Status, ItemsJson, CreatedAt)
    VALUES
        (v_CollegeId, p_CampusId, NULLIF(p_OutletId,0), p_PoNumber, NULLIF(p_SupplierId,0),
         p_SupplierName, COALESCE(p_OrderDate, CURRENT_DATE), p_ExpectedDelivery,
         COALESCE(p_TotalAmount, 0), COALESCE(p_Status, 'Submitted'), p_ItemsJson, UTC_TIMESTAMP());

    SELECT po.*, COALESCE(po.SupplierName, s.Name, 'Institutional Vendor') AS SupplierName
    FROM `CanteenPurchaseOrders` po
    LEFT JOIN `CanteenSuppliers` s ON po.SupplierId = s.SupplierId
    WHERE po.PurchaseOrderId = LAST_INSERT_ID();
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_UpdatePurchaseOrderStatus`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_UpdatePurchaseOrderStatus`(IN p_PurchaseOrderId INT, IN p_Status VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci)
BEGIN
    UPDATE `CanteenPurchaseOrders` SET Status = p_Status, UpdatedAt = UTC_TIMESTAMP() WHERE PurchaseOrderId = p_PurchaseOrderId;
    SELECT po.*, COALESCE(po.SupplierName, s.Name, 'Institutional Vendor') AS SupplierName
    FROM `CanteenPurchaseOrders` po
    LEFT JOIN `CanteenSuppliers` s ON po.SupplierId = s.SupplierId
    WHERE po.PurchaseOrderId = p_PurchaseOrderId;
END $$
DELIMITER ;

-- Kitchen Inventory SPs
DROP PROCEDURE IF EXISTS `sp_Canteen_AddInventoryItem`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_AddInventoryItem`(
    IN p_CampusId BIGINT,
    IN p_OutletId INT,
    IN p_IngredientName VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Category VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_AvailableQuantity DECIMAL(10,2),
    IN p_Unit VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ReorderLevel DECIMAL(10,2),
    IN p_CostPerUnit DECIMAL(10,2),
    IN p_BatchNumber VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ExpiryDate DATE,
    IN p_Status VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    DECLARE v_CollegeId BIGINT DEFAULT NULL;
    SELECT c.college_id INTO v_CollegeId
    FROM `campuses` c
    INNER JOIN `colleges` college ON college.college_id = c.college_id
    WHERE c.campus_id = p_CampusId AND c.status = 1 AND c.deleted_at IS NULL
      AND college.status = 1 AND college.deleted_at IS NULL
    LIMIT 1;
    IF v_CollegeId IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen inventory: invalid/inactive campus';
    END IF;
    IF NULLIF(p_OutletId,0) IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM `CanteenOutlets` o
        WHERE o.OutletId = p_OutletId AND o.CampusId = p_CampusId AND o.CollegeId = v_CollegeId
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Canteen inventory: outlet belongs to another campus';
    END IF;

    INSERT INTO `CanteenInventoryItems`
        (CollegeId, CampusId, OutletId, StoreType, IngredientName, Category, AvailableQuantity,
         Unit, ReorderLevel, CostPerUnit, BatchNumber, ExpiryDate, Status, CreatedAt)
    VALUES
        (v_CollegeId, p_CampusId, NULLIF(p_OutletId,0),
         CASE WHEN NULLIF(p_OutletId,0) IS NULL THEN 'CentralWarehouse' ELSE 'KitchenOutlet' END,
         p_IngredientName, COALESCE(p_Category, 'Groceries'), COALESCE(p_AvailableQuantity, 0),
         COALESCE(p_Unit, 'kg'), COALESCE(p_ReorderLevel, 10.00), COALESCE(p_CostPerUnit, 0.00),
         p_BatchNumber, p_ExpiryDate, COALESCE(p_Status, 'In Stock'), UTC_TIMESTAMP());

    SELECT * FROM `CanteenInventoryItems` WHERE ItemId = LAST_INSERT_ID();
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_UpdateInventoryItem`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_UpdateInventoryItem`(
    IN p_ItemId INT,
    IN p_AvailableQuantity DECIMAL(10,2),
    IN p_CostPerUnit DECIMAL(10,2),
    IN p_Status VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    UPDATE `CanteenInventoryItems`
    SET AvailableQuantity = p_AvailableQuantity,
        CostPerUnit = CASE WHEN p_CostPerUnit > 0 THEN p_CostPerUnit ELSE CostPerUnit END,
        Status = p_Status,
        UpdatedAt = UTC_TIMESTAMP()
    WHERE ItemId = p_ItemId;

    SELECT * FROM `CanteenInventoryItems` WHERE ItemId = p_ItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_AddStockMovement`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_AddStockMovement`(
    IN p_ItemId INT,
    IN p_MovementType VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Quantity DECIMAL(10,2),
    IN p_BatchNumber VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ExpiryDate DATE,
    IN p_Reference VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Reason VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_PerformedBy VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    INSERT INTO `CanteenStockMovements` (ItemId, MovementType, Quantity, BatchNumber, ExpiryDate, Reference, Reason, PerformedBy, DateTime)
    VALUES (p_ItemId, p_MovementType, p_Quantity, p_BatchNumber, p_ExpiryDate, p_Reference, p_Reason, COALESCE(p_PerformedBy, 'Campus Inventory Incharge'), UTC_TIMESTAMP());

    SELECT * FROM `CanteenStockMovements` WHERE MovementId = LAST_INSERT_ID();
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetStockLedger`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetStockLedger`(IN p_CampusId INT, IN p_OutletId INT)
BEGIN
    SELECT 
        sm.MovementId,
        sm.MovementId AS Id,
        sm.ItemId,
        sm.ItemId AS IngredientId,
        sm.MovementType,
        sm.Quantity,
        sm.BatchNumber,
        sm.ExpiryDate,
        sm.Reference,
        sm.Reason,
        sm.PerformedBy,
        sm.DateTime,
        i.ItemId,
        i.IngredientName,
        i.Unit
    FROM `CanteenStockMovements` sm
    INNER JOIN `CanteenInventoryItems` i ON sm.ItemId = i.ItemId
    WHERE i.CampusId = p_CampusId
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR i.OutletId = p_OutletId)
    ORDER BY sm.DateTime DESC;
END $$
DELIMITER ;

-- Menu SPs
DROP PROCEDURE IF EXISTS `sp_Canteen_GetAllMenuItems`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetAllMenuItems`(
    IN p_CampusId INT,
    IN p_OutletId INT,
    IN p_CategoryId INT,
    IN p_FoodType VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Status VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_SearchTerm VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    UPDATE `CanteenMenuItems`
    SET RemainingCapacity = DailyCapacity,
        Availability = CASE WHEN Availability = 'SoldOut' THEN 'Available' ELSE Availability END,
        LastResetDate = CURRENT_DATE(),
        UpdatedAt = UTC_TIMESTAMP()
    WHERE (p_CampusId IS NULL OR p_CampusId = 0 OR CampusId = p_CampusId)
      AND (LastResetDate IS NULL OR LastResetDate < CURRENT_DATE());

    SELECT 
        m.*,
        c.CategoryId,
        c.Name,
        co.OutletId,
        co.Name
    FROM `CanteenMenuItems` m
    LEFT JOIN `CanteenCategories` c ON m.CategoryId = c.CategoryId
    LEFT JOIN `CanteenOutlets` co ON m.OutletId = co.OutletId
    WHERE m.CampusId = p_CampusId
      AND (p_OutletId IS NULL OR p_OutletId <= 0 OR m.OutletId = p_OutletId)
      AND (p_CategoryId IS NULL OR p_CategoryId <= 0 OR m.CategoryId = p_CategoryId)
      AND (p_FoodType IS NULL OR p_FoodType = '' OR p_FoodType = 'ALL' OR m.FoodType = p_FoodType)
      AND (p_Status IS NULL OR p_Status = '' OR p_Status = 'ALL' OR m.Status = p_Status)
      AND (p_SearchTerm IS NULL OR p_SearchTerm = '' OR LOWER(m.Name) LIKE CONCAT('%', LOWER(p_SearchTerm), '%') OR LOWER(m.Code) LIKE CONCAT('%', LOWER(p_SearchTerm), '%'))
    ORDER BY m.Code ASC, m.MenuItemId ASC;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_GetMenuItemById`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_GetMenuItemById`(IN p_MenuItemId INT, IN p_CampusId INT)
BEGIN
    UPDATE `CanteenMenuItems`
    SET RemainingCapacity = DailyCapacity,
        Availability = CASE WHEN Availability = 'SoldOut' THEN 'Available' ELSE Availability END,
        LastResetDate = CURRENT_DATE(),
        UpdatedAt = UTC_TIMESTAMP()
    WHERE MenuItemId = p_MenuItemId AND CampusId = p_CampusId
      AND (LastResetDate IS NULL OR LastResetDate < CURRENT_DATE());

    SELECT m.*, co.Name AS OutletName, c.Name AS CategoryName
    FROM `CanteenMenuItems` m
    LEFT JOIN `CanteenCategories` c ON m.CategoryId = c.CategoryId
    LEFT JOIN `CanteenOutlets` co ON m.OutletId = co.OutletId
    WHERE m.MenuItemId = p_MenuItemId AND m.CampusId = p_CampusId
    LIMIT 1;

    SELECT VariantId, MenuItemId, Name, Price FROM `CanteenMenuItemVariants` WHERE MenuItemId = p_MenuItemId;
    SELECT AddonId, MenuItemId, Name, Price FROM `CanteenMenuItemAddons` WHERE MenuItemId = p_MenuItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_DeleteMenuItem`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_DeleteMenuItem`(IN p_MenuItemId INT, IN p_CampusId INT)
BEGIN
    DELETE FROM `CanteenMenuItems` WHERE MenuItemId = p_MenuItemId AND CampusId = p_CampusId;
    SELECT ROW_COUNT() AS DeletedRows;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_ClearMenuItemVariants`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_ClearMenuItemVariants`(IN p_MenuItemId INT)
BEGIN
    DELETE FROM `CanteenMenuItemVariants` WHERE MenuItemId = p_MenuItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_AddMenuItemVariant`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_AddMenuItemVariant`(IN p_MenuItemId INT, IN p_Name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci, IN p_Price DECIMAL(10,2))
BEGIN
    INSERT INTO `CanteenMenuItemVariants` (MenuItemId, Name, Price) VALUES (p_MenuItemId, p_Name, p_Price);
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_ClearMenuItemAddons`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_ClearMenuItemAddons`(IN p_MenuItemId INT)
BEGIN
    DELETE FROM `CanteenMenuItemAddons` WHERE MenuItemId = p_MenuItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_AddMenuItemAddon`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_AddMenuItemAddon`(IN p_MenuItemId INT, IN p_Name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci, IN p_Price DECIMAL(10,2))
BEGIN
    INSERT INTO `CanteenMenuItemAddons` (MenuItemId, Name, Price) VALUES (p_MenuItemId, p_Name, p_Price);
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_ResetDailyMenuCapacity`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_ResetDailyMenuCapacity`(IN p_CampusId INT, IN p_Force BOOLEAN)
BEGIN
    UPDATE `CanteenMenuItems`
    SET RemainingCapacity = DailyCapacity,
        Availability = CASE WHEN Availability = 'SoldOut' THEN 'Available' ELSE Availability END,
        LastResetDate = CURRENT_DATE(),
        UpdatedAt = UTC_TIMESTAMP()
    WHERE (p_CampusId IS NULL OR p_CampusId = 0 OR CampusId = p_CampusId)
      AND (p_Force = TRUE OR LastResetDate IS NULL OR LastResetDate < CURRENT_DATE());

    SELECT ROW_COUNT() AS ResetCount;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_DeductMenuItemCapacity`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_DeductMenuItemCapacity`(IN p_MenuItemId INT, IN p_Quantity INT)
BEGIN
    UPDATE `CanteenMenuItems`
    SET RemainingCapacity = DailyCapacity,
        Availability = CASE WHEN Availability = 'SoldOut' THEN 'Available' ELSE Availability END,
        LastResetDate = CURRENT_DATE(),
        UpdatedAt = UTC_TIMESTAMP()
    WHERE MenuItemId = p_MenuItemId
      AND (LastResetDate IS NULL OR LastResetDate < CURRENT_DATE());

    UPDATE `CanteenMenuItems`
    SET RemainingCapacity = GREATEST(0, RemainingCapacity - p_Quantity),
        HistoricalOrderCount = HistoricalOrderCount + p_Quantity,
        Availability = CASE WHEN (RemainingCapacity - p_Quantity) <= 0 THEN 'SoldOut' ELSE Availability END,
        UpdatedAt = UTC_TIMESTAMP()
    WHERE MenuItemId = p_MenuItemId;

    SELECT MenuItemId, DailyCapacity, RemainingCapacity, Availability, HistoricalOrderCount
    FROM `CanteenMenuItems` WHERE MenuItemId = p_MenuItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_RestoreMenuItemCapacity`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_RestoreMenuItemCapacity`(IN p_MenuItemId INT, IN p_Quantity INT)
BEGIN
    UPDATE `CanteenMenuItems`
    SET RemainingCapacity = LEAST(DailyCapacity, RemainingCapacity + p_Quantity),
        HistoricalOrderCount = GREATEST(0, HistoricalOrderCount - p_Quantity),
        Availability = CASE WHEN Availability = 'SoldOut' AND (RemainingCapacity + p_Quantity) > 0 THEN 'Available' ELSE Availability END,
        UpdatedAt = UTC_TIMESTAMP()
    WHERE MenuItemId = p_MenuItemId;

    SELECT MenuItemId, DailyCapacity, RemainingCapacity, Availability, HistoricalOrderCount
    FROM `CanteenMenuItems` WHERE MenuItemId = p_MenuItemId;
END $$
DELIMITER ;

DROP PROCEDURE IF EXISTS `sp_Canteen_UpdateOrderStatus`;
DELIMITER $$
CREATE PROCEDURE `sp_Canteen_UpdateOrderStatus`(
    IN p_OrderId VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_Status VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_CancellationReason TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    UPDATE `CanteenOrders`
    SET Status = p_Status,
        CancellationReason = CASE WHEN p_CancellationReason IS NOT NULL THEN p_CancellationReason ELSE CancellationReason END,
        UpdatedAt = UTC_TIMESTAMP()
    WHERE OrderId = p_OrderId;

    INSERT INTO `CanteenOrderTimelines` (OrderId, Status, Note, Timestamp)
    VALUES (p_OrderId, p_Status, CONCAT('Order status transitioned to ', p_Status), UTC_TIMESTAMP());

    SELECT OrderId, CampusId, OutletId, Status, CancellationReason, UpdatedAt
    FROM `CanteenOrders`
    WHERE OrderId = p_OrderId;
END $$
DELIMITER ;


-- ============================================================================
-- CANTEEN ROLES AND PERMISSION MODULES (BTech role model)
-- ============================================================================

-- Non-destructive RBAC. Seed roles per active college, not as global roles.
-- Existing roles/permissions are not changed, and no user is assigned a role.
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES
    ('canteen-management', 1), ('canteen-ordering', 1), ('canteen-dashboard', 1),
    ('canteen-menu', 1), ('canteen-orders', 1), ('canteen-outlets', 1),
    ('canteen-categories', 1), ('canteen-inventory', 1), ('canteen-kitchen', 1),
    ('canteen-reports', 1), ('canteen-feedback', 1), ('canteen-wallets', 1),
    ('canteen-settings', 1), ('canteen-pos', 1)
;

INSERT INTO `roles` (`college_id`, `role_name`, `role_code`, `description`, `status`, `category`, `is_system`)
SELECT c.college_id, 'Canteen Manager', 'CANTEEN_MANAGER',
       'Full canteen operations, outlets, orders, menu and inventory', 1, 'NON_TEACHING', 0
FROM `colleges` c
WHERE c.status = 1 AND c.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM `roles` r WHERE r.scope_college_id = c.college_id AND r.role_code = 'CANTEEN_MANAGER')
  AND NOT EXISTS (SELECT 1 FROM `roles` r WHERE r.scope_college_id = c.college_id AND r.role_name = 'Canteen Manager');

INSERT INTO `roles` (`college_id`, `role_name`, `role_code`, `description`, `status`, `category`, `is_system`)
SELECT c.college_id, 'Canteen Chef', 'CANTEEN_STAFF',
       'Kitchen preparation and assigned stock requests', 1, 'NON_TEACHING', 0
FROM `colleges` c
WHERE c.status = 1 AND c.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM `roles` r WHERE r.scope_college_id = c.college_id AND r.role_code = 'CANTEEN_STAFF')
  AND NOT EXISTS (SELECT 1 FROM `roles` r WHERE r.scope_college_id = c.college_id AND r.role_name = 'Canteen Chef');

INSERT INTO `roles` (`college_id`, `role_name`, `role_code`, `description`, `status`, `category`, `is_system`)
SELECT c.college_id, 'Cashier', 'CASHIER',
       'Canteen POS billing and counter orders', 1, 'NON_TEACHING', 0
FROM `colleges` c
WHERE c.status = 1 AND c.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM `roles` r WHERE r.scope_college_id = c.college_id AND r.role_code = 'CASHIER')
  AND NOT EXISTS (SELECT 1 FROM `roles` r WHERE r.scope_college_id = c.college_id AND r.role_name = 'Cashier');

-- Read-only by default. Review can_create/can_edit grants with the College Admin.
INSERT INTO `role_permissions`
    (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`)
SELECT r.role_id, r.college_id, spec.module_key, 1, 0, 0, 0, 0
FROM `roles` r
INNER JOIN (
    SELECT 'CANTEEN_MANAGER' AS role_code, 'canteen-management' AS module_key
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-ordering'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-dashboard'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-menu'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-orders'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-outlets'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-categories'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-inventory'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-kitchen'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-reports'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-feedback'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-wallets'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-settings'
    UNION ALL SELECT 'CANTEEN_MANAGER', 'canteen-pos'
    UNION ALL SELECT 'CANTEEN_STAFF', 'canteen-kitchen'
    UNION ALL SELECT 'CANTEEN_STAFF', 'canteen-orders'
    UNION ALL SELECT 'CANTEEN_STAFF', 'canteen-menu'
    UNION ALL SELECT 'CANTEEN_STAFF', 'canteen-inventory'
    UNION ALL SELECT 'CASHIER', 'canteen-pos'
    UNION ALL SELECT 'CASHIER', 'canteen-orders'
    UNION ALL SELECT 'CASHIER', 'canteen-wallets'
    UNION ALL SELECT 'CASHIER', 'canteen-reports'
) AS spec ON spec.role_code = r.role_code
WHERE r.college_id IS NOT NULL AND r.status = 1 AND r.deleted_at IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM `role_permissions` rp
      WHERE rp.role_id = r.role_id AND rp.module_key = spec.module_key
        AND rp.scope_college_id = r.college_id
  );
