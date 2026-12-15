-- Register the Inventory permission so Super Admin can assign it from Module Permissions.
-- This migration registers a module only. It does not grant any role access.

INSERT INTO permission_modules (module_key, status)
VALUES ('inventory_management', 1)
ON DUPLICATE KEY UPDATE module_key = permission_modules.module_key;
