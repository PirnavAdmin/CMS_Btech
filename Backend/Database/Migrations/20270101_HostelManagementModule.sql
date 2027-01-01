-- Hostel Management Module Schema Migration
-- Tenant-scoped tables matching B.Tech CMS multi-tenancy and audit conventions.
-- Safe to re-run (idempotent). Does not modify unrelated tables or seed demo data.

CREATE TABLE IF NOT EXISTS hostel_blocks (
    block_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    block_code VARCHAR(30) NOT NULL,
    block_name VARCHAR(150) NOT NULL,
    block_type VARCHAR(30) NOT NULL DEFAULT 'Boys Hostel',
    floors INT NOT NULL DEFAULT 1,
    warden_name VARCHAR(150) NOT NULL,
    warden_phone VARCHAR(30) NULL,
    warden_email VARCHAR(150) NULL,
    warden_user_id BIGINT NULL,
    total_rooms_planned INT NOT NULL DEFAULT 0,
    monthly_rent DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    mess_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    facilities_json TEXT NULL,
    established_year VARCHAR(10) NULL,
    notes VARCHAR(1000) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    active_code VARCHAR(30) GENERATED ALWAYS AS (CASE WHEN deleted_at IS NULL THEN block_code ELSE NULL END) STORED,
    UNIQUE KEY uq_hostel_blocks_college_code (college_id, active_code),
    KEY ix_hostel_blocks_college (college_id, campus_id, status, deleted_at),
    CONSTRAINT chk_hostel_blocks_floors CHECK (floors >= 1),
    CONSTRAINT chk_hostel_blocks_fees CHECK (monthly_rent >= 0 AND mess_fee >= 0),
    CONSTRAINT chk_hostel_blocks_status CHECK (status IN ('Active', 'Maintenance', 'Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_rooms (
    room_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    block_id BIGINT NOT NULL,
    room_number VARCHAR(40) NOT NULL,
    floor_number INT NOT NULL DEFAULT 1,
    room_type VARCHAR(30) NOT NULL DEFAULT 'Double',
    ac_type VARCHAR(20) NOT NULL DEFAULT 'Non-AC',
    monthly_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    capacity INT NOT NULL DEFAULT 2,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    notes VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    active_room_key VARCHAR(80) GENERATED ALWAYS AS (CASE WHEN deleted_at IS NULL THEN CONCAT(block_id, ':', room_number) ELSE NULL END) STORED,
    UNIQUE KEY uq_hostel_rooms_block_number (college_id, active_room_key),
    KEY ix_hostel_rooms_block (college_id, block_id, status, deleted_at),
    CONSTRAINT fk_hostel_rooms_block FOREIGN KEY (block_id)
        REFERENCES hostel_blocks (block_id) ON DELETE RESTRICT,
    CONSTRAINT chk_hostel_rooms_fee CHECK (monthly_fee >= 0 AND capacity >= 1),
    CONSTRAINT chk_hostel_rooms_status CHECK (status IN ('Active', 'Maintenance', 'Inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_beds (
    bed_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    room_id BIGINT NOT NULL,
    bed_code VARCHAR(50) NOT NULL,
    bed_label VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Available',
    resident_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_beds_room (college_id, room_id, status, deleted_at),
    KEY ix_hostel_beds_resident (college_id, resident_id),
    CONSTRAINT fk_hostel_beds_room FOREIGN KEY (room_id)
        REFERENCES hostel_rooms (room_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_beds_status CHECK (status IN ('Available', 'Occupied', 'Maintenance'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_residents (
    resident_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    student_id BIGINT NULL,
    roll_no VARCHAR(50) NOT NULL,
    student_name VARCHAR(150) NOT NULL,
    gender VARCHAR(20) NOT NULL DEFAULT 'Male',
    branch_name VARCHAR(100) NULL,
    academic_year_label VARCHAR(50) NULL,
    phone VARCHAR(30) NULL,
    email VARCHAR(150) NULL,
    guardian_name VARCHAR(150) NULL,
    guardian_phone VARCHAR(30) NULL,
    block_id BIGINT NOT NULL,
    room_id BIGINT NOT NULL,
    bed_id BIGINT NULL,
    room_number VARCHAR(40) NOT NULL,
    bed_label VARCHAR(40) NOT NULL,
    mess_plan VARCHAR(30) NOT NULL DEFAULT 'Veg',
    fee_status VARCHAR(20) NOT NULL DEFAULT 'Partial',
    check_in_date DATE NOT NULL,
    check_out_date DATE NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_residents_college (college_id, status, block_id, deleted_at),
    KEY ix_hostel_residents_roll (college_id, roll_no, deleted_at),
    KEY ix_hostel_residents_student (college_id, student_id),
    CONSTRAINT fk_hostel_residents_block FOREIGN KEY (block_id)
        REFERENCES hostel_blocks (block_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_hostel_residents_room FOREIGN KEY (room_id)
        REFERENCES hostel_rooms (room_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_residents_status CHECK (status IN ('Active', 'On Outpass', 'Checked Out'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_allocations (
    allocation_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    request_code VARCHAR(30) NOT NULL,
    student_id BIGINT NULL,
    resident_id BIGINT NULL,
    student_name VARCHAR(150) NOT NULL,
    roll_no VARCHAR(50) NOT NULL,
    gender VARCHAR(20) NOT NULL DEFAULT 'Male',
    branch_name VARCHAR(100) NULL,
    academic_year_label VARCHAR(50) NULL,
    phone VARCHAR(30) NULL,
    email VARCHAR(150) NULL,
    guardian_name VARCHAR(150) NULL,
    guardian_phone VARCHAR(30) NULL,
    request_type VARCHAR(30) NOT NULL DEFAULT 'New Allocation',
    preferred_block_id BIGINT NULL,
    preferred_type VARCHAR(80) NULL,
    submitted_on DATE NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    assigned_room_id BIGINT NULL,
    assigned_bed_id BIGINT NULL,
    assigned_room_label VARCHAR(80) NULL,
    decision_notes VARCHAR(500) NULL,
    decided_at DATETIME NULL,
    decided_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_allocations_college (college_id, status, submitted_on, deleted_at),
    CONSTRAINT chk_hostel_allocations_type CHECK (request_type IN ('New Allocation', 'Room Transfer')),
    CONSTRAINT chk_hostel_allocations_status CHECK (status IN ('Pending', 'Approved', 'Rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_attendance (
    attendance_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    resident_id BIGINT NOT NULL,
    block_id BIGINT NOT NULL,
    attendance_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Present',
    remarks VARCHAR(300) NULL,
    marked_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_hostel_attendance_res_date (college_id, resident_id, attendance_date),
    KEY ix_hostel_attendance_date (college_id, attendance_date, block_id),
    CONSTRAINT fk_hostel_att_resident FOREIGN KEY (resident_id)
        REFERENCES hostel_residents (resident_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_attendance_status CHECK (status IN ('Present', 'Absent', 'Outpass', 'Medical'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_outpasses (
    outpass_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    outpass_code VARCHAR(30) NOT NULL,
    resident_id BIGINT NOT NULL,
    block_id BIGINT NOT NULL,
    room_number VARCHAR(40) NOT NULL,
    outpass_type VARCHAR(40) NOT NULL DEFAULT 'Day Out',
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    out_time VARCHAR(30) NULL,
    return_time VARCHAR(30) NULL,
    destination VARCHAR(250) NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    parent_verified TINYINT(1) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    remarks VARCHAR(500) NULL,
    approved_by BIGINT NULL,
    approved_at DATETIME NULL,
    returned_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_outpasses_college (college_id, status, from_date, deleted_at),
    CONSTRAINT fk_hostel_outpass_resident FOREIGN KEY (resident_id)
        REFERENCES hostel_residents (resident_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_outpasses_status CHECK (status IN ('Pending', 'Out', 'Overdue', 'Returned', 'Rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_visitors (
    visitor_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    pass_code VARCHAR(30) NOT NULL,
    visitor_name VARCHAR(150) NOT NULL,
    relation_name VARCHAR(60) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    resident_id BIGINT NOT NULL,
    block_id BIGINT NOT NULL,
    room_number VARCHAR(40) NOT NULL,
    id_proof VARCHAR(120) NOT NULL,
    purpose VARCHAR(500) NOT NULL,
    visit_date DATE NOT NULL,
    check_in_time VARCHAR(30) NOT NULL,
    check_out_time VARCHAR(30) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Inside',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_visitors_college (college_id, status, visit_date, deleted_at),
    CONSTRAINT fk_hostel_visitor_resident FOREIGN KEY (resident_id)
        REFERENCES hostel_residents (resident_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_visitors_status CHECK (status IN ('Inside', 'Checked Out'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_mess_menu (
    menu_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    day_of_week VARCHAR(20) NOT NULL,
    day_order INT NOT NULL,
    breakfast VARCHAR(500) NOT NULL DEFAULT '',
    lunch VARCHAR(500) NOT NULL DEFAULT '',
    snacks VARCHAR(500) NOT NULL DEFAULT '',
    dinner VARCHAR(500) NOT NULL DEFAULT '',
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    UNIQUE KEY uq_hostel_mess_menu_day (college_id, day_of_week),
    CONSTRAINT chk_hostel_mess_day CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_mess_rebates (
    rebate_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    rebate_code VARCHAR(30) NOT NULL,
    resident_id BIGINT NOT NULL,
    block_id BIGINT NOT NULL,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    days INT NOT NULL,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    reason VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    decision_notes VARCHAR(500) NULL,
    decided_by BIGINT NULL,
    decided_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_rebates_college (college_id, status, created_at, deleted_at),
    CONSTRAINT fk_hostel_rebate_resident FOREIGN KEY (resident_id)
        REFERENCES hostel_residents (resident_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_rebates_amount CHECK (days >= 1 AND amount >= 0),
    CONSTRAINT chk_hostel_rebates_status CHECK (status IN ('Pending', 'Approved', 'Rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_complaints (
    complaint_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    ticket_code VARCHAR(30) NOT NULL,
    resident_id BIGINT NULL,
    reported_by_name VARCHAR(150) NOT NULL,
    block_id BIGINT NOT NULL,
    room_number VARCHAR(40) NOT NULL,
    category VARCHAR(60) NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'Normal',
    title VARCHAR(200) NOT NULL,
    description VARCHAR(1500) NULL,
    raised_on DATE NOT NULL,
    assigned_to VARCHAR(150) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Open',
    resolution VARCHAR(1500) NULL,
    resolved_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_complaints_college (college_id, status, priority, block_id, deleted_at),
    CONSTRAINT fk_hostel_complaint_block FOREIGN KEY (block_id)
        REFERENCES hostel_blocks (block_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_complaints_priority CHECK (priority IN ('Urgent', 'High', 'Normal', 'Low')),
    CONSTRAINT chk_hostel_complaints_status CHECK (status IN ('Open', 'Assigned', 'In Progress', 'Resolved'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_fee_ledgers (
    fee_ledger_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    ledger_code VARCHAR(30) NOT NULL,
    resident_id BIGINT NOT NULL,
    student_id BIGINT NULL,
    block_id BIGINT NOT NULL,
    room_number VARCHAR(40) NOT NULL,
    semester_label VARCHAR(80) NOT NULL,
    academic_year_id BIGINT NULL,
    hostel_rent DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    mess_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    balance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    due_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Partial',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_fees_college (college_id, status, block_id, deleted_at),
    CONSTRAINT fk_hostel_fee_resident FOREIGN KEY (resident_id)
        REFERENCES hostel_residents (resident_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_fees_amounts CHECK (hostel_rent >= 0 AND mess_fee >= 0 AND total_amount >= 0 AND paid_amount >= 0 AND balance_amount >= 0),
    CONSTRAINT chk_hostel_fees_status CHECK (status IN ('Paid', 'Partial', 'Overdue'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_fee_receipts (
    receipt_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    fee_ledger_id BIGINT NOT NULL,
    receipt_no VARCHAR(50) NOT NULL,
    payment_date DATE NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    payment_mode VARCHAR(30) NOT NULL DEFAULT 'UPI',
    reference_no VARCHAR(100) NULL,
    remarks VARCHAR(300) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    UNIQUE KEY uq_hostel_receipt_no (college_id, receipt_no),
    KEY ix_hostel_receipts_ledger (college_id, fee_ledger_id),
    CONSTRAINT fk_hostel_receipt_ledger FOREIGN KEY (fee_ledger_id)
        REFERENCES hostel_fee_ledgers (fee_ledger_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_hostel_receipt_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_notices (
    notice_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    campus_id BIGINT NULL,
    notice_code VARCHAR(30) NOT NULL,
    title VARCHAR(200) NOT NULL,
    audience VARCHAR(80) NOT NULL DEFAULT 'All Hostels',
    category VARCHAR(60) NOT NULL DEFAULT 'Rule Update',
    published_date DATE NOT NULL,
    is_pinned TINYINT(1) NOT NULL DEFAULT 0,
    body TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    deleted_at DATETIME NULL,
    KEY ix_hostel_notices_college (college_id, is_pinned, published_date, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hostel_safety_settings (
    setting_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    boys_curfew VARCHAR(120) NULL,
    girls_curfew VARCHAR(120) NULL,
    visiting_hours VARCHAR(200) NULL,
    security_control_phone VARCHAR(80) NULL,
    anti_ragging_helpline VARCHAR(80) NULL,
    ambulance_phone VARCHAR(80) NULL,
    additional_rules_json TEXT NULL,
    updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    UNIQUE KEY uq_hostel_safety_college (college_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO permission_modules (module_key, status)
VALUES ('hostel', 1);

INSERT INTO role_permissions
    (role_id, college_id, module_key, can_view, can_create, can_edit, can_delete, can_export)
SELECT r.role_id, NULL, 'hostel', 1, 1, 1, 1, 1
FROM roles r
WHERE r.role_code IN ('SUPER_ADMIN', 'COLLEGE_ADMIN', 'PRINCIPAL', 'HOSTEL_WARDEN', 'HOSTEL_HEAD', 'WARDEN')
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = r.role_id
        AND rp.college_id IS NULL
        AND LOWER(rp.module_key) = 'hostel'
  );
