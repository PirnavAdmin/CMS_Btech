CREATE TABLE IF NOT EXISTS college_admin_full_access (
    role_id BIGINT NOT NULL,
    college_id BIGINT NOT NULL,
    granted_by BIGINT NOT NULL,
    PRIMARY KEY (role_id, college_id)
) ENGINE=InnoDB;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_GrantNewModuleToFullAccessCollegeAdmins$$
CREATE PROCEDURE sp_GrantNewModuleToFullAccessCollegeAdmins(IN p_module_key VARCHAR(100))
BEGIN
    INSERT INTO role_permissions (
        role_id, college_id, module_key, can_view, can_create, can_edit, can_delete, can_export, created_by
    )
    SELECT f.role_id, f.college_id, p_module_key, 1, 1, 1, 1, 1, f.granted_by
    FROM college_admin_full_access f
    JOIN roles r ON r.role_id = f.role_id AND r.role_code = 'COLLEGE_ADMIN'
        AND r.status = 1 AND r.deleted_at IS NULL AND (r.college_id IS NULL OR r.college_id = f.college_id)
    JOIN colleges c ON c.college_id = f.college_id AND c.deleted_at IS NULL
    ON DUPLICATE KEY UPDATE can_view = 1, can_create = 1, can_edit = 1, can_delete = 1, can_export = 1;
END$$

DROP TRIGGER IF EXISTS trg_PermissionModuleFullAccessInsert$$
CREATE TRIGGER trg_PermissionModuleFullAccessInsert AFTER INSERT ON permission_modules
FOR EACH ROW
BEGIN
    IF NEW.status = 1 THEN
        CALL sp_GrantNewModuleToFullAccessCollegeAdmins(NEW.module_key);
    END IF;
END$$

DROP TRIGGER IF EXISTS trg_PermissionModuleFullAccessActivate$$
CREATE TRIGGER trg_PermissionModuleFullAccessActivate AFTER UPDATE ON permission_modules
FOR EACH ROW
BEGIN
    IF NEW.status = 1 AND (OLD.status <> 1 OR OLD.module_key <> NEW.module_key) THEN
        CALL sp_GrantNewModuleToFullAccessCollegeAdmins(NEW.module_key);
    END IF;
END$$

DELIMITER ;
