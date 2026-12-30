-- Placement training resources are tenant scoped. Existing company and drive data
-- remains intact; the new drive-level round list is nullable for older drives.
SET @placement_rounds_column_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'placement_drives'
      AND column_name = 'selection_rounds'
);
SET @placement_rounds_ddl = IF(@placement_rounds_column_exists = 0,
    'ALTER TABLE placement_drives ADD COLUMN selection_rounds VARCHAR(1000) NULL AFTER application_close_at',
    'SELECT 1');
PREPARE placement_rounds_stmt FROM @placement_rounds_ddl;
EXECUTE placement_rounds_stmt;
DEALLOCATE PREPARE placement_rounds_stmt;

CREATE TABLE IF NOT EXISTS placement_training_resources (
    resource_id BIGINT NOT NULL AUTO_INCREMENT,
    college_id BIGINT NOT NULL,
    company_id BIGINT NOT NULL,
    drive_id BIGINT NULL,
    title VARCHAR(200) NOT NULL,
    job_role VARCHAR(150) NULL,
    resource_type VARCHAR(40) NOT NULL,
    description TEXT NULL,
    visibility VARCHAR(30) NOT NULL DEFAULT 'ALL_STUDENTS',
    external_url VARCHAR(2000) NULL,
    stored_file_path VARCHAR(1000) NULL,
    original_file_name VARCHAR(255) NULL,
    file_content_type VARCHAR(150) NULL,
    file_size BIGINT NULL,
    resource_status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by BIGINT NULL,
    updated_at DATETIME NULL,
    deleted_by BIGINT NULL,
    deleted_at DATETIME NULL,
    PRIMARY KEY (resource_id),
    KEY ix_placement_training_resources_company (college_id, company_id, resource_status, deleted_at),
    KEY ix_placement_training_resources_drive (college_id, drive_id, visibility, resource_status, deleted_at),
    CONSTRAINT fk_placement_training_resources_college FOREIGN KEY (college_id)
        REFERENCES colleges (college_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_placement_training_resources_company FOREIGN KEY (company_id, college_id)
        REFERENCES companies (company_id, college_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    -- Keep drive_id valid for restricted audiences. MySQL rejects cascading
    -- actions on this column because the visibility CHECK also references it.
    CONSTRAINT fk_placement_training_resources_drive FOREIGN KEY (drive_id)
        REFERENCES placement_drives (drive_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_placement_training_resources_created_by FOREIGN KEY (created_by)
        REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_placement_training_resources_updated_by FOREIGN KEY (updated_by)
        REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_placement_training_resources_deleted_by FOREIGN KEY (deleted_by)
        REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_placement_training_resources_type CHECK (resource_type IN
        ('PREVIOUS_QUESTION_PAPER','APTITUDE','CODING','INTERVIEW_QUESTIONS','TRAINING_VIDEO','OTHER')),
    CONSTRAINT chk_placement_training_resources_visibility CHECK (visibility IN
        ('ALL_STUDENTS','ELIGIBLE_BRANCHES','APPLIED_STUDENTS')),
    CONSTRAINT chk_placement_training_resources_status CHECK (resource_status IN
        ('DRAFT','PUBLISHED','UNPUBLISHED')),
    CONSTRAINT chk_placement_training_resources_content CHECK
        (external_url IS NOT NULL OR stored_file_path IS NOT NULL),
    CONSTRAINT chk_placement_training_resources_drive_visibility CHECK
        (visibility = 'ALL_STUDENTS' OR drive_id IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
