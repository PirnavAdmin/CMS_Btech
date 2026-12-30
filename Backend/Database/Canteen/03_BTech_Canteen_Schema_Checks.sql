-- READ-ONLY checks: run inside each BTech college tenant database.
SELECT DATABASE() AS tenant_database;
SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'Canteen%' ORDER BY TABLE_NAME;
SELECT ROUTINE_NAME FROM information_schema.routines WHERE routine_schema = DATABASE() AND ROUTINE_TYPE='PROCEDURE' AND ROUTINE_NAME LIKE 'sp_Canteen_%' ORDER BY ROUTINE_NAME;
SELECT role_code, role_name FROM roles WHERE role_code IN ('CANTEEN_MANAGER','CANTEEN_STAFF','CASHIER');
SELECT module_key FROM permission_modules WHERE module_key LIKE 'canteen%';
