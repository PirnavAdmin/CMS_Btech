-- Apply after ElectiveRosterSectionSemester and ElectiveAcademicAccess.
CREATE TABLE IF NOT EXISTS elective_proposal_branches (
    proposal_id BIGINT NOT NULL, branch_id BIGINT NOT NULL, semester_id BIGINT NOT NULL,
    PRIMARY KEY(proposal_id,branch_id),
    FOREIGN KEY(proposal_id) REFERENCES elective_proposals(id) ON DELETE CASCADE
) ENGINE=InnoDB;

SET @ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='elective_proposal_options' AND column_name='minimum_intake'),
    'SELECT 1','ALTER TABLE elective_proposal_options ADD COLUMN minimum_intake INT NOT NULL DEFAULT 0');
PREPARE intake_stmt FROM @ddl;
EXECUTE intake_stmt;
DEALLOCATE PREPARE intake_stmt;

SET @ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='elective_proposal_options' AND column_name='cancelled'),
    'SELECT 1','ALTER TABLE elective_proposal_options ADD COLUMN cancelled TINYINT NOT NULL DEFAULT 0');
PREPARE intake_stmt FROM @ddl;
EXECUTE intake_stmt;
DEALLOCATE PREPARE intake_stmt;

UPDATE subjects sub JOIN (
    SELECT m.subject_id, MIN(c.college_id) AS college_id
    FROM subject_semesters m LEFT JOIN courses c ON c.course_id=m.course_id
    GROUP BY m.subject_id HAVING COUNT(DISTINCT c.college_id)=1 AND COUNT(c.college_id)=COUNT(*)
) mapped ON mapped.subject_id=sub.subject_id
SET sub.college_id=mapped.college_id
WHERE sub.college_id IS NULL AND UPPER(TRIM(sub.elective_type))='ELECTIVE';

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_elective_terms AS
SELECT id AS proposal_id,branch_id,semester_id FROM elective_proposals
UNION ALL SELECT proposal_id,branch_id,semester_id FROM elective_proposal_branches;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_elective_proposal_roster AS
SELECT p.id AS proposal_id,s.student_id,s.full_name,s.user_id,sec.section_id,sec.section_name,t.branch_id,t.semester_id
FROM elective_proposals p JOIN vw_elective_terms t ON t.proposal_id=p.id
JOIN vw_section_student_academics a ON a.academic_year_id=p.academic_year_id AND a.college_id=p.college_id
    AND a.course_id=p.course_id AND a.branch_id=t.branch_id
JOIN students s ON s.student_id=a.student_id AND s.college_id=p.college_id AND s.status=1 AND s.deleted_at IS NULL
LEFT JOIN student_section_assignments sa ON sa.student_id=s.student_id AND sa.academic_year_id=p.academic_year_id
    AND sa.status=1 AND sa.removed_at IS NULL
LEFT JOIN sections sec ON sec.section_id=sa.section_id AND sec.college_id=p.college_id
    AND sec.department_id=p.department_id AND sec.academic_year_id=p.academic_year_id
    AND sec.course_id=p.course_id AND sec.branch_id=t.branch_id AND sec.semester_id=t.semester_id
    AND sec.status=1 AND sec.is_archived=0 AND sec.deleted_at IS NULL
WHERE ((a.semester_id=t.semester_id AND EXISTS (
    SELECT 1 FROM semesters mapped WHERE mapped.semester_id=t.semester_id
)) OR (
    a.semester_id IS NOT NULL AND sec.section_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM semesters old_sem WHERE old_sem.semester_id=a.semester_id)
    AND NOT EXISTS (SELECT 1 FROM student_promotions pr WHERE pr.student_id=s.student_id
        AND pr.promotion_status='APPROVED' AND pr.is_active=1 AND pr.deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM student_section_assignments other_sa
        WHERE other_sa.student_id=s.student_id AND other_sa.academic_year_id=p.academic_year_id
          AND other_sa.status=1 AND other_sa.removed_at IS NULL
          AND other_sa.student_section_assignment_id<>sa.student_section_assignment_id)
    AND EXISTS (SELECT 1 FROM semesters current_sem
        JOIN academicyears y ON y.academic_year_id=current_sem.academic_year_id
          AND y.college_id=p.college_id AND y.is_archived=0 AND y.deleted_at IS NULL
        WHERE current_sem.semester_id=sec.semester_id AND current_sem.course_id=p.course_id
          AND current_sem.branch_id=t.branch_id AND current_sem.academic_year_id=p.academic_year_id
          AND current_sem.status=1 AND current_sem.is_archived=0)
))
AND (NOT EXISTS (SELECT 1 FROM elective_section_capacities q WHERE q.proposal_id=p.id)
   OR EXISTS (SELECT 1 FROM elective_section_capacities q WHERE q.proposal_id=p.id AND q.section_id=sec.section_id));
