-- Backfill any existing users.employee_user_id (and raw GUID faculty.faculty_code)
-- that still have auto-generated 'USR...' values so no user stores a USR* ID.

-- 1. If the user already has a valid faculty_code (not USR/SYS_/32-char hex), copy it to users.employee_user_id
UPDATE users u
JOIN faculty f ON f.user_id = u.user_id
LEFT JOIN users u_dup
       ON u_dup.employee_user_id COLLATE utf8mb4_unicode_ci = f.faculty_code COLLATE utf8mb4_unicode_ci
      AND u_dup.user_id <> u.user_id
SET u.employee_user_id = f.faculty_code,
    u.internal_identifier = 0,
    u.updated_at = UTC_TIMESTAMP()
WHERE u.employee_user_id LIKE 'USR%'
  AND f.faculty_code IS NOT NULL
  AND TRIM(f.faculty_code) <> ''
  AND f.faculty_code NOT LIKE 'USR%'
  AND f.faculty_code NOT LIKE 'SYS_%'
  AND f.faculty_code NOT REGEXP '^[0-9a-fA-F]{32}$'
  AND u_dup.user_id IS NULL;

-- 2. If the user already has a valid student_code (not USR/SYS_/32-char hex), copy it to users.employee_user_id
UPDATE users u
JOIN students s ON s.user_id = u.user_id
LEFT JOIN users u_dup
       ON u_dup.employee_user_id COLLATE utf8mb4_unicode_ci = s.student_code COLLATE utf8mb4_unicode_ci
      AND u_dup.user_id <> u.user_id
SET u.employee_user_id = s.student_code,
    u.internal_identifier = 0,
    u.updated_at = UTC_TIMESTAMP()
WHERE u.employee_user_id LIKE 'USR%'
  AND s.student_code IS NOT NULL
  AND TRIM(s.student_code) <> ''
  AND s.student_code NOT LIKE 'USR%'
  AND s.student_code NOT LIKE 'SYS_%'
  AND s.student_code NOT REGEXP '^[0-9a-fA-F]{32}$'
  AND u_dup.user_id IS NULL;

-- 3. Replace any remaining USR* employee_user_id values with clean role-based IDs (FAC-/ADM-/STF-)
UPDATE users u
LEFT JOIN faculty f ON f.user_id = u.user_id
LEFT JOIN students s ON s.user_id = u.user_id
LEFT JOIN (
    SELECT ur.user_id,
           MAX(CASE WHEN r.role_code IN ('FACULTY', 'HOD') THEN 1 ELSE 0 END) AS is_faculty,
           MAX(CASE WHEN r.role_code = 'STUDENT' THEN 1 ELSE 0 END) AS is_student
    FROM user_roles ur
    JOIN roles r ON r.role_id = ur.role_id
    WHERE ur.status = 1 AND ur.removed_at IS NULL
    GROUP BY ur.user_id
) role_flags ON role_flags.user_id = u.user_id
SET u.employee_user_id = CONCAT(
        CASE
            WHEN f.faculty_id IS NOT NULL OR COALESCE(role_flags.is_faculty, 0) = 1 THEN 'FAC'
            WHEN s.student_id IS NOT NULL OR COALESCE(role_flags.is_student, 0) = 1 THEN 'ADM'
            ELSE 'STF'
        END,
        '-',
        YEAR(COALESCE(u.created_at, UTC_TIMESTAMP())),
        '-',
        LPAD(u.user_id, 4, '0')
    ),
    u.internal_identifier = 0,
    u.updated_at = UTC_TIMESTAMP()
WHERE u.employee_user_id LIKE 'USR%';

-- 4. Sync faculty.faculty_code if it was a raw GUID or USR* placeholder
UPDATE faculty f
JOIN users u ON u.user_id = f.user_id
LEFT JOIN faculty f_dup
       ON f_dup.faculty_code COLLATE utf8mb4_unicode_ci = u.employee_user_id COLLATE utf8mb4_unicode_ci
      AND f_dup.faculty_id <> f.faculty_id
SET f.faculty_code = u.employee_user_id,
    f.updated_at = UTC_TIMESTAMP()
WHERE (f.faculty_code IS NULL
       OR TRIM(f.faculty_code) = ''
       OR f.faculty_code LIKE 'USR%'
       OR f.faculty_code REGEXP '^[0-9a-fA-F]{32}$')
  AND u.employee_user_id IS NOT NULL
  AND u.employee_user_id NOT LIKE 'USR%'
  AND u.employee_user_id NOT LIKE 'SYS_%'
  AND f_dup.faculty_id IS NULL;
