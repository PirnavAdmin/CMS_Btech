-- Seed missing active semesters (Semester 1..N from courses.total_semesters)
-- for active branches that have no semesters configured in the active academic year.

INSERT INTO semesters (
    course_id,
    branch_id,
    semester_number,
    year_number,
    semester_name,
    status,
    is_archived,
    academic_year_id,
    created_at
)
SELECT
    b.course_id,
    b.branch_id,
    nums.n AS semester_number,
    CEIL(nums.n / 2) AS year_number,
    CONCAT('Semester ', nums.n) AS semester_name,
    1 AS status,
    0 AS is_archived,
    ay.academic_year_id,
    UTC_TIMESTAMP()
FROM branches b
JOIN courses c
  ON c.course_id = b.course_id
 AND c.status = 1
 AND c.deleted_at IS NULL
JOIN academicyears ay
  ON ay.status = 1
 AND ay.is_archived = 0
 AND ay.deleted_at IS NULL
JOIN (
    SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
    UNION ALL SELECT 9 UNION ALL SELECT 10
) nums
  ON nums.n <= GREATEST(COALESCE(c.total_semesters, 8), 1)
LEFT JOIN semesters existing
  ON existing.branch_id = b.branch_id
 AND existing.academic_year_id = ay.academic_year_id
 AND existing.semester_number = nums.n
 AND existing.is_archived = 0
WHERE b.status = 1
  AND b.deleted_at IS NULL
  AND existing.semester_id IS NULL;
