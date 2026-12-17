-- Safe, idempotent fix for Lab Timetable visibility across tenant databases:
-- 1) Repair any timetable pointing to a missing semester_id using its section's valid semester_id.
-- 2) Ensure entries on PUBLISHED timetables have status = 1.
-- 3) Ensure active Lab Assistant users with no lab_assistant_assignments are linked to active Lab classrooms.

-- 1. Repair broken timetables.semester_id from sections.semester_id
UPDATE timetables t
JOIN sections s ON s.section_id = t.section_id
JOIN semesters sem_valid ON sem_valid.semester_id = s.semester_id
LEFT JOIN semesters sem_cur ON sem_cur.semester_id = t.semester_id
SET t.semester_id = s.semester_id
WHERE sem_cur.semester_id IS NULL;

-- 2. Ensure entries belonging to PUBLISHED timetables are active (status = 1)
UPDATE timetable_entries e
JOIN timetables t ON t.timetable_id = e.timetable_id
SET e.status = 1
WHERE t.status = 'PUBLISHED'
  AND e.status = 0;

-- 3. Assign active Lab Assistant users (who have zero assignments) to active Lab rooms in their college
INSERT IGNORE INTO lab_assistant_assignments (college_id, classroom_id, user_id)
SELECT c.college_id, c.classroom_id, u.user_id
FROM users u
JOIN user_roles ur ON ur.user_id = u.user_id AND ur.status = 1 AND ur.removed_at IS NULL
JOIN roles r ON r.role_id = ur.role_id AND r.status = 1 AND r.deleted_at IS NULL
JOIN classrooms c ON c.college_id = u.college_id AND c.deleted_at IS NULL
LEFT JOIN lab_assistant_assignments existing
       ON existing.college_id = c.college_id AND existing.user_id = u.user_id
WHERE u.status = 1
  AND r.role_code LIKE '%LAB_ASSISTANT%'
  AND (c.room_type LIKE '%Lab%' OR c.classroom_name LIKE '%Lab%')
  AND existing.user_id IS NULL;
