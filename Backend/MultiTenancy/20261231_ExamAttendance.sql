CREATE TABLE IF NOT EXISTS exam_attendance
(
    exam_attendance_id BIGINT NOT NULL AUTO_INCREMENT,
    exam_schedule_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,

    attendance_status VARCHAR(20) NOT NULL DEFAULT 'PRESENT',
    remarks VARCHAR(500) NULL,

    marked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    marked_by BIGINT NULL,

    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NULL,

    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,

    PRIMARY KEY (exam_attendance_id),

    UNIQUE KEY uq_exam_attendance_schedule_student
        (exam_schedule_id, student_id),

    KEY idx_exam_attendance_student (student_id),
    KEY idx_exam_attendance_status (attendance_status),

    CONSTRAINT fk_exam_attendance_schedule
        FOREIGN KEY (exam_schedule_id)
        REFERENCES exam_schedules (exam_schedule_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT fk_exam_attendance_student
        FOREIGN KEY (student_id)
        REFERENCES students (student_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT chk_exam_attendance_status
        CHECK (attendance_status IN ('PRESENT', 'ABSENT', 'LATE'))
)
ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;