CREATE TABLE IF NOT EXISTS hod_admin_reports (
 report_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, college_id BIGINT NOT NULL, department_id BIGINT NOT NULL,
 title VARCHAR(200) NOT NULL, category VARCHAR(50) NOT NULL, priority VARCHAR(20) NOT NULL, details TEXT NOT NULL,
 status VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED', created_by BIGINT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NULL, deleted_at TIMESTAMP NULL, INDEX ix_hod_reports_scope(college_id, department_id, deleted_at)
);
CREATE TABLE IF NOT EXISTS hod_faculty_requests (
 request_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, college_id BIGINT NOT NULL, department_id BIGINT NOT NULL, faculty_id BIGINT NOT NULL,
 topic VARCHAR(200) NOT NULL, details TEXT NOT NULL, status VARCHAR(30) NOT NULL DEFAULT 'PENDING', remarks VARCHAR(1000) NULL,
 created_by BIGINT NOT NULL, reviewed_by BIGINT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_at TIMESTAMP NULL,
 INDEX ix_hod_requests_scope(college_id, department_id, status)
);
