-- Test tenant only. Set @inventory_college_id and @inventory_campus_id
-- in this session before running. Use campus ID 0 for college-wide mode.
-- Demo-prefixed records are inserted once. Existing records are preserved.

START TRANSACTION;

INSERT INTO inventory_categories (college_id, campus_id, code, name)
SELECT @inventory_college_id, @inventory_campus_id, demo.code, demo.name
FROM (
    SELECT 'DEMO-FURN' AS code, 'Demo Furniture' AS name
    UNION ALL SELECT 'DEMO-IT', 'Demo IT Equipment'
    UNION ALL SELECT 'DEMO-SUPPLIES', 'Demo Office Supplies'
) demo
WHERE @inventory_college_id > 0 AND @inventory_campus_id >= 0
ON DUPLICATE KEY UPDATE code = inventory_categories.code;

INSERT INTO inventory_locations (college_id, campus_id, code, name)
SELECT @inventory_college_id, @inventory_campus_id, demo.code, demo.name
FROM (
    SELECT 'DEMO-STORE' AS code, 'Demo Main Store' AS name
    UNION ALL SELECT 'DEMO-LAB', 'Demo Computer Lab'
    UNION ALL SELECT 'DEMO-OFFICE', 'Demo Admin Office'
) demo
WHERE @inventory_college_id > 0 AND @inventory_campus_id >= 0
ON DUPLICATE KEY UPDATE code = inventory_locations.code;

INSERT INTO inventory_items
    (college_id, campus_id, item_code, name, item_type, category_id, unit, reorder_level, description)
SELECT c.college_id, c.campus_id, demo.item_code, demo.item_name, demo.item_type, c.category_id,
       demo.unit, demo.reorder_level, 'Sample CMS inventory record'
FROM (
    SELECT 'DEMO-CHAIR' AS item_code, 'Classroom Chair' AS item_name, 'ASSET' AS item_type,
        'DEMO-FURN' AS category_code, 'piece' AS unit, 5 AS reorder_level
    UNION ALL SELECT 'DEMO-DESK', 'Classroom Desk', 'ASSET', 'DEMO-FURN', 'piece', 3
    UNION ALL SELECT 'DEMO-MONITOR', '24-inch Monitor', 'ASSET', 'DEMO-IT', 'piece', 2
    UNION ALL SELECT 'DEMO-MOUSE', 'USB Mouse', 'ASSET', 'DEMO-IT', 'piece', 4
    UNION ALL SELECT 'DEMO-PAPER', 'A4 Paper Ream', 'CONSUMABLE', 'DEMO-SUPPLIES', 'ream', 10
    UNION ALL SELECT 'DEMO-MARKER', 'Whiteboard Marker', 'CONSUMABLE', 'DEMO-SUPPLIES', 'piece', 8
) demo
JOIN inventory_categories c ON c.code = demo.category_code
    AND c.college_id = @inventory_college_id AND c.campus_id = @inventory_campus_id
ON DUPLICATE KEY UPDATE item_id = inventory_items.item_id;

COMMIT;

SELECT item_id, item_code, name, item_type, category_id
FROM inventory_items
WHERE college_id=@inventory_college_id AND campus_id=@inventory_campus_id AND item_code LIKE 'DEMO-%'
ORDER BY item_id;

SELECT location_id, code, name
FROM inventory_locations
WHERE college_id=@inventory_college_id AND campus_id=@inventory_campus_id AND code LIKE 'DEMO-%'
ORDER BY location_id;
