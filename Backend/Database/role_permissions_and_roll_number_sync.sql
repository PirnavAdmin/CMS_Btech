-- =====================================================================
-- Role-Scoped Permissions & Intake Roll Number Sync
-- Database: cms_btech (MySQL 8.x)
-- Safe to re-run multiple times (idempotent).
--
-- What this script does:
--   1. Registers syllabus_management in permission_modules (if missing)
--   2. Grants baseline view/export permissions for STUDENT role ONLY on
--      Student Portal screens (never grants Admin modules to Student)
--   3. Removes any accidental Admin-module permissions from global STUDENT
--      role defaults (safe cleanup matching Student Portal isolation)
--   4. Backfills missing course_id / branch_id on students from
--      studentadmissions so approved students qualify for batch
--      section & roll number auto-allocation
-- =====================================================================

USE cms_btech;

SET @old_sql_safe_updates = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

-- 1. Ensure syllabus_management exists in permission_modules
INSERT INTO permission_modules (module_key, status)
SELECT 'syllabus_management', 1
WHERE NOT EXISTS (
    SELECT 1 FROM permission_modules WHERE module_key = 'syllabus_management'
);

-- 2. Ensure global STUDENT role has baseline portal permissions ONLY on Student Portal screens
INSERT INTO role_permissions (
    role_id, college_id, module_key, can_view, can_create, can_edit, can_delete, can_export, created_at, updated_at
)
SELECT
    r.role_id,
    NULL,
    pm.module_key,
    1,
    0,
    0,
    0,
    CASE WHEN pm.module_key IN ('syllabus_management', 'timetable', 'materials', 'results', 'fees') THEN 1 ELSE 0 END,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM roles r
INNER JOIN permission_modules pm
    ON pm.module_key IN (
        'dashboard', 'my_profile', 'notifications', 'subjects', 'syllabus_management',
        'timetable', 'materials', 'student_attendance', 'examinations', 'results',
        'fees', 'library', 'academic_settings'
    )
   AND pm.status = 1
WHERE UPPER(r.role_code) = 'STUDENT'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
      SELECT 1
      FROM role_permissions rp
      WHERE rp.role_id = r.role_id
        AND rp.college_id IS NULL
        AND rp.module_key = pm.module_key
  );

-- 3. Remove any accidental non-student admin module grants on STUDENT role
DELETE rp
FROM role_permissions rp
INNER JOIN roles r ON r.role_id = rp.role_id
WHERE UPPER(r.role_code) = 'STUDENT'
  AND r.deleted_at IS NULL
  AND rp.module_key NOT IN (
      'dashboard', 'my_profile', 'notifications', 'subjects', 'syllabus_management',
      'timetable', 'materials', 'student_attendance', 'examinations', 'results',
      'fees', 'library', 'academic_settings'
  );

-- 4. Backfill missing course_id / branch_id on students from studentadmissions
UPDATE students st
INNER JOIN studentadmissions sa ON sa.AdmissionId = st.admission_id
SET st.course_id = COALESCE(st.course_id, sa.AcademicCourseId),
    st.branch_id = COALESCE(st.branch_id, sa.AcademicBranchId)
WHERE st.deleted_at IS NULL
  AND (st.course_id IS NULL OR st.branch_id IS NULL);

SET SQL_SAFE_UPDATES = @old_sql_safe_updates;
