-- MySQL 8.0. Select existing CMS schema before running. New objects only, except
-- intentional future self-service writes to own leave/notification rows.
-- Run during maintenance; DDL auto-commits. No seed/demo student or faculty data.
INSERT INTO permission_modules(module_key,status)
SELECT 'teaching_faculty_self',1 WHERE NOT EXISTS(SELECT 1 FROM permission_modules WHERE module_key='teaching_faculty_self');
INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit,can_delete,can_export)
SELECT r.role_id,r.college_id,'teaching_faculty_self',1,1,1,1,1 FROM roles r
WHERE r.role_code='FACULTY' AND r.status=1 AND r.deleted_at IS NULL
AND NOT EXISTS(SELECT 1 FROM role_permissions p WHERE p.role_id=r.role_id AND p.college_id <=> r.college_id AND p.module_key='teaching_faculty_self');
CREATE TABLE IF NOT EXISTS tf_self_materials (
 material_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 faculty_id BIGINT NOT NULL, college_id BIGINT NOT NULL, academic_year_id BIGINT NOT NULL,
 campus_id BIGINT NULL, subject_id BIGINT NOT NULL, title VARCHAR(250) NOT NULL,
 file_name VARCHAR(255) NOT NULL, file_type VARCHAR(10) NOT NULL, file_bytes LONGBLOB NOT NULL,
 file_size BIGINT NOT NULL, downloads_count BIGINT NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL, deleted_at DATETIME NULL,
 KEY ix_tf_material_owner(faculty_id,college_id,academic_year_id,campus_id,deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS tf_self_material_sections (
 material_id BIGINT NOT NULL,section_id BIGINT NOT NULL,PRIMARY KEY(material_id,section_id),
 CONSTRAINT fk_tf_material_sections_material FOREIGN KEY(material_id) REFERENCES tf_self_materials(material_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
-- View contains only internally consistent active allocations. All consumers filter owner.
CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_tf_self_allocations AS
SELECT a.allocation_id,a.faculty_id,f.college_id,q.campus_id,q.academic_year_id,q.section_id,
 q.section_name,q.section_code,q.room,q.course_id,c.course_name,q.branch_id,b.branch_name,b.branch_code,
 q.semester_id,se.semester_number,se.semester_name,y.academic_year_name,a.subject_id,s.subject_code,s.subject_name,
 s.credits,s.subject_type,s.description,s.lecture_hours,s.tutorial_hours,s.practical_hours,a.periods_per_week
FROM faculty_subject_allocations a
JOIN faculty f ON f.faculty_id=a.faculty_id AND f.status=1 AND f.deleted_at IS NULL
JOIN sections q ON q.section_id=a.section_id AND q.college_id=f.college_id AND q.status=1 AND q.is_archived=0 AND q.deleted_at IS NULL
JOIN subjects s ON s.subject_id=a.subject_id AND s.college_id=f.college_id AND s.status=1 AND s.deleted_at IS NULL
JOIN courses c ON c.course_id=q.course_id AND c.college_id=f.college_id AND c.status=1 AND c.deleted_at IS NULL
JOIN branches b ON b.branch_id=q.branch_id AND b.course_id=c.course_id AND b.status=1 AND b.deleted_at IS NULL
JOIN semesters se ON se.semester_id=q.semester_id AND se.course_id=q.course_id AND se.branch_id=q.branch_id AND se.academic_year_id=q.academic_year_id AND se.is_archived=0
JOIN academicyears y ON y.academic_year_id=q.academic_year_id AND y.college_id=f.college_id AND y.deleted_at IS NULL AND y.is_archived=0
WHERE a.status=1 AND a.deleted_at IS NULL AND a.academic_year_id=q.academic_year_id AND a.semester_id=q.semester_id AND a.branch_id=q.branch_id AND (a.course_id IS NULL OR a.course_id=q.course_id)
AND (q.campus_id IS NULL OR EXISTS(SELECT 1 FROM campuses cp WHERE cp.campus_id=q.campus_id AND cp.college_id=f.college_id AND cp.status=1 AND cp.deleted_at IS NULL));
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_owner$$
CREATE PROCEDURE sp_tf_self_owner(IN p_user BIGINT, IN p_college BIGINT, OUT v_faculty BIGINT)
SQL SECURITY INVOKER
BEGIN
 SET v_faculty=NULL;
 SELECT f.faculty_id INTO v_faculty FROM faculty f JOIN users u ON u.user_id=f.user_id AND u.college_id=f.college_id
 WHERE f.user_id=p_user AND f.college_id=p_college AND f.status=1 AND f.deleted_at IS NULL AND u.status=1 AND u.deleted_at IS NULL
 AND EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL AND r.status=1 AND r.deleted_at IS NULL AND (r.role_code='FACULTY' OR
        (r.role_code='HOD' AND EXISTS (SELECT 1 FROM departments d WHERE d.department_id=f.department_id
            AND d.hod_user_id=p_user AND d.college_id=p_college AND d.status=1 AND d.deleted_at IS NULL))) AND (r.college_id IS NULL OR r.college_id=p_college))
 AND NOT EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL AND r.status=1 AND r.deleted_at IS NULL AND r.role_code IN('NON_TEACHING','STUDENT','SUPER_ADMIN','COLLEGE_ADMIN'));
 IF v_faculty IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_FORBIDDEN'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_scope$$
CREATE PROCEDURE sp_tf_self_scope(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, OUT v_faculty BIGINT, OUT v_year BIGINT)
SQL SECURITY INVOKER
BEGIN
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 IF p_campus IS NOT NULL AND NOT EXISTS(SELECT 1 FROM campuses WHERE campus_id=p_campus AND college_id=p_college AND status=1 AND deleted_at IS NULL) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_FORBIDDEN'; END IF;
 SET v_year=p_year;
 IF p_year IS NULL THEN SELECT COALESCE(MAX(academic_year_id),-1) INTO v_year FROM academicyears WHERE college_id=p_college AND status=1 AND is_archived=0 AND deleted_at IS NULL;
 ELSEIF NOT EXISTS(SELECT 1 FROM academicyears WHERE academic_year_id=p_year AND college_id=p_college AND deleted_at IS NULL AND is_archived=0) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_FORBIDDEN'; END IF;
 IF EXISTS(SELECT 1 FROM users WHERE user_id=p_user AND academic_year_restricted=1) AND NOT EXISTS(SELECT 1 FROM user_academic_year_access WHERE user_id=p_user AND college_id=p_college AND academic_year_id=v_year) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_FORBIDDEN'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_identity$$
CREATE PROCEDURE sp_tf_self_identity(IN p_user BIGINT, IN p_college BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 SELECT f.faculty_id AS facultyId,f.user_id AS userId,f.college_id AS collegeId,c.college_name AS collegeName,f.faculty_code AS facultyCode,u.employee_user_id AS employeeId,f.faculty_name AS fullName,u.email,COALESCE(f.mobile,u.mobile) AS mobile,f.department_id AS departmentId,d.department_name AS departmentName,f.designation,f.qualification,f.specialization,f.experience_years AS experienceYears,DATE_FORMAT(f.date_of_joining,'%Y-%m-%d') AS dateOfJoining,p.about_me AS bio,p.city
 FROM faculty f JOIN users u ON u.user_id=f.user_id JOIN colleges c ON c.college_id=f.college_id LEFT JOIN departments d ON d.department_id=f.department_id AND d.college_id=f.college_id LEFT JOIN employee_profiles p ON p.user_id=f.user_id AND p.status=1 AND p.deleted_at IS NULL WHERE f.faculty_id=v_faculty AND f.college_id=p_college;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_allocations$$
CREATE PROCEDURE sp_tf_self_allocations(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
IF p_year IS NULL THEN
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 IF p_campus IS NOT NULL AND NOT EXISTS(SELECT 1 FROM campuses WHERE campus_id=p_campus AND college_id=p_college AND status=1 AND deleted_at IS NULL) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_FORBIDDEN'; END IF;
ELSE
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
END IF;
 SELECT a.allocation_id AS allocationId,a.faculty_id AS facultyId,a.college_id AS collegeId,a.campus_id AS campusId,a.academic_year_id AS academicYearId,a.academic_year_name AS academicYear,a.section_id AS sectionId,a.section_name AS sectionName,a.course_id AS courseId,a.course_name AS courseName,a.branch_id AS branchId,a.branch_name AS branchName,a.branch_code AS branchCode,a.semester_id AS semesterId,a.semester_number AS semesterNumber,a.semester_name AS semesterName,a.subject_id AS subjectId,a.subject_name AS subjectName,a.subject_code AS subjectCode,a.subject_type AS subjectType,a.credits,a.description,a.lecture_hours AS lectureHours,a.tutorial_hours AS tutorialHours,a.practical_hours AS practicalHours,a.periods_per_week AS periodsPerWeek,a.room AS classroomName,
 (SELECT COUNT(DISTINCT st.student_id) FROM student_section_assignments ss JOIN students st ON st.student_id=ss.student_id AND st.college_id=p_college AND st.status=1 AND st.deleted_at IS NULL AND st.academic_year_id=a.academic_year_id WHERE ss.section_id=a.section_id AND ss.academic_year_id=a.academic_year_id AND ss.status=1 AND ss.removed_at IS NULL) AS studentCount
 FROM vw_tf_self_allocations a JOIN academicyears ay ON ay.academic_year_id=a.academic_year_id AND ay.college_id=p_college AND ay.status=1 AND ay.is_archived=0 AND ay.deleted_at IS NULL
 WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND (p_year IS NULL OR a.academic_year_id=v_year)
 AND (p_campus IS NULL OR a.campus_id=p_campus)
 AND (NOT EXISTS(SELECT 1 FROM users u WHERE u.user_id=p_user AND u.academic_year_restricted=1)
      OR EXISTS(SELECT 1 FROM user_academic_year_access ya WHERE ya.user_id=p_user AND ya.college_id=p_college AND ya.academic_year_id=a.academic_year_id))
 ORDER BY a.academic_year_id DESC,a.section_name,a.subject_code,a.allocation_id;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_students$$
CREATE PROCEDURE sp_tf_self_students(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_section BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 IF p_section IS NOT NULL AND NOT EXISTS(
   SELECT 1 FROM vw_tf_self_allocations a WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) AND a.section_id=p_section
   UNION ALL
   SELECT 1 FROM sections s JOIN faculty f ON f.faculty_id=v_faculty AND f.employee_profile_id=s.class_teacher_employee_profile_id
   WHERE s.section_id=p_section AND s.college_id=p_college AND s.academic_year_id=v_year AND s.status=1 AND s.is_archived=0 AND s.deleted_at IS NULL AND (p_campus IS NULL OR s.campus_id=p_campus)
 ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
 SELECT roster.studentId,roster.rollNumber,roster.fullName,roster.email,roster.phone,roster.collegeId,roster.campusId,roster.sectionId,roster.sectionName,roster.courseId,roster.courseName,roster.branchId,roster.branchName,roster.semesterId,roster.semester,roster.semesterName,roster.academicYearId,roster.status
 FROM (
   SELECT st.student_id AS studentId,st.student_code AS rollNumber,st.full_name AS fullName,st.email,st.mobile AS phone,st.college_id AS collegeId,a.campus_id AS campusId,a.section_id AS sectionId,a.section_name AS sectionName,a.course_id AS courseId,a.course_name AS courseName,a.branch_id AS branchId,a.branch_name AS branchName,a.semester_id AS semesterId,a.semester_number AS semester,a.semester_name AS semesterName,a.academic_year_id AS academicYearId,'Active' AS status
   FROM vw_tf_self_allocations a JOIN student_section_assignments ss ON ss.section_id=a.section_id AND ss.academic_year_id=a.academic_year_id AND ss.status=1 AND ss.removed_at IS NULL
   JOIN students st ON st.student_id=ss.student_id AND st.college_id=p_college AND st.academic_year_id=a.academic_year_id AND st.status=1 AND st.deleted_at IS NULL
   WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) AND (p_section IS NULL OR a.section_id=p_section)
   UNION
   SELECT st.student_id AS studentId,st.student_code AS rollNumber,st.full_name AS fullName,st.email,st.mobile AS phone,st.college_id AS collegeId,s.campus_id AS campusId,s.section_id AS sectionId,s.section_name AS sectionName,s.course_id AS courseId,c.course_name AS courseName,s.branch_id AS branchId,b.branch_name AS branchName,s.semester_id AS semesterId,se.semester_number AS semester,se.semester_name AS semesterName,s.academic_year_id AS academicYearId,'Active' AS status
   FROM sections s JOIN faculty f ON f.faculty_id=v_faculty AND f.employee_profile_id=s.class_teacher_employee_profile_id
   JOIN student_section_assignments ss ON ss.section_id=s.section_id AND ss.academic_year_id=s.academic_year_id AND ss.status=1 AND ss.removed_at IS NULL
   JOIN students st ON st.student_id=ss.student_id AND st.college_id=p_college AND st.academic_year_id=s.academic_year_id AND st.status=1 AND st.deleted_at IS NULL
   JOIN courses c ON c.course_id=s.course_id AND c.college_id=s.college_id AND c.status=1 AND c.deleted_at IS NULL
   JOIN branches b ON b.branch_id=s.branch_id AND b.course_id=c.course_id AND b.status=1 AND b.deleted_at IS NULL
   JOIN semesters se ON se.semester_id=s.semester_id AND se.course_id=s.course_id AND se.branch_id=s.branch_id AND se.academic_year_id=s.academic_year_id AND se.is_archived=0
   WHERE s.college_id=p_college AND s.academic_year_id=v_year AND s.status=1 AND s.is_archived=0 AND s.deleted_at IS NULL AND (p_campus IS NULL OR s.campus_id=p_campus) AND (p_section IS NULL OR s.section_id=p_section)
 ) roster ORDER BY roster.rollNumber;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_timetable$$
CREATE PROCEDURE sp_tf_self_timetable(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_date DATE)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT DISTINCT e.timetable_entry_id AS id,e.faculty_id AS facultyId,a.college_id AS collegeId,a.campus_id AS campusId,t.timetable_id AS timetableId,a.academic_year_id AS academicYearId,e.subject_id AS subjectId,a.subject_code AS subjectCode,a.subject_name AS subjectName,e.section_id AS sectionId,a.section_name AS sectionName,UPPER(e.day_of_week) AS dayOfWeek,CONCAT(UCASE(LEFT(e.day_of_week,1)),LCASE(SUBSTRING(e.day_of_week,2))) AS day,TIME_FORMAT(sl.start_time,'%H:%i') AS startTime,TIME_FORMAT(sl.end_time,'%H:%i') AS endTime,CONCAT(TIME_FORMAT(sl.start_time,'%H:%i'),' - ',TIME_FORMAT(sl.end_time,'%H:%i')) AS slotTime,e.classroom AS room,e.entry_type AS type,e.schedule_group_key AS scheduleGroupKey
 FROM vw_tf_self_allocations a JOIN timetable_entries e ON e.faculty_id=a.faculty_id AND e.subject_id=a.subject_id AND e.section_id=a.section_id AND e.status=1
 JOIN timetables t ON t.timetable_id=e.timetable_id AND t.academic_year_id=a.academic_year_id AND t.semester_id=a.semester_id AND t.section_id=a.section_id AND t.is_published=1 AND UPPER(t.status)='PUBLISHED' AND (t.effective_from IS NULL OR t.effective_from<=p_date) AND (t.effective_to IS NULL OR t.effective_to>=p_date)
 JOIN timetable_slots sl ON sl.timetable_slot_id=e.timetable_slot_id AND sl.timetable_id=t.timetable_id AND sl.status=1
 WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) ORDER BY dayOfWeek,startTime,id;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_attendance$$
CREATE PROCEDURE sp_tf_self_attendance(IN p_user BIGINT, IN p_college BIGINT, IN p_from DATE, IN p_to DATE)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 SELECT attendance_id AS id,faculty_id AS facultyId,DATE_FORMAT(attendance_date,'%Y-%m-%d') AS attendanceDate,status,check_in AS checkIn,check_out AS checkOut,remarks FROM faculty_attendance WHERE faculty_id=v_faculty AND attendance_date BETWEEN p_from AND p_to ORDER BY attendance_date DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_documents$$
CREATE PROCEDURE sp_tf_self_documents(IN p_user BIGINT, IN p_college BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 SELECT faculty_document_id AS id,document_name AS title,document_type AS category,COALESCE(original_file_name,file_name) AS fileName,file_size AS fileSize,DATE_FORMAT(expiry_date,'%Y-%m-%d') AS validUntil,DATE_FORMAT(created_at,'%Y-%m-%d') AS uploadedAt,is_verified AS isVerified FROM faculty_documents WHERE faculty_id=v_faculty AND user_id=p_user AND status=1 AND deleted_at IS NULL ORDER BY created_at DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_notifications$$
CREATE PROCEDURE sp_tf_self_notifications(IN p_user BIGINT, IN p_college BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 SELECT notification_id AS id,title,message,module_key AS module,target_route AS targetRoute,entity_type AS entityType,entity_id AS entityId,notification_status AS status,CASE WHEN read_at IS NOT NULL OR notification_status='READ' THEN 1 ELSE 0 END AS `read`,DATE_FORMAT(created_at,'%Y-%m-%d') AS date,DATE_FORMAT(created_at,'%H:%i') AS timestamp FROM faculty_module_notifications WHERE college_id=p_college AND faculty_id=v_faculty
 UNION ALL
 SELECT notification_id AS id,title,message,notification_type AS module,NULL AS targetRoute,NULL AS entityType,shortage_id AS entityId,notification_status AS status,CASE WHEN read_at IS NOT NULL OR notification_status='READ' THEN 1 ELSE 0 END AS `read`,DATE_FORMAT(COALESCE(sent_at,created_at),'%Y-%m-%d') AS date,DATE_FORMAT(COALESCE(sent_at,created_at),'%H:%i') AS timestamp FROM faculty_attendance_notifications WHERE faculty_id=v_faculty
 ORDER BY date DESC,timestamp DESC,id DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_notification_read$$
CREATE PROCEDURE sp_tf_self_notification_read(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM faculty_module_notifications WHERE notification_id=p_id AND college_id=p_college AND faculty_id=v_faculty) AND NOT EXISTS(SELECT 1 FROM faculty_attendance_notifications WHERE notification_id=p_id AND faculty_id=v_faculty) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
 UPDATE faculty_module_notifications SET notification_status='READ',read_at=COALESCE(read_at,UTC_TIMESTAMP()),updated_at=UTC_TIMESTAMP(),updated_by=p_user WHERE college_id=p_college AND faculty_id=v_faculty AND (p_id IS NULL OR notification_id=p_id) AND read_at IS NULL;
 UPDATE faculty_attendance_notifications SET notification_status='READ',read_at=COALESCE(read_at,UTC_TIMESTAMP()),updated_at=UTC_TIMESTAMP(),updated_by=p_user WHERE faculty_id=v_faculty AND (p_id IS NULL OR notification_id=p_id) AND read_at IS NULL;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_leave_cancel$$
CREATE PROCEDURE sp_tf_self_leave_cancel(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 IF NOT EXISTS(SELECT 1 FROM faculty_leave_requests WHERE leave_request_id=p_id AND faculty_id=v_faculty) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
 UPDATE faculty_leave_requests SET status='Cancelled',decision_date=UTC_DATE(),updated_at=UTC_TIMESTAMP(),updated_by=p_user WHERE leave_request_id=p_id AND faculty_id=v_faculty AND status='Pending';
 IF ROW_COUNT()<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_CONFLICT'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_materials$$
CREATE PROCEDURE sp_tf_self_materials(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT DISTINCT m.material_id AS Id,m.subject_id AS SubjectId,a.subject_name AS SubjectName,a.subject_code AS SubjectCode,m.title AS Title,m.file_name AS FileName,m.file_size AS FileSize,m.file_type AS Type,DATE_FORMAT(m.created_at,'%Y-%m-%d') AS UploadedAt,m.downloads_count AS DownloadsCount,ms.section_id AS SectionId
 FROM tf_self_materials m JOIN tf_self_material_sections ms ON ms.material_id=m.material_id JOIN vw_tf_self_allocations a ON a.section_id=ms.section_id AND a.subject_id=m.subject_id AND a.academic_year_id=m.academic_year_id AND a.campus_id <=> m.campus_id
 WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) AND m.faculty_id=v_faculty AND m.college_id=p_college AND m.deleted_at IS NULL ORDER BY Id DESC,SectionId;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_material_save$$
CREATE PROCEDURE sp_tf_self_material_save(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_id BIGINT, IN p_subject BIGINT, IN p_title VARCHAR(250), IN p_sections JSON, IN p_filename VARCHAR(255), IN p_type VARCHAR(10), IN p_bytes LONGBLOB)
SQL SECURITY INVOKER
BEGIN
 DECLARE v_faculty BIGINT; DECLARE v_year BIGINT; DECLARE v_id BIGINT; DECLARE v_subject BIGINT; DECLARE v_campus BIGINT; DECLARE v_old_campus BIGINT; DECLARE v_count INT; DECLARE v_campuses INT;
 DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 IF p_title IS NULL OR CHAR_LENGTH(TRIM(p_title))=0 OR p_sections IS NULL OR JSON_TYPE(p_sections)<>'ARRAY' OR JSON_LENGTH(p_sections) NOT BETWEEN 1 AND 200 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID'; END IF;
 START TRANSACTION;
 IF p_id IS NULL THEN SET v_subject=p_subject;
 ELSE
   SELECT subject_id,campus_id INTO v_subject,v_old_campus FROM tf_self_materials WHERE material_id=p_id AND faculty_id=v_faculty AND college_id=p_college AND academic_year_id=v_year AND deleted_at IS NULL AND (p_campus IS NULL OR campus_id=p_campus) FOR UPDATE;
   IF v_subject IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
 END IF;
 SELECT COUNT(DISTINCT a.section_id),COUNT(DISTINCT COALESCE(a.campus_id,-1)),MAX(a.campus_id) INTO v_count,v_campuses,v_campus
 FROM JSON_TABLE(p_sections,'$[*]' COLUMNS(section_id BIGINT PATH '$' ERROR ON ERROR)) j JOIN vw_tf_self_allocations a ON a.section_id=j.section_id AND a.subject_id=v_subject
 WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus);
 IF v_count<>JSON_LENGTH(p_sections) OR v_campuses<>1 OR (p_id IS NOT NULL AND NOT (v_old_campus <=> v_campus)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID'; END IF;
 IF p_id IS NULL THEN
   IF p_filename IS NULL OR p_type NOT IN('PDF','PPT','PPTX','DOC','DOCX','XLS','XLSX','ZIP') OR p_bytes IS NULL OR OCTET_LENGTH(p_bytes) NOT BETWEEN 1 AND 10485760 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID'; END IF;
   INSERT INTO tf_self_materials(faculty_id,college_id,academic_year_id,campus_id,subject_id,title,file_name,file_type,file_bytes,file_size) VALUES(v_faculty,p_college,v_year,v_campus,v_subject,TRIM(p_title),p_filename,p_type,p_bytes,OCTET_LENGTH(p_bytes)); SET v_id=LAST_INSERT_ID();
 ELSE
   SET v_id=p_id; UPDATE tf_self_materials SET title=TRIM(p_title),updated_at=UTC_TIMESTAMP() WHERE material_id=v_id;
   DELETE FROM tf_self_material_sections WHERE material_id=v_id;
 END IF;
 INSERT INTO tf_self_material_sections(material_id,section_id) SELECT v_id,j.section_id FROM JSON_TABLE(p_sections,'$[*]' COLUMNS(section_id BIGINT PATH '$' ERROR ON ERROR)) j;
 COMMIT; SELECT v_id AS id;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_material_delete$$
CREATE PROCEDURE sp_tf_self_material_delete(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_id BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 UPDATE tf_self_materials m SET m.deleted_at=UTC_TIMESTAMP(),m.updated_at=UTC_TIMESTAMP() WHERE m.material_id=p_id AND m.faculty_id=v_faculty AND m.college_id=p_college AND m.academic_year_id=v_year AND m.deleted_at IS NULL AND (p_campus IS NULL OR m.campus_id=p_campus);
 IF ROW_COUNT()<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_material_download$$
CREATE PROCEDURE sp_tf_self_material_download(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_id BIGINT)
SQL SECURITY INVOKER
BEGIN
 DECLARE v_faculty BIGINT; DECLARE v_year BIGINT; DECLARE v_id BIGINT;
 DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 START TRANSACTION;
 SELECT m.material_id INTO v_id FROM tf_self_materials m WHERE m.material_id=p_id AND m.faculty_id=v_faculty AND m.college_id=p_college AND m.academic_year_id=v_year AND m.deleted_at IS NULL AND (p_campus IS NULL OR m.campus_id=p_campus) AND EXISTS(SELECT 1 FROM tf_self_material_sections ms JOIN vw_tf_self_allocations a ON a.section_id=ms.section_id AND a.subject_id=m.subject_id AND a.academic_year_id=m.academic_year_id AND a.campus_id <=> m.campus_id WHERE ms.material_id=m.material_id AND a.faculty_id=v_faculty AND a.college_id=p_college) FOR UPDATE;
 IF v_id IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
 UPDATE tf_self_materials SET downloads_count=downloads_count+1 WHERE material_id=v_id;
 SELECT file_bytes AS Content,file_name AS FileName FROM tf_self_materials WHERE material_id=v_id;
 COMMIT;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_exams$$
CREATE PROCEDURE sp_tf_self_exams(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT DISTINCT e.exam_id AS examId,e.exam_name AS examName,e.exam_code AS examCode,e.exam_type_id AS examTypeId,et.type_name AS examTypeName,e.academic_year_id AS academicYearId,ay.academic_year_name AS academicYear,e.semester_id AS semesterId,sem.semester_number AS semesterNumber,sem.semester_name AS semesterName,e.branch_id AS branchId,br.branch_code AS branchCode,br.branch_name AS branchName,a.section_id AS sectionId,a.section_name AS sectionName,a.subject_id AS subjectId,a.subject_code AS subjectCode,a.subject_name AS subjectName,es.maximum_marks AS maximumMarks,es.passing_marks AS passingMarks,DATE_FORMAT(e.start_date,'%Y-%m-%d') AS startDate,DATE_FORMAT(e.end_date,'%Y-%m-%d') AS endDate,e.status AS statusValue
 FROM vw_tf_self_allocations a JOIN exams e ON e.college_id=a.college_id AND e.academic_year_id=a.academic_year_id AND e.course_id=a.course_id AND e.branch_id=a.branch_id AND e.semester_id=a.semester_id AND e.status=1 AND e.deleted_at IS NULL
 JOIN exam_types et ON et.exam_type_id=e.exam_type_id AND et.college_id=e.college_id AND et.status=1 AND et.deleted_at IS NULL
 JOIN academicyears ay ON ay.academic_year_id=e.academic_year_id
 JOIN semesters sem ON sem.semester_id=e.semester_id
 JOIN branches br ON br.branch_id=e.branch_id
 LEFT JOIN exam_schedules es ON es.exam_id=e.exam_id AND es.subject_id=a.subject_id AND (es.section_id IS NULL OR es.section_id=a.section_id) AND es.status=1 AND es.deleted_at IS NULL
 WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) ORDER BY startDate,examId;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_exam_schedules$$
CREATE PROCEDURE sp_tf_self_exam_schedules(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT DISTINCT es.exam_schedule_id AS id,e.exam_id AS examId,e.exam_name AS examName,e.exam_code AS examCode,et.type_name AS examTypeName,ay.academic_year_name AS academicYear,sem.semester_number AS semesterNumber,sem.semester_name AS semesterName,br.branch_code AS branchCode,br.branch_name AS branchName,a.subject_id AS subjectId,a.subject_code AS subjectCode,a.subject_name AS subjectName,a.section_id AS sectionId,a.section_name AS sectionName,es.maximum_marks AS maximumMarks,es.passing_marks AS passingMarks,DATE_FORMAT(es.exam_date,'%Y-%m-%d') AS date,TIME_FORMAT(es.start_time,'%H:%i') AS startTime,TIME_FORMAT(es.end_time,'%H:%i') AS endTime,es.instructions,halls.roomName AS room,halls.roomName,halls.classroomName,halls.classroomCode,halls.invigilators
 FROM vw_tf_self_allocations a JOIN exams e ON e.college_id=a.college_id AND e.academic_year_id=a.academic_year_id AND e.course_id=a.course_id AND e.branch_id=a.branch_id AND e.semester_id=a.semester_id AND e.status=1 AND e.deleted_at IS NULL
 JOIN exam_types et ON et.exam_type_id=e.exam_type_id AND et.college_id=e.college_id AND et.status=1 AND et.deleted_at IS NULL
 JOIN academicyears ay ON ay.academic_year_id=e.academic_year_id
 JOIN semesters sem ON sem.semester_id=e.semester_id
 JOIN branches br ON br.branch_id=e.branch_id
 JOIN exam_schedules es ON es.exam_id=e.exam_id AND es.subject_id=a.subject_id AND (es.section_id IS NULL OR es.section_id=a.section_id) AND es.status=1 AND es.deleted_at IS NULL
 LEFT JOIN (
   SELECT exam_schedule_id,
     GROUP_CONCAT(DISTINCT COALESCE(NULLIF(TRIM(classroom_name),''),NULLIF(TRIM(classroom_code),'')) ORDER BY COALESCE(NULLIF(TRIM(classroom_name),''),NULLIF(TRIM(classroom_code),'')) SEPARATOR ', ') AS roomName,
     GROUP_CONCAT(DISTINCT classroom_name ORDER BY classroom_name SEPARATOR ', ') AS classroomName,
     GROUP_CONCAT(DISTINCT classroom_code ORDER BY classroom_code SEPARATOR ', ') AS classroomCode,
     GROUP_CONCAT(DISTINCT invigilator_name ORDER BY invigilator_name SEPARATOR ', ') AS invigilators
   FROM vw_exam_hall_allocation_details
   WHERE status=1
   GROUP BY exam_schedule_id
 ) halls ON halls.exam_schedule_id=es.exam_schedule_id
 WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus) ORDER BY date,startTime,id;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_meetings$$
CREATE PROCEDURE sp_tf_self_meetings(IN p_user BIGINT, IN p_college BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 SELECT m.meeting_id AS id,m.title,m.meeting_type AS type,m.description,DATE_FORMAT(m.meeting_date,'%Y-%m-%d') AS date,TIME_FORMAT(m.start_time,'%H:%i') AS startTime,TIME_FORMAT(m.end_time,'%H:%i') AS endTime,m.venue,m.status,p.invitation_status AS invitationStatus FROM meetings m LEFT JOIN meeting_participants p ON p.meeting_id=m.meeting_id AND p.user_id=p_user WHERE m.college_id=p_college AND m.deleted_at IS NULL AND m.status<>'CANCELLED' AND (p.user_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM meeting_participants all_participants WHERE all_participants.meeting_id=m.meeting_id)) ORDER BY m.meeting_date DESC,m.start_time;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_meeting_response$$
CREATE PROCEDURE sp_tf_self_meeting_response(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT, IN p_status VARCHAR(30))
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT;
 CALL sp_tf_self_owner(p_user,p_college,v_faculty);
 IF p_status IS NULL OR p_status NOT IN('ACCEPTED','DECLINED','TENTATIVE') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID'; END IF;
 IF NOT EXISTS(SELECT 1 FROM meetings m JOIN meeting_participants p ON p.meeting_id=m.meeting_id WHERE m.meeting_id=p_id AND m.college_id=p_college AND m.deleted_at IS NULL AND p.user_id=p_user) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
 UPDATE meeting_participants p JOIN meetings m ON m.meeting_id=p.meeting_id SET p.invitation_status=p_status,p.response_at=UTC_TIMESTAMP(),p.updated_by=p_user WHERE m.meeting_id=p_id AND m.college_id=p_college AND m.deleted_at IS NULL AND m.status='SCHEDULED' AND p.user_id=p_user;
 IF ROW_COUNT()<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_CONFLICT'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_events$$
CREATE PROCEDURE sp_tf_self_events(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT e.event_id AS id,e.event_name AS title,e.event_type AS type,e.description,e.venue,e.start_at AS startAt,e.end_at AS endAt,e.registration_opens_at AS registrationOpensAt,e.registration_closes_at AS registrationClosesAt,e.registration_fee AS registrationFee,e.status,r.status AS registrationStatus FROM events e LEFT JOIN event_registrations r ON r.event_id=e.event_id AND r.user_id=p_user AND r.participant_type='STAFF' WHERE e.college_id=p_college AND e.deleted_at IS NULL AND e.status IN('PUBLISHED','ONGOING','COMPLETED') AND (e.academic_year_id IS NULL OR e.academic_year_id=v_year) AND (e.department_id IS NULL OR EXISTS(SELECT 1 FROM faculty f WHERE f.faculty_id=v_faculty AND f.department_id=e.department_id)) AND p_campus IS NULL ORDER BY e.start_at DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_placements$$
CREATE PROCEDURE sp_tf_self_placements(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT d.drive_id AS id,d.drive_name AS driveName,d.job_title AS jobTitle,d.drive_start_at AS driveStartAt,d.drive_end_at AS driveEndAt,d.venue,d.drive_status AS status,d.company_id AS companyId FROM placement_drives d WHERE d.college_id=p_college AND d.academic_year_id=v_year AND d.deleted_at IS NULL ORDER BY d.drive_start_at DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_dashboard$$
CREATE PROCEDURE sp_tf_self_dashboard(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_date DATE)
SQL SECURITY INVOKER
BEGIN
 DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT v_year AS academicYearId,
 (SELECT academic_year_name FROM academicyears WHERE academic_year_id=v_year AND college_id=p_college) AS academicYear,
 COUNT(DISTINCT a.subject_id) AS mySubjects,COUNT(DISTINCT a.section_id) AS assignedSections,
 (SELECT COUNT(DISTINCT st.student_id) FROM vw_tf_self_allocations x JOIN student_section_assignments ss ON ss.section_id=x.section_id AND ss.academic_year_id=x.academic_year_id AND ss.status=1 AND ss.removed_at IS NULL JOIN students st ON st.student_id=ss.student_id AND st.college_id=p_college AND st.academic_year_id=v_year AND st.status=1 AND st.deleted_at IS NULL WHERE x.faculty_id=v_faculty AND x.college_id=p_college AND x.academic_year_id=v_year AND (p_campus IS NULL OR x.campus_id=p_campus)) AS myStudents,
 (SELECT COUNT(DISTINCT COALESCE(NULLIF(te.schedule_group_key,''),CONCAT('entry:',te.timetable_entry_id))) FROM vw_tf_self_allocations x JOIN timetable_entries te ON te.faculty_id=x.faculty_id AND te.subject_id=x.subject_id AND te.section_id=x.section_id AND te.status=1 JOIN timetables t ON t.timetable_id=te.timetable_id AND t.section_id=x.section_id AND t.academic_year_id=x.academic_year_id AND t.semester_id=x.semester_id AND t.is_published=1 AND UPPER(t.status)='PUBLISHED' AND (t.effective_from IS NULL OR t.effective_from<=p_date) AND (t.effective_to IS NULL OR t.effective_to>=p_date) JOIN timetable_slots sl ON sl.timetable_slot_id=te.timetable_slot_id AND sl.timetable_id=t.timetable_id AND sl.status=1 WHERE x.faculty_id=v_faculty AND x.college_id=p_college AND x.academic_year_id=v_year AND (p_campus IS NULL OR x.campus_id=p_campus) AND UPPER(te.day_of_week)=ELT(WEEKDAY(p_date)+1,'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY')) AS todaysClasses
 FROM vw_tf_self_allocations a WHERE a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus);
END$$
DROP PROCEDURE IF EXISTS sp_tf_self_electives$$
CREATE PROCEDURE sp_tf_self_electives(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
 DECLARE v_faculty BIGINT; DECLARE v_year BIGINT;
 CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
 SELECT DISTINCT ea.selection_id AS id,ea.approval_id AS approvalId,st.student_id AS studentId,st.full_name AS studentName,st.student_code AS rollNumber,a.subject_id AS subjectId,a.subject_code AS subjectCode,a.subject_name AS subjectName,a.section_id AS sectionId,a.section_name AS sectionName,ea.approval_status AS status,ea.remarks,DATE_FORMAT(sel.selected_at,'%Y-%m-%d') AS requestedAt
 FROM elective_approvals ea JOIN student_elective_selections sel ON sel.selection_id=ea.selection_id AND sel.student_id=ea.student_id AND sel.subject_id=ea.subject_id AND sel.elective_group_id=ea.elective_group_id
 JOIN students st ON st.student_id=sel.student_id AND st.college_id=p_college AND st.academic_year_id=v_year AND st.status=1 AND st.deleted_at IS NULL
 JOIN student_section_assignments ss ON ss.student_id=st.student_id AND ss.academic_year_id=v_year AND ss.status=1 AND ss.removed_at IS NULL
 JOIN vw_tf_self_allocations a ON a.section_id=ss.section_id AND a.subject_id=sel.subject_id AND a.academic_year_id=sel.academic_year_id AND a.semester_id=sel.semester_id
 WHERE ea.faculty_id=v_faculty AND a.faculty_id=v_faculty AND a.college_id=p_college AND a.academic_year_id=v_year AND (p_campus IS NULL OR a.campus_id=p_campus)
 ORDER BY requestedAt DESC,id DESC;
END$$
DELIMITER ;

-- Requires the Teaching Faculty self-service allocation view and scope procedures.
CREATE TABLE IF NOT EXISTS tf_course_assignments (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    college_id BIGINT NOT NULL,
    faculty_id BIGINT NOT NULL,
    allocation_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL,
    details JSON NOT NULL,
    INDEX ix_tf_course_assignment_owner (college_id, faculty_id, allocation_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tf_course_assignment_students (
    assignment_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    submission JSON NULL,
    PRIMARY KEY (assignment_id, student_id),
    INDEX ix_tf_course_assignment_student (student_id, assignment_id),
    CONSTRAINT fk_tf_course_assignment_roster
        FOREIGN KEY (assignment_id) REFERENCES tf_course_assignments(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tf_course_assignment_files (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    assignment_id BIGINT NOT NULL,
    student_id BIGINT NULL,
    file_name VARCHAR(255) NOT NULL,
    content MEDIUMBLOB NOT NULL,
    CONSTRAINT fk_tf_course_assignment_file
        FOREIGN KEY (assignment_id) REFERENCES tf_course_assignments(id) ON DELETE CASCADE,
    CONSTRAINT fk_tf_course_assignment_submission_file
        FOREIGN KEY (assignment_id, student_id)
        REFERENCES tf_course_assignment_students(assignment_id, student_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tf_course_assignment_grading (
    college_id BIGINT NOT NULL,
    faculty_id BIGINT NOT NULL,
    thresholds JSON NOT NULL,
    PRIMARY KEY (college_id, faculty_id)
) ENGINE=InnoDB;

DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_assignment_list$$
CREATE PROCEDURE sp_tf_self_assignment_list(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    DECLARE v_year BIGINT;
    CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
    SELECT a.id,a.status,a.details,allocation.academic_year_name AS AcademicYear,
        (SELECT JSON_ARRAYAGG(r.student_id) FROM tf_course_assignment_students r WHERE r.assignment_id=a.id) AS StudentIds,
        (SELECT JSON_OBJECTAGG(r.student_id,JSON_SET(COALESCE(r.submission,JSON_OBJECT('status','Pending')),'$.files',
            COALESCE((SELECT JSON_ARRAYAGG(JSON_OBJECT('id',f.id,'name',f.file_name,'size',OCTET_LENGTH(f.content)))
                FROM tf_course_assignment_files f WHERE f.assignment_id=r.assignment_id AND f.student_id=r.student_id),JSON_ARRAY())))
            FROM tf_course_assignment_students r WHERE r.assignment_id=a.id) AS Submissions,
        (SELECT JSON_ARRAYAGG(JSON_OBJECT('id',f.id,'name',f.file_name,'size',OCTET_LENGTH(f.content)))
            FROM tf_course_assignment_files f WHERE f.assignment_id=a.id AND f.student_id IS NULL) AS ReferenceFiles
    FROM tf_course_assignments a JOIN vw_tf_self_allocations allocation
        ON allocation.allocation_id=a.allocation_id AND allocation.college_id=a.college_id AND allocation.faculty_id=a.faculty_id
    WHERE a.college_id=p_college AND a.faculty_id=v_faculty AND allocation.academic_year_id=v_year
        AND (p_campus IS NULL OR allocation.campus_id=p_campus) AND (p_id IS NULL OR a.id=p_id)
    ORDER BY a.id DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_lock$$
CREATE PROCEDURE sp_tf_self_assignment_lock(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_campus BIGINT, IN p_year BIGINT, OUT v_allocation BIGINT, OUT v_details JSON)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    DECLARE v_year BIGINT;
    CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
    SET v_allocation=NULL;
    SELECT a.allocation_id,a.details INTO v_allocation,v_details
    FROM tf_course_assignments a JOIN vw_tf_self_allocations allocation
        ON allocation.allocation_id=a.allocation_id AND allocation.college_id=a.college_id AND allocation.faculty_id=a.faculty_id
    WHERE a.id=p_id AND a.college_id=p_college AND a.faculty_id=v_faculty AND allocation.academic_year_id=v_year
        AND (p_campus IS NULL OR allocation.campus_id=p_campus)
    FOR UPDATE;
    IF v_allocation IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_save$$
CREATE PROCEDURE sp_tf_self_assignment_save(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_campus BIGINT, IN p_year BIGINT, IN p_allocation BIGINT, IN p_status VARCHAR(20), IN p_details JSON, IN p_students JSON)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    DECLARE v_year BIGINT;
    DECLARE v_id BIGINT;
    DECLARE v_section BIGINT;
    DECLARE v_previous BIGINT;
    DECLARE v_previous_details JSON;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    CALL sp_tf_self_scope(p_user,p_college,p_campus,p_year,v_faculty,v_year);
    START TRANSACTION;
    SET v_id=p_id;
    IF v_id IS NOT NULL THEN
        CALL sp_tf_self_assignment_lock(p_user,p_college,v_id,p_campus,p_year,v_previous,v_previous_details);
        IF v_previous<>p_allocation THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_CONFLICT'; END IF;
    END IF;
    SELECT section_id INTO v_section FROM vw_tf_self_allocations
    WHERE allocation_id=p_allocation AND faculty_id=v_faculty AND college_id=p_college AND academic_year_id=v_year
        AND (p_campus IS NULL OR campus_id=p_campus);
    IF v_section IS NULL OR EXISTS(
        SELECT 1 FROM JSON_TABLE(p_students,'$[*]' COLUMNS(student_id BIGINT PATH '$')) requested
        WHERE NOT EXISTS(
            SELECT 1 FROM student_section_assignments r JOIN students s ON s.student_id=r.student_id
            WHERE r.student_id=requested.student_id AND r.section_id=v_section AND r.academic_year_id=v_year
                AND r.status=1 AND r.removed_at IS NULL AND s.college_id=p_college
                AND s.academic_year_id=v_year AND s.status=1 AND s.deleted_at IS NULL)
        AND NOT EXISTS(SELECT 1 FROM tf_course_assignment_students prior
            WHERE prior.assignment_id=v_id AND prior.student_id=requested.student_id)
    ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID'; END IF;

    IF v_id IS NULL THEN
        INSERT INTO tf_course_assignments(college_id,faculty_id,allocation_id,status,details)
        VALUES(p_college,v_faculty,p_allocation,p_status,p_details);
        SET v_id=LAST_INSERT_ID();
    ELSE
        IF EXISTS(
            SELECT 1 FROM tf_course_assignment_students s WHERE s.assignment_id=v_id AND (
                (NOT EXISTS(SELECT 1 FROM JSON_TABLE(p_students,'$[*]' COLUMNS(student_id BIGINT PATH '$')) requested
                    WHERE requested.student_id=s.student_id)
                    AND (s.submission IS NOT NULL OR EXISTS(SELECT 1 FROM tf_course_assignment_files f
                        WHERE f.assignment_id=s.assignment_id AND f.student_id=s.student_id)))
                OR (JSON_TYPE(JSON_EXTRACT(s.submission,'$.marks')) IN ('INTEGER','DOUBLE','DECIMAL')
                    AND CAST(JSON_UNQUOTE(JSON_EXTRACT(s.submission,'$.marks')) AS DECIMAL(12,4)) >
                        CAST(JSON_UNQUOTE(JSON_EXTRACT(p_details,'$.maxMarks')) AS DECIMAL(12,4)))
            )
        ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_CONFLICT'; END IF;
        UPDATE tf_course_assignments SET details=p_details,status=p_status WHERE id=v_id;
        DELETE s FROM tf_course_assignment_students s WHERE s.assignment_id=v_id
            AND NOT EXISTS(SELECT 1 FROM JSON_TABLE(p_students,'$[*]' COLUMNS(student_id BIGINT PATH '$')) requested
                WHERE requested.student_id=s.student_id);
    END IF;
    INSERT INTO tf_course_assignment_students(assignment_id,student_id)
    SELECT v_id,requested.student_id FROM JSON_TABLE(p_students,'$[*]' COLUMNS(student_id BIGINT PATH '$')) requested
    WHERE NOT EXISTS(SELECT 1 FROM tf_course_assignment_students s WHERE s.assignment_id=v_id AND s.student_id=requested.student_id);
    IF p_status='Published' THEN
        INSERT INTO student_module_notifications(college_id,student_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
        SELECT p_college,s.student_id,'assignments',CONCAT('New assignment: ',JSON_UNQUOTE(JSON_EXTRACT(p_details,'$.title'))),
               'A new assignment has been published for your subject and section.','/student-portal/assignments','assignment',v_id,p_user
        FROM tf_course_assignment_students s
        WHERE s.assignment_id=v_id
          AND NOT EXISTS (SELECT 1 FROM student_module_notifications n WHERE n.college_id=p_college AND n.student_id=s.student_id AND n.module_key='assignments' AND n.entity_type='assignment' AND n.entity_id=v_id);
    END IF;
    COMMIT;
    SELECT v_id;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_change$$
CREATE PROCEDURE sp_tf_self_assignment_change(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_campus BIGINT, IN p_year BIGINT, IN p_status VARCHAR(20))
SQL SECURITY INVOKER
BEGIN
    DECLARE v_allocation BIGINT;
    DECLARE v_details JSON;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;
    CALL sp_tf_self_assignment_lock(p_user,p_college,p_id,p_campus,p_year,v_allocation,v_details);
    IF p_status IS NULL THEN DELETE FROM tf_course_assignments WHERE id=p_id;
    ELSE UPDATE tf_course_assignments SET status=p_status WHERE id=p_id;
    END IF;
    COMMIT;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_submission$$
CREATE PROCEDURE sp_tf_self_assignment_submission(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_student BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_submission JSON)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_allocation BIGINT;
    DECLARE v_details JSON;
    DECLARE v_status VARCHAR(20);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;
    CALL sp_tf_self_assignment_lock(p_user,p_college,p_id,p_campus,p_year,v_allocation,v_details);
    IF NOT EXISTS(SELECT 1 FROM tf_course_assignment_students WHERE assignment_id=p_id AND student_id=p_student)
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
    IF JSON_TYPE(JSON_EXTRACT(p_submission,'$.marks')) IN ('INTEGER','DOUBLE','DECIMAL') AND
        CAST(JSON_UNQUOTE(JSON_EXTRACT(p_submission,'$.marks')) AS DECIMAL(12,4)) >
        CAST(JSON_UNQUOTE(JSON_EXTRACT(v_details,'$.maxMarks')) AS DECIMAL(12,4))
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_INVALID'; END IF;
    SET v_status=JSON_UNQUOTE(JSON_EXTRACT(p_submission,'$.status'));
    IF v_status IN ('Submitted','Late') THEN
        SET v_status=IF(LEFT(JSON_UNQUOTE(JSON_EXTRACT(p_submission,'$.submittedAt')),10) >
            JSON_UNQUOTE(JSON_EXTRACT(v_details,'$.submissionDeadline')),'Late','Submitted');
    END IF;
    UPDATE tf_course_assignment_students SET submission=JSON_SET(p_submission,'$.status',v_status)
    WHERE assignment_id=p_id AND student_id=p_student;
    INSERT INTO faculty_module_notifications(college_id,faculty_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
    SELECT p_college,a.faculty_id,'assignments','Assignment submitted',
           CONCAT('A student submitted: ',COALESCE(JSON_UNQUOTE(JSON_EXTRACT(v_details,'$.title')),'Assignment')),
           '/faculty-portal/assignments','assignment',p_id,p_user
    FROM tf_course_assignments a
    WHERE a.id=p_id
      AND NOT EXISTS (SELECT 1 FROM faculty_module_notifications n WHERE n.college_id=p_college AND n.faculty_id=a.faculty_id AND n.module_key='assignments' AND n.entity_type='assignment' AND n.entity_id=p_id AND n.title='Assignment submitted' AND n.created_at >= UTC_TIMESTAMP() - INTERVAL 5 SECOND);
    COMMIT;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_grading$$
CREATE PROCEDURE sp_tf_self_assignment_grading(IN p_user BIGINT, IN p_college BIGINT, IN p_thresholds JSON)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    CALL sp_tf_self_owner(p_user,p_college,v_faculty);
    IF p_thresholds IS NOT NULL THEN
        INSERT INTO tf_course_assignment_grading(college_id,faculty_id,thresholds)
        VALUES(p_college,v_faculty,p_thresholds) ON DUPLICATE KEY UPDATE thresholds=p_thresholds;
    END IF;
    SELECT (SELECT g.thresholds FROM tf_course_assignment_grading g WHERE g.college_id=p_college AND g.faculty_id=v_faculty) AS Thresholds;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_upload$$
CREATE PROCEDURE sp_tf_self_assignment_upload(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_student BIGINT, IN p_campus BIGINT, IN p_year BIGINT, IN p_name VARCHAR(255), IN p_bytes MEDIUMBLOB)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_allocation BIGINT;
    DECLARE v_details JSON;
    DECLARE v_file BIGINT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;
    CALL sp_tf_self_assignment_lock(p_user,p_college,p_id,p_campus,p_year,v_allocation,v_details);
    IF p_student IS NOT NULL AND NOT EXISTS(SELECT 1 FROM tf_course_assignment_students WHERE assignment_id=p_id AND student_id=p_student)
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
    INSERT INTO tf_course_assignment_files(assignment_id,student_id,file_name,content)
    VALUES(p_id,p_student,p_name,p_bytes);
    SET v_file=LAST_INSERT_ID();
    COMMIT;
    SELECT v_file;
END$$

DROP PROCEDURE IF EXISTS sp_tf_self_assignment_file$$
CREATE PROCEDURE sp_tf_self_assignment_file(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT,
    IN p_file BIGINT, IN p_delete BOOLEAN, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_allocation BIGINT;
    DECLARE v_details JSON;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;
    CALL sp_tf_self_assignment_lock(p_user,p_college,p_id,p_campus,p_year,v_allocation,v_details);
    IF NOT EXISTS(SELECT 1 FROM tf_course_assignment_files WHERE id=p_file AND assignment_id=p_id)
        THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
    IF p_delete THEN DELETE FROM tf_course_assignment_files WHERE id=p_file AND assignment_id=p_id;
    ELSE SELECT file_name AS FileName,content FROM tf_course_assignment_files WHERE id=p_file AND assignment_id=p_id;
    END IF;
    COMMIT;
END$$

DROP PROCEDURE IF EXISTS sp_tf_student_assignment_owner$$
CREATE PROCEDURE sp_tf_student_assignment_owner(IN p_user BIGINT, IN p_college BIGINT, OUT v_student BIGINT, OUT v_year BIGINT)
SQL SECURITY INVOKER
BEGIN
    SET v_student=NULL;
    SELECT MAX(s.student_id),MAX(s.academic_year_id) INTO v_student,v_year
    FROM students s JOIN users u ON u.user_id=s.user_id AND u.college_id=s.college_id AND u.status=1 AND u.deleted_at IS NULL
    WHERE s.user_id=p_user AND s.college_id=p_college AND s.status=1 AND s.deleted_at IS NULL
      AND (u.academic_year_restricted=0 OR EXISTS(
        SELECT 1 FROM user_academic_year_access y WHERE y.user_id=p_user AND y.college_id=p_college AND y.academic_year_id=s.academic_year_id))
    HAVING COUNT(*)=1;
    IF v_student IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
END$$

DROP PROCEDURE IF EXISTS sp_tf_student_assignments$$
CREATE PROCEDURE sp_tf_student_assignments(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_student BIGINT;
    DECLARE v_year BIGINT;
    CALL sp_tf_student_assignment_owner(p_user,p_college,v_student,v_year);
    SELECT a.id,a.status,a.details,allocation.academic_year_name AS AcademicYear,
        allocation.subject_name AS SubjectName,f.faculty_name AS FacultyName,
        JSON_UNQUOTE(JSON_EXTRACT(r.submission,'$.status')) AS SubmissionStatus,
        (SELECT JSON_ARRAYAGG(JSON_OBJECT('id',artifact.id,'name',artifact.file_name,'size',OCTET_LENGTH(artifact.content)))
            FROM tf_course_assignment_files artifact WHERE artifact.assignment_id=a.id AND artifact.student_id IS NULL) AS ReferenceFiles
    FROM tf_course_assignments a JOIN tf_course_assignment_students r ON r.assignment_id=a.id AND r.student_id=v_student
    JOIN vw_tf_self_allocations allocation ON allocation.allocation_id=a.allocation_id
        AND allocation.college_id=a.college_id AND allocation.faculty_id=a.faculty_id
    JOIN faculty f ON f.faculty_id=a.faculty_id
    WHERE a.college_id=p_college AND a.status='Published' AND allocation.academic_year_id=v_year
      AND (p_id IS NULL OR a.id=p_id)
      AND EXISTS(SELECT 1 FROM student_section_assignments roster
        WHERE roster.student_id=v_student AND roster.section_id=allocation.section_id AND roster.academic_year_id=v_year
          AND roster.status=1 AND roster.removed_at IS NULL)
    ORDER BY a.id DESC;
END$$

DROP PROCEDURE IF EXISTS sp_tf_student_assignment_file$$
CREATE PROCEDURE sp_tf_student_assignment_file(IN p_user BIGINT, IN p_college BIGINT, IN p_id BIGINT, IN p_file BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_student BIGINT;
    DECLARE v_year BIGINT;
    DECLARE v_name VARCHAR(255);
    DECLARE v_bytes MEDIUMBLOB;
    CALL sp_tf_student_assignment_owner(p_user,p_college,v_student,v_year);
    SELECT artifact.file_name,artifact.content INTO v_name,v_bytes
    FROM tf_course_assignment_files artifact
    JOIN tf_course_assignments a ON a.id=artifact.assignment_id AND a.college_id=p_college AND a.status='Published'
    JOIN tf_course_assignment_students r ON r.assignment_id=a.id AND r.student_id=v_student
    JOIN vw_tf_self_allocations allocation ON allocation.allocation_id=a.allocation_id
        AND allocation.college_id=a.college_id AND allocation.faculty_id=a.faculty_id
    WHERE a.id=p_id AND artifact.id=p_file AND artifact.student_id IS NULL AND allocation.academic_year_id=v_year
      AND EXISTS(SELECT 1 FROM student_section_assignments roster
        WHERE roster.student_id=v_student AND roster.section_id=allocation.section_id AND roster.academic_year_id=v_year
          AND roster.status=1 AND roster.removed_at IS NULL);
    IF v_name IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='TF_NOT_FOUND'; END IF;
    SELECT v_name AS FileName,v_bytes AS Content;
END$$
DELIMITER ;
