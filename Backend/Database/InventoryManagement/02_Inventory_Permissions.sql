-- Run in the database used by ModulePermissionMiddleware.
-- Set @inventory_college_id to the intended college in this same SQL session.
-- Existing module status and role-permission decisions are preserved.

START TRANSACTION;

INSERT INTO permission_modules (module_key, status)
VALUES ('inventory_management', 1)
ON DUPLICATE KEY UPDATE module_key = permission_modules.module_key;

INSERT INTO role_permissions (role_id, college_id, module_key, can_view, can_create, can_edit, can_delete, can_export)
SELECT r.role_id, @inventory_college_id, 'inventory_management', 1, 1, 1, 0, 0
FROM roles r
JOIN colleges c ON c.college_id = @inventory_college_id AND c.deleted_at IS NULL
WHERE @inventory_college_id > 0
  AND r.status = 1 AND r.deleted_at IS NULL
  AND (r.college_id IS NULL OR r.college_id = @inventory_college_id)
  AND UPPER(REPLACE(REPLACE(TRIM(r.role_code), '-', '_'), ' ', '_')) IN
      ('COLLEGE_ADMIN','ADMIN','ADMINISTRATOR','COLLEGEADMIN','COLLEGE_ADMINISTRATOR')
ON DUPLICATE KEY UPDATE role_id = role_permissions.role_id;

COMMIT;

SELECT r.role_code, rp.college_id, rp.can_view, rp.can_create, rp.can_edit
FROM role_permissions rp
JOIN roles r ON r.role_id = rp.role_id
WHERE rp.college_id = @inventory_college_id AND rp.module_key = 'inventory_management';
