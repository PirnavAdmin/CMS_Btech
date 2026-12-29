-- Run after 20261228_ElectiveProposals.sql. No quota rows means pooled seating.
CREATE TABLE IF NOT EXISTS elective_section_capacities (
    proposal_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    section_id BIGINT NOT NULL,
    capacity INT NOT NULL,
    PRIMARY KEY(proposal_id,subject_id,section_id),
    KEY ix_proposal_section(proposal_id,section_id),
    FOREIGN KEY(proposal_id,subject_id) REFERENCES elective_proposal_options(proposal_id,subject_id) ON DELETE CASCADE,
    CHECK(capacity>0)
) ENGINE=InnoDB;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_elective_proposal_roster AS
SELECT p.id AS proposal_id,s.student_id,s.full_name,s.user_id,sec.section_id,sec.section_name
FROM elective_proposals p
JOIN vw_section_student_academics a ON a.academic_year_id=p.academic_year_id AND a.college_id=p.college_id
    AND a.course_id=p.course_id AND a.branch_id=p.branch_id AND a.semester_id=p.semester_id
JOIN students s ON s.student_id=a.student_id AND s.college_id=p.college_id AND s.status=1 AND s.deleted_at IS NULL
LEFT JOIN student_section_assignments sa ON sa.student_id=s.student_id AND sa.academic_year_id=p.academic_year_id
    AND sa.status=1 AND sa.removed_at IS NULL
LEFT JOIN sections sec ON sec.section_id=sa.section_id AND sec.college_id=p.college_id
    AND sec.department_id=p.department_id AND sec.academic_year_id=p.academic_year_id
    AND sec.course_id=p.course_id AND sec.branch_id=p.branch_id AND sec.semester_id=p.semester_id
    AND sec.status=1 AND sec.is_archived=0 AND sec.deleted_at IS NULL
WHERE NOT EXISTS (SELECT 1 FROM elective_section_capacities q WHERE q.proposal_id=p.id)
   OR EXISTS (SELECT 1 FROM elective_section_capacities q WHERE q.proposal_id=p.id AND q.section_id=sec.section_id);
