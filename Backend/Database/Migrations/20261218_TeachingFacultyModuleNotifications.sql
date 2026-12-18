-- Central, tenant-scoped notification inbox for teaching faculty.
-- Admin workflows should insert one row per affected faculty, never broadcast by role.
CREATE TABLE IF NOT EXISTS faculty_module_notifications (
    notification_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    faculty_id BIGINT NOT NULL,
    module_key VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    target_route VARCHAR(300) NULL,
    entity_type VARCHAR(80) NULL,
    entity_id BIGINT NULL,
    notification_status VARCHAR(20) NOT NULL DEFAULT 'UNREAD',
    created_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at DATETIME NULL,
    updated_at DATETIME NULL,
    updated_by BIGINT NULL,
    PRIMARY KEY (notification_id),
    KEY ix_faculty_module_notifications_recipient (college_id, faculty_id, notification_status, created_at),
    KEY ix_faculty_module_notifications_entity (college_id, module_key, entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS student_module_notifications (
    notification_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    module_key VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    target_route VARCHAR(300) NULL,
    entity_type VARCHAR(80) NULL,
    entity_id BIGINT NULL,
    notification_status VARCHAR(20) NOT NULL DEFAULT 'UNREAD',
    created_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at DATETIME NULL,
    updated_at DATETIME NULL,
    updated_by BIGINT NULL,
    PRIMARY KEY (notification_id),
    KEY ix_student_module_notifications_recipient (college_id, student_id, notification_status, created_at),
    KEY ix_student_module_notifications_entity (college_id, module_key, entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
