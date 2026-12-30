-- Tenant only. Some installations already have the September group columns.
SET @group_fields = (
    SELECT GROUP_CONCAT(CONCAT('ADD COLUMN ', f.col_name, ' ', f.col_type) ORDER BY f.col_name SEPARATOR ', ')
    FROM (
        SELECT 'elective_type' col_name, 'VARCHAR(50) NULL' col_type
        UNION ALL SELECT 'credits', 'DECIMAL(5,2) NULL'
        UNION ALL SELECT 'selection_start_date', 'DATE NULL'
        UNION ALL SELECT 'selection_end_date', 'DATE NULL'
    ) f
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema=DATABASE() AND c.table_name='elective_groups' AND c.column_name=f.col_name
    )
);
SET @group_ddl = IFNULL(CONCAT('ALTER TABLE elective_groups ', @group_fields), 'SELECT 1');
PREPARE group_fields_stmt FROM @group_ddl;
EXECUTE group_fields_stmt;
DEALLOCATE PREPARE group_fields_stmt;
