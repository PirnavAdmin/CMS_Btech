CREATE TABLE IF NOT EXISTS transport_gps_logs (
    gps_log_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    vehicle_id BIGINT NOT NULL,
    trip_id BIGINT NULL,
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    speed_kmh DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    location_label VARCHAR(200) NULL,
    recorded_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    recorded_by BIGINT NULL,
    KEY ix_transport_gps_vehicle (college_id, vehicle_id, recorded_at),
    CONSTRAINT fk_transport_gps_vehicle FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles (vehicle_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_notifications (
    notification_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    student_id BIGINT NULL,
    trip_id BIGINT NULL,
    title VARCHAR(150) NOT NULL,
    message VARCHAR(500) NOT NULL,
    event_type VARCHAR(50) NOT NULL DEFAULT 'TRIP_UPDATE',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ix_transport_notif_college (college_id, student_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
