-- CMS_BTECH: Optional RBAC scaffolding from Inter canteen screens for BTech tenant DB.
-- Run only in a college TENANT DB after confirming roles and permission_modules conventions.
-- Existing rows are not overwritten. No user is assigned to a new role automatically.

INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-management', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-ordering', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-dashboard', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-menu', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-orders', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-outlets', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-categories', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-inventory', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-kitchen', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-reports', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-feedback', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-wallets', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-settings', 1);
INSERT IGNORE INTO `permission_modules` (`module_key`, `status`) VALUES ('canteen-pos', 1);

INSERT INTO `roles` (`role_name`, `role_code`, `description`, `status`, `category`, `is_system`) 
SELECT 'Canteen Manager', 'CANTEEN_MANAGER', 'Full canteen operations, outlets, orders, menu and inventory', 1, 'NON_TEACHING', 0
WHERE NOT EXISTS (SELECT 1 FROM `roles` WHERE `role_code` = 'CANTEEN_MANAGER');

INSERT INTO `roles` (`role_name`, `role_code`, `description`, `status`, `category`, `is_system`) 
SELECT 'Canteen Chef', 'CANTEEN_STAFF', 'Kitchen preparation and assigned stock requests', 1, 'NON_TEACHING', 0
WHERE NOT EXISTS (SELECT 1 FROM `roles` WHERE `role_code` = 'CANTEEN_STAFF');

INSERT INTO `roles` (`role_name`, `role_code`, `description`, `status`, `category`, `is_system`) 
SELECT 'Cashier', 'CASHIER', 'Canteen POS billing and counter orders', 1, 'NON_TEACHING', 0
WHERE NOT EXISTS (SELECT 1 FROM `roles` WHERE `role_code` = 'CASHIER');

-- BTech role_permissions uses module_key + action flags, unlike Inter Permissions/RoleModules.
-- Insert read permissions for the canteen portal modules. Review privileges before granting write actions.
-- Explicit write access is deliberately not auto-granted for security.

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-management', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-management' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-ordering', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-ordering' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-dashboard', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-dashboard' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-menu', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-menu' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-orders', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-orders' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-outlets', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-outlets' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-categories', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-categories' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-inventory', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-inventory' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-kitchen', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-kitchen' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-reports', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-reports' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-feedback', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-feedback' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-wallets', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-wallets' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-settings', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-settings' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-pos', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_MANAGER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-pos' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-kitchen', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_STAFF' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-kitchen' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-orders', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_STAFF' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-orders' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-menu', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_STAFF' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-menu' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-inventory', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CANTEEN_STAFF' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-inventory' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-pos', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CASHIER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-pos' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-orders', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CASHIER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-orders' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-wallets', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CASHIER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-wallets' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

INSERT INTO `role_permissions` (`role_id`, `college_id`, `module_key`, `can_view`, `can_create`, `can_edit`, `can_delete`, `can_export`) 
SELECT r.`role_id`, r.`college_id`, 'canteen-reports', 1, 0, 0, 0, 0 FROM `roles` r
WHERE r.`role_code` = 'CASHIER' AND NOT EXISTS (SELECT 1 FROM `role_permissions` rp WHERE rp.`role_id` = r.`role_id` AND rp.`module_key` = 'canteen-reports' AND rp.`scope_college_id` = IFNULL(r.`college_id`, 0));

