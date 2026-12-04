-- Lab Assistant schema, permission module, and stored procedures.

CREATE TABLE IF NOT EXISTS lab_assistant_assignments (
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (college_id, user_id, classroom_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_equipment (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    asset_code VARCHAR(60) NOT NULL,
    name VARCHAR(160) NOT NULL,
    brand VARCHAR(100) NOT NULL DEFAULT '',
    model VARCHAR(100) NOT NULL DEFAULT '',
    serial VARCHAR(100) NOT NULL DEFAULT '',
    quantity INT UNSIGNED NOT NULL DEFAULT 1,
    condition_label VARCHAR(40) NOT NULL DEFAULT 'Good',
    availability VARCHAR(40) NOT NULL DEFAULT 'Available',
    UNIQUE KEY (college_id, asset_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_consumables (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    item VARCHAR(160) NOT NULL,
    category VARCHAR(100) NOT NULL,
    available INT UNSIGNED NOT NULL DEFAULT 0,
    used INT UNSIGNED NOT NULL DEFAULT 0,
    minimum INT UNSIGNED NOT NULL DEFAULT 0,
    UNIQUE KEY (college_id, classroom_id, item)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_stock_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    consumable_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (consumable_id) REFERENCES lab_consumables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_stock_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    consumable_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Pending review',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (consumable_id) REFERENCES lab_consumables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_maintenance_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    equipment_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    priority VARCHAR(20) NOT NULL,
    description VARCHAR(2000) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Pending',
    technician VARCHAR(160) NULL,
    resolution VARCHAR(2000) NULL,
    image_type VARCHAR(40) NULL,
    image_data MEDIUMBLOB NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (equipment_id) REFERENCES lab_equipment(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_practical_templates (
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    required_systems INT UNSIGNED NOT NULL DEFAULT 0,
    materials JSON NOT NULL,
    checklist JSON NOT NULL,
    PRIMARY KEY (college_id, classroom_id, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_practical_progress (
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    entry_id BIGINT NOT NULL,
    session_date DATE NOT NULL,
    checked_steps JSON NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (college_id, classroom_id, entry_id, session_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_safety_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    item VARCHAR(160) NOT NULL,
    UNIQUE KEY (college_id, classroom_id, item)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_safety_inspections (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    period VARCHAR(20) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Submitted for supervisor review',
    results JSON NOT NULL,
    image_type VARCHAR(40) NULL,
    image_data MEDIUMBLOB NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY (college_id, classroom_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO permission_modules (module_key, status)
SELECT 'lab_operations', 1
WHERE NOT EXISTS (SELECT 1 FROM permission_modules WHERE module_key = 'lab_operations');

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_lab_assigned_rooms$$
CREATE PROCEDURE sp_lab_assigned_rooms(IN p_college BIGINT, IN p_actor BIGINT)
BEGIN
    SELECT a.classroom_id FROM lab_assistant_assignments a
        JOIN classrooms c ON c.classroom_id = a.classroom_id AND c.college_id = a.college_id
        WHERE a.college_id = p_college AND a.user_id = p_actor AND c.deleted_at IS NULL;
END$$

DROP PROCEDURE IF EXISTS sp_lab_laboratories$$
CREATE PROCEDURE sp_lab_laboratories(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT classroom_id id, classroom_name name, classroom_code room, capacity,
           building_block block, floor_name floor, IF(status = 1, 'Available', 'Unavailable') availability
    FROM classrooms WHERE college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR)) ORDER BY classroom_code;
END$$

DROP PROCEDURE IF EXISTS sp_lab_equipment$$
CREATE PROCEDURE sp_lab_equipment(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT e.id, e.asset_code assetCode, e.name, e.brand, e.model, e.serial, e.quantity,
           c.classroom_name location, e.condition_label `condition`, e.availability
    FROM lab_equipment e JOIN classrooms c ON c.classroom_id = e.classroom_id
    WHERE e.college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(e.classroom_id AS CHAR)) ORDER BY e.asset_code;
END$$

DROP PROCEDURE IF EXISTS sp_lab_stock$$
CREATE PROCEDURE sp_lab_stock(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT id, classroom_id classroomId, item, category, available, used, minimum,
           IF(available <= minimum, 'Low Stock', 'In Stock') status
    FROM lab_consumables WHERE college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR)) ORDER BY item, id;
END$$

DROP PROCEDURE IF EXISTS sp_lab_stock_requests$$
CREATE PROCEDURE sp_lab_stock_requests(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT r.id, s.item, r.quantity, r.reason, r.status, r.created_at requested
    FROM lab_stock_requests r JOIN lab_consumables s ON s.id = r.consumable_id
    WHERE s.college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(s.classroom_id AS CHAR)) ORDER BY r.id DESC LIMIT 200;
END$$

DROP PROCEDURE IF EXISTS sp_lab_maintenance_requests$$
CREATE PROCEDURE sp_lab_maintenance_requests(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT r.id, e.id equipmentId, e.name item, c.classroom_name lab, r.priority, r.description,
           r.created_at reported, r.status, r.technician, r.resolution, r.image_data IS NOT NULL hasImage
    FROM lab_maintenance_requests r JOIN lab_equipment e ON e.id = r.equipment_id
    JOIN classrooms c ON c.classroom_id = e.classroom_id
    WHERE e.college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(e.classroom_id AS CHAR)) ORDER BY r.id DESC LIMIT 200;
END$$

DROP PROCEDURE IF EXISTS sp_lab_safety_items$$
CREATE PROCEDURE sp_lab_safety_items(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT s.id, s.classroom_id classroomId, s.item, c.classroom_name area
    FROM lab_safety_items s JOIN classrooms c ON c.classroom_id = s.classroom_id
    WHERE s.college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(s.classroom_id AS CHAR)) ORDER BY s.classroom_id, s.id;
END$$

DROP PROCEDURE IF EXISTS sp_lab_safety_history$$
CREATE PROCEDURE sp_lab_safety_history(IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT id, classroom_id classroomId, created_at date, period, user_id inspectorId,
           status, JSON_LENGTH(results) items, image_data IS NOT NULL hasEvidence
    FROM lab_safety_inspections WHERE college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR))
    ORDER BY id DESC LIMIT 200;
END$$

DROP PROCEDURE IF EXISTS sp_lab_checked_steps$$
CREATE PROCEDURE sp_lab_checked_steps(IN p_collegeid BIGINT, IN p_classroomid BIGINT, IN p_timetableentryid BIGINT, IN p_sessiondate DATE)
BEGIN
    SELECT checked_steps FROM lab_practical_progress WHERE college_id = p_collegeid
              AND classroom_id = p_classroomid AND entry_id = p_timetableentryid AND session_date = p_sessiondate;
END$$

DROP PROCEDURE IF EXISTS sp_lab_decrement_stock$$
CREATE PROCEDURE sp_lab_decrement_stock(IN p_quantity INT, IN p_id BIGINT, IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    UPDATE lab_consumables SET available = available - p_quantity, used = used + p_quantity
    WHERE id = p_id AND college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR)) AND available >= p_quantity;
    SELECT ROW_COUNT();
END$$

DROP PROCEDURE IF EXISTS sp_lab_insert_usage$$
CREATE PROCEDURE sp_lab_insert_usage(IN p_id BIGINT, IN p_userid BIGINT, IN p_quantity INT)
BEGIN
    INSERT INTO lab_stock_transactions (consumable_id, user_id, quantity) VALUES (p_id, p_userid, p_quantity);
    SELECT LAST_INSERT_ID();
END$$

DROP PROCEDURE IF EXISTS sp_lab_insert_stock_request$$
CREATE PROCEDURE sp_lab_insert_stock_request(IN p_userid BIGINT, IN p_quantity INT, IN p_reason VARCHAR(1000), IN p_id BIGINT, IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    INSERT INTO lab_stock_requests (consumable_id, user_id, quantity, reason)
    SELECT id, p_userid, p_quantity, p_reason FROM lab_consumables
    WHERE id = p_id AND college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR));
    SELECT IF(ROW_COUNT() = 1, LAST_INSERT_ID(), 0);
END$$

DROP PROCEDURE IF EXISTS sp_lab_lock_equipment$$
CREATE PROCEDURE sp_lab_lock_equipment(IN p_equipmentid BIGINT, IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT id FROM lab_equipment WHERE id = p_equipmentid AND college_id = p_collegeid
      AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR)) FOR UPDATE;
END$$

DROP PROCEDURE IF EXISTS sp_lab_insert_maintenance$$
CREATE PROCEDURE sp_lab_insert_maintenance(IN p_equipmentid BIGINT, IN p_userid BIGINT, IN p_priority VARCHAR(20), IN p_description VARCHAR(2000), IN p_imagetype VARCHAR(40), IN p_imagedata MEDIUMBLOB)
BEGIN
    INSERT INTO lab_maintenance_requests (equipment_id, user_id, priority, description, image_type, image_data)
    VALUES (p_equipmentid, p_userid, p_priority, p_description, p_imagetype, p_imagedata);
    SELECT LAST_INSERT_ID();
END$$

DROP PROCEDURE IF EXISTS sp_lab_mark_equipment_damaged$$
CREATE PROCEDURE sp_lab_mark_equipment_damaged(IN p_equipmentid BIGINT)
BEGIN
    UPDATE lab_equipment SET condition_label = 'Needs Repair', availability = 'Unavailable' WHERE id = p_equipmentid;
END$$

DROP PROCEDURE IF EXISTS sp_lab_save_progress$$
CREATE PROCEDURE sp_lab_save_progress(IN p_collegeid BIGINT, IN p_classroomid BIGINT, IN p_id BIGINT, IN p_date DATE, IN p_steps JSON, IN p_userid BIGINT)
BEGIN
    INSERT INTO lab_practical_progress (college_id, classroom_id, entry_id, session_date, checked_steps, user_id)
    VALUES (p_collegeid, p_classroomid, p_id, p_date, p_steps, p_userid)
    ON DUPLICATE KEY UPDATE checked_steps = p_steps, user_id = p_userid;
END$$

DROP PROCEDURE IF EXISTS sp_lab_maintenance_photo$$
CREATE PROCEDURE sp_lab_maintenance_photo(IN p_id BIGINT, IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT r.image_type ContentType, r.image_data Bytes
    FROM lab_maintenance_requests r JOIN lab_equipment e ON e.id = r.equipment_id
    WHERE r.id = p_id AND e.college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(e.classroom_id AS CHAR)) AND r.image_data IS NOT NULL;
END$$

DROP PROCEDURE IF EXISTS sp_lab_safety_item_ids$$
CREATE PROCEDURE sp_lab_safety_item_ids(IN p_collegeid BIGINT, IN p_classroomid BIGINT)
BEGIN
    SELECT id FROM lab_safety_items WHERE college_id = p_collegeid AND classroom_id = p_classroomid;
END$$

DROP PROCEDURE IF EXISTS sp_lab_insert_inspection$$
CREATE PROCEDURE sp_lab_insert_inspection(IN p_collegeid BIGINT, IN p_classroomid BIGINT, IN p_userid BIGINT, IN p_period VARCHAR(20), IN p_status VARCHAR(40), IN p_results JSON, IN p_imagetype VARCHAR(40), IN p_imagedata MEDIUMBLOB)
BEGIN
    INSERT INTO lab_safety_inspections (college_id, classroom_id, user_id, period, status, results, image_type, image_data)
    VALUES (p_collegeid, p_classroomid, p_userid, p_period, p_status, p_results, p_imagetype, p_imagedata);
    SELECT LAST_INSERT_ID();
END$$

DROP PROCEDURE IF EXISTS sp_lab_inspection_details$$
CREATE PROCEDURE sp_lab_inspection_details(IN p_id BIGINT, IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT id, classroom_id ClassroomId, created_at Date, user_id InspectorId, period, status, results,
           image_data IS NOT NULL HasEvidence
    FROM lab_safety_inspections WHERE id = p_id AND college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR));
END$$

DROP PROCEDURE IF EXISTS sp_lab_inspection_photo$$
CREATE PROCEDURE sp_lab_inspection_photo(IN p_id BIGINT, IN p_collegeid BIGINT, IN p_roomidsjson JSON)
BEGIN
    SELECT image_type ContentType, image_data Bytes FROM lab_safety_inspections
    WHERE id = p_id AND college_id = p_collegeid AND JSON_CONTAINS(p_roomidsjson, CAST(classroom_id AS CHAR)) AND image_data IS NOT NULL;
END$$

DROP PROCEDURE IF EXISTS sp_lab_practical_template$$
CREATE PROCEDURE sp_lab_practical_template(IN p_collegeid BIGINT, IN p_classroomid BIGINT, IN p_subjectid BIGINT)
BEGIN
    SELECT required_systems RequiredSystems, materials, checklist FROM lab_practical_templates
    WHERE college_id = p_collegeid AND classroom_id = p_classroomid AND subject_id = p_subjectid;
END$$

DELIMITER ;
