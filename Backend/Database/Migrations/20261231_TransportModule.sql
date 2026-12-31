-- Transport Management Module (Phase 1-3 Core Schema)
-- Tenant-scoped tables matching B.Tech CMS conventions.

CREATE TABLE IF NOT EXISTS transport_routes (
    route_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    route_number VARCHAR(50) NOT NULL,
    route_code VARCHAR(50) NULL,
    route_name VARCHAR(150) NOT NULL,
    start_location VARCHAR(200) NOT NULL,
    end_location VARCHAR(200) NOT NULL,
    distance_km DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    estimated_duration_minutes INT NOT NULL DEFAULT 30,
    min_range_km DECIMAL(10,2) NOT NULL DEFAULT 5.00,
    non_ac_base_fare DECIMAL(10,2) NOT NULL DEFAULT 1000.00,
    non_ac_rate_per_km DECIMAL(10,2) NOT NULL DEFAULT 100.00,
    ac_base_fare DECIMAL(10,2) NOT NULL DEFAULT 1200.00,
    ac_rate_per_km DECIMAL(10,2) NOT NULL DEFAULT 150.00,
    default_monthly_fee DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    description VARCHAR(500) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_routes_college_campus (college_id, campus_id, is_active, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_pickup_points (
    pickup_point_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    route_id BIGINT NOT NULL,
    stop_name VARCHAR(150) NOT NULL,
    stop_address VARCHAR(500) NULL,
    stop_order INT NOT NULL DEFAULT 1,
    pickup_time TIME NULL,
    drop_time TIME NULL,
    distance_from_college DECIMAL(10,2) NULL,
    monthly_fee DECIMAL(18,2) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_pickup_points_route (college_id, route_id, stop_order, deleted_at),
    CONSTRAINT fk_transport_pickup_route FOREIGN KEY (route_id)
        REFERENCES transport_routes (route_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_vehicles (
    vehicle_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    vehicle_number VARCHAR(50) NOT NULL,
    registration_number VARCHAR(100) NULL,
    vehicle_name VARCHAR(120) NULL,
    vehicle_type VARCHAR(50) NOT NULL DEFAULT 'Bus',
    capacity INT NOT NULL DEFAULT 40,
    maximum_capacity INT NULL,
    make VARCHAR(100) NULL,
    model VARCHAR(100) NULL,
    year_of_manufacture INT NULL,
    is_ac TINYINT(1) NOT NULL DEFAULT 0,
    gps_device_id VARCHAR(100) NULL,
    insurance_number VARCHAR(100) NULL,
    insurance_expiry DATE NULL,
    fitness_expiry DATE NULL,
    pollution_expiry DATE NULL,
    road_tax_expiry DATE NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_vehicles_college_campus (college_id, campus_id, is_active, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_drivers (
    driver_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    staff_id BIGINT NULL,
    user_id BIGINT NULL,
    employee_id VARCHAR(50) NULL,
    driver_name VARCHAR(150) NOT NULL,
    license_no VARCHAR(100) NULL,
    license_expiry DATE NULL,
    mobile_no VARCHAR(20) NULL,
    alternate_mobile_no VARCHAR(20) NULL,
    email VARCHAR(150) NULL,
    address VARCHAR(500) NULL,
    experience_years INT NULL,
    blood_group VARCHAR(10) NULL,
    emergency_contact_name VARCHAR(100) NULL,
    emergency_contact_number VARCHAR(20) NULL,
    assigned_vehicle_id BIGINT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_drivers_college_staff (college_id, campus_id, staff_id, is_active, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_attendants (
    attendant_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    staff_id BIGINT NULL,
    user_id BIGINT NULL,
    employee_id VARCHAR(50) NULL,
    attendant_name VARCHAR(150) NOT NULL,
    mobile_no VARCHAR(20) NULL,
    email VARCHAR(150) NULL,
    address VARCHAR(500) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_attendants_college_staff (college_id, campus_id, staff_id, is_active, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_vehicle_assignments (
    assignment_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    vehicle_id BIGINT NOT NULL,
    route_id BIGINT NOT NULL,
    driver_id BIGINT NOT NULL,
    attendant_id BIGINT NULL,
    effective_from DATE NULL,
    effective_to DATE NULL,
    remarks VARCHAR(500) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_va_college (college_id, campus_id, is_active, deleted_at),
    CONSTRAINT fk_transport_va_vehicle FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles (vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_transport_va_route FOREIGN KEY (route_id) REFERENCES transport_routes (route_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_transport_va_driver FOREIGN KEY (driver_id) REFERENCES transport_drivers (driver_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS student_transport_assignments (
    student_transport_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    student_id BIGINT NOT NULL,
    academic_year_id BIGINT NULL,
    route_id BIGINT NOT NULL,
    pickup_point_id BIGINT NULL,
    vehicle_assignment_id BIGINT NULL,
    transport_type VARCHAR(20) NOT NULL DEFAULT 'BOTH',
    monthly_fee DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    effective_from DATE NULL,
    effective_to DATE NULL,
    remarks VARCHAR(500) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_student_transport_college_student (college_id, student_id, is_active, deleted_at),
    KEY ix_student_transport_route (college_id, route_id, is_active, deleted_at),
    CONSTRAINT fk_student_transport_route FOREIGN KEY (route_id) REFERENCES transport_routes (route_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_fees (
    transport_fee_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    student_transport_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    academic_year_id BIGINT NULL,
    fee_period VARCHAR(50) NOT NULL,
    amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    balance_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    due_date DATE NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Pending',
    paid_date DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    UNIQUE KEY uq_transport_fees_period (student_transport_id, fee_period),
    KEY ix_transport_fees_student (college_id, student_id, status, deleted_at),
    CONSTRAINT fk_transport_fees_sta FOREIGN KEY (student_transport_id) REFERENCES student_transport_assignments (student_transport_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_trips (
    trip_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    assignment_id BIGINT NULL,
    vehicle_id BIGINT NOT NULL,
    route_id BIGINT NOT NULL,
    driver_id BIGINT NOT NULL,
    attendant_id BIGINT NULL,
    trip_type VARCHAR(20) NOT NULL DEFAULT 'Morning',
    trip_date DATE NOT NULL,
    start_time VARCHAR(20) NULL,
    end_time VARCHAR(20) NULL,
    students_present INT NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'Scheduled',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_trips_date (college_id, trip_date, status, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_student_attendances (
    attendance_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    trip_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    pickup_point_id BIGINT NULL,
    attendance_date DATE NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    boarded_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_transport_trip_student_date (trip_id, student_id, attendance_date),
    KEY ix_transport_sa_student (college_id, student_id, attendance_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_vehicle_maintenances (
    maintenance_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    vehicle_id BIGINT NOT NULL,
    service_type VARCHAR(255) NOT NULL,
    service_date DATE NOT NULL,
    cost DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    vendor_center VARCHAR(255) NULL,
    next_service_due DATE NULL,
    remarks TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_transport_maint_vehicle (college_id, vehicle_id, deleted_at),
    CONSTRAINT fk_transport_maint_vehicle FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles (vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


INSERT IGNORE INTO permission_modules (module_key, status)
VALUES ('transport', 1);

INSERT INTO role_permissions
    (role_id, college_id, module_key, can_view, can_create, can_edit, can_delete, can_export)
SELECT r.role_id, NULL, 'transport', 1, 1, 1, 1, 1
FROM roles r
WHERE r.role_code IN ('SUPER_ADMIN', 'COLLEGE_ADMIN', 'PRINCIPAL', 'TRANSPORT_MANAGER')
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = r.role_id
        AND rp.college_id IS NULL
        AND LOWER(rp.module_key) = 'transport'
  );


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
