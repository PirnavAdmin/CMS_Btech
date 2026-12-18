CREATE TABLE IF NOT EXISTS acct_workflows (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, college_id BIGINT NOT NULL,
 currency_code CHAR(3) NOT NULL, kind VARCHAR(24) NOT NULL, code VARCHAR(64) NOT NULL, payload JSON NOT NULL,
 state ENUM('DRAFT','SUBMITTED','REVIEWED','APPROVED','REJECTED') NOT NULL,
 creator BIGINT NOT NULL, reviewer BIGINT NULL, approver BIGINT NULL,
 revision INT NOT NULL DEFAULT 1, journal_id BIGINT NULL,
 UNIQUE(college_id,id), UNIQUE(college_id,kind,code), UNIQUE(college_id,journal_id),
 FOREIGN KEY(college_id) REFERENCES colleges(college_id),
 FOREIGN KEY(college_id,journal_id) REFERENCES acct_records(college_id,id),
 FOREIGN KEY(creator) REFERENCES users(user_id),
 FOREIGN KEY(reviewer) REFERENCES users(user_id),
 FOREIGN KEY(approver) REFERENCES users(user_id),
 CHECK(creator<>approver AND creator<>reviewer)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS acct_workflow_events (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, college_id BIGINT NOT NULL, workflow_id BIGINT NOT NULL,
 actor BIGINT NOT NULL, action_name VARCHAR(32) NOT NULL, snapshot JSON NOT NULL,
 recorded_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(college_id,workflow_id) REFERENCES acct_workflows(college_id,id),
 FOREIGN KEY(actor) REFERENCES users(user_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS acct_workflow_files (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, college_id BIGINT NOT NULL, workflow_id BIGINT NOT NULL,
 filename VARCHAR(128) NOT NULL, content MEDIUMBLOB NOT NULL, sha256 CHAR(64) NOT NULL,
 uploaded_by BIGINT NOT NULL, uploaded_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE(college_id,workflow_id,sha256),
 FOREIGN KEY(college_id,workflow_id) REFERENCES acct_workflows(college_id,id),
 FOREIGN KEY(uploaded_by) REFERENCES users(user_id)
) ENGINE=InnoDB;
