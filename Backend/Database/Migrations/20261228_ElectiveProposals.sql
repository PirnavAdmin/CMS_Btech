-- MySQL 8. Proposals remain separate from live selections until final publication.
CREATE TABLE IF NOT EXISTS elective_proposals (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL, department_id BIGINT NOT NULL, academic_year_id BIGINT NOT NULL,
    course_id BIGINT NOT NULL, branch_id BIGINT NOT NULL, semester_id BIGINT NOT NULL,
    title VARCHAR(150) NOT NULL, opens_at DATETIME(6) NOT NULL, closes_at DATETIME(6) NOT NULL,
    stage VARCHAR(16) NOT NULL DEFAULT 'Draft', revision INT NOT NULL DEFAULT 1,
    created_by BIGINT NOT NULL, published_group_id BIGINT NULL UNIQUE,
    KEY ix_proposals(college_id,department_id,academic_year_id,stage,id),
    CHECK(opens_at<closes_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS elective_proposal_options (
    proposal_id BIGINT NOT NULL, subject_id BIGINT NOT NULL, faculty_id BIGINT NOT NULL,
    capacity INT NOT NULL, PRIMARY KEY(proposal_id,subject_id),
    FOREIGN KEY(proposal_id) REFERENCES elective_proposals(id), CHECK(capacity>0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS elective_preferences (
    proposal_id BIGINT NOT NULL, student_id BIGINT NOT NULL, rankings JSON NOT NULL,
    submitted_at DATETIME(6) NOT NULL, assigned_subject BIGINT, wait_position INT,
    PRIMARY KEY(proposal_id,student_id), KEY ix_preference_order(proposal_id,submitted_at,student_id),
    FOREIGN KEY(proposal_id) REFERENCES elective_proposals(id),
    FOREIGN KEY(proposal_id,assigned_subject) REFERENCES elective_proposal_options(proposal_id,subject_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS elective_proposal_events (
    proposal_id BIGINT NOT NULL, revision INT NOT NULL, actor_id BIGINT NOT NULL,
    stage VARCHAR(16) NOT NULL, note VARCHAR(1000), recorded_at DATETIME(6) NOT NULL,
    PRIMARY KEY(proposal_id,revision), FOREIGN KEY(proposal_id) REFERENCES elective_proposals(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
