-- 20261215_TimetableGenerationCompletion.sql
-- Tenant-only timetable generation correction.
-- Applied by TenantSchemaDeploymentService to each active tenant database.
-- No USE statement is present; the Master DB is used only by the runner for tenant
-- discovery and tenant_schema_history checksums. This file changes tenant schemas only.
-- Requires the existing Phase 5 timetable schema and MySQL 8.0+.
--
-- Preserves the existing API/repository flow:
--   sp_tt_requirements_save -> sp_tt_generate -> validation / batch assert / publish.
-- Existing manual entries are retained; only generated entries are replaced when requested.
--
-- Changes:
--   * Replace the older random generator with the backend's complete generator implementation.
--   * Enforce working days, faculty leave, consecutive-period limits, continuous time blocks,
--     curriculum mapping, room/campus/capacity/lab mappings, daily and weekly faculty limits,
--     and effective-date-aware cross-timetable conflict checks.
--   * Return the three result sets expected by TimetableRepository:
--     summary, unscheduled subjects, generation warnings/conflicts.
--   * Support shared subjects (subjects.college_id IS NULL), consistent with tenant 133.
--   * Apply the existing Seminar Hall Allocation routine updates in the same tenant migration.
--
-- IMPORTANT: cms_btech:timetable:<id> is a MySQL named-lock label used by the existing
-- repository, NOT a database name or a USE/connection to cms_btech.
CREATE TABLE IF NOT EXISTS cms_tt_generation_lock (
    id INT NOT NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
INSERT IGNORE INTO cms_tt_generation_lock (id) VALUES (1);

DROP PROCEDURE IF EXISTS sp_tt_lab_sections_save;
DROP PROCEDURE IF EXISTS sp_tt_room_lab_subject_save;
DROP PROCEDURE IF EXISTS sp_tt_lab_sections_list;
DROP VIEW IF EXISTS cms_tt_lab_subject_candidates;
DROP FUNCTION IF EXISTS cms_tt_section_room_ok;
DELIMITER ;;
CREATE FUNCTION cms_tt_section_room_ok(p_section BIGINT,sid BIGINT,rid BIGINT) RETURNS tinyint
    READS SQL DATA
BEGIN
 RETURN EXISTS(SELECT 1 FROM sections sec
 JOIN subjects su ON su.subject_id=sid AND (su.college_id=sec.college_id OR su.college_id IS NULL)
 JOIN classrooms c ON c.classroom_id=rid AND c.college_id=sec.college_id
 WHERE sec.section_id=p_section AND sec.status=1 AND sec.is_archived=0 AND sec.deleted_at IS NULL
 AND su.status=1 AND su.deleted_at IS NULL AND c.status=1 AND c.deleted_at IS NULL
 AND c.availability_status IN ('AVAILABLE','ALLOCATED') AND (c.campus_id <=> sec.campus_id)
 AND c.capacity>=GREATEST(COALESCE(sec.capacity,0),
  (SELECT COUNT(DISTINCT ss.student_id) FROM student_sections ss WHERE ss.section_id=sec.section_id AND ss.academic_year_id=sec.academic_year_id AND ss.is_active=1),
  (SELECT COUNT(DISTINCT a.student_id) FROM student_section_assignments a WHERE a.section_id=sec.section_id AND a.academic_year_id=sec.academic_year_id AND a.status=1 AND a.removed_at IS NULL))
 AND (CASE WHEN LOWER(COALESCE(su.subject_type,'')) REGEXP 'lab|practical' THEN
   LOWER(COALESCE(c.room_type,'')) REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall'
   AND (NOT EXISTS(SELECT 1 FROM cms_tt_lab_section_config cfg WHERE cfg.classroom_id=rid)
        OR EXISTS(SELECT 1 FROM cms_tt_lab_sections ls WHERE ls.classroom_id=rid AND ls.section_id=sec.section_id))
   AND EXISTS(SELECT 1 FROM subject_semesters m WHERE m.subject_id=sid AND m.course_id=sec.course_id AND m.branch_id=sec.branch_id AND m.semester_id=sec.semester_id AND m.status=1)
   AND (EXISTS(SELECT 1 FROM cms_tt_section_lab_rooms m WHERE m.section_id=sec.section_id AND m.subject_id=sid AND m.classroom_id=rid)
        OR (NOT EXISTS(SELECT 1 FROM cms_tt_lab_section_config cfg WHERE cfg.classroom_id=rid)
            AND NOT EXISTS(SELECT 1 FROM cms_tt_section_lab_rooms m WHERE m.section_id=sec.section_id AND m.subject_id=sid)
            AND EXISTS(SELECT 1 FROM cms_tt_lab_subject_rooms m WHERE m.subject_id=sid AND m.classroom_id=rid)))
 ELSE LOWER(COALESCE(c.room_type,'')) NOT REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall' AND (c.allocated_section_id IS NULL OR c.allocated_section_id=sec.section_id) END));
END;;;;
DELIMITER ;
CREATE VIEW cms_tt_lab_subject_candidates AS
SELECT DISTINCT c.classroom_id,c.college_id,c.campus_id,s.section_id,s.section_code,
       u.subject_id,u.subject_code,u.subject_name
FROM cms_tt_lab_sections ls
JOIN classrooms c ON c.classroom_id=ls.classroom_id
JOIN sections s ON s.section_id=ls.section_id AND s.college_id=c.college_id
JOIN subject_semesters m ON m.course_id=s.course_id AND m.branch_id=s.branch_id AND m.semester_id=s.semester_id AND m.status=1
JOIN subjects u ON u.subject_id=m.subject_id AND (u.college_id=s.college_id OR u.college_id IS NULL)
WHERE c.status=1 AND c.deleted_at IS NULL AND c.availability_status IN ('AVAILABLE','ALLOCATED')
  AND LOWER(COALESCE(c.room_type,'')) REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall'
  AND s.status=1 AND s.is_archived=0 AND s.deleted_at IS NULL
  AND u.status=1 AND u.deleted_at IS NULL
  AND (LOWER(COALESCE(c.room_type,'')) REGEXP 'seminar[[:space:]]*hall'
       OR LOWER(COALESCE(u.subject_type,'')) REGEXP 'lab|practical')
  AND c.capacity>=GREATEST(COALESCE(s.capacity,0),
      (SELECT COUNT(DISTINCT ss.student_id) FROM student_sections ss WHERE ss.section_id=s.section_id AND ss.academic_year_id=s.academic_year_id AND ss.is_active=1),
      (SELECT COUNT(DISTINCT a.student_id) FROM student_section_assignments a WHERE a.section_id=s.section_id AND a.academic_year_id=s.academic_year_id AND a.status=1 AND a.removed_at IS NULL));
DELIMITER ;;
CREATE PROCEDURE sp_tt_lab_sections_list(IN p_college BIGINT, IN p_campus BIGINT, IN p_room BIGINT)
    READS SQL DATA
BEGIN
 SELECT c.classroom_id AS ClassroomId,s.section_id AS SectionId,s.section_name AS SectionName,s.section_code AS SectionCode
 FROM cms_tt_lab_sections m
 JOIN classrooms c ON c.classroom_id=m.classroom_id AND c.college_id=p_college AND c.deleted_at IS NULL
 JOIN sections s ON s.section_id=m.section_id AND s.college_id=c.college_id AND (c.campus_id IS NULL OR s.campus_id=c.campus_id)
 WHERE (p_campus IS NULL OR c.campus_id=p_campus) AND (p_room IS NULL OR c.classroom_id=p_room)
 AND LOWER(COALESCE(c.room_type,'')) REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall'
 ORDER BY c.classroom_id,s.section_code,s.section_id;
END;;
CREATE PROCEDURE sp_tt_lab_sections_save(IN p_college BIGINT, IN p_campus BIGINT, IN p_room BIGINT, IN p_sections JSON, IN p_actor BIGINT)
BEGIN
 DECLARE v_lock INT DEFAULT NULL; DECLARE v_room BIGINT DEFAULT NULL; DECLARE v_campus BIGINT DEFAULT NULL;
 DECLARE v_capacity INT DEFAULT 0; DECLARE v_code VARCHAR(50); DECLARE v_type VARCHAR(30);
 DECLARE v_old BIGINT DEFAULT NULL; DECLARE v_status VARCHAR(20); DECLARE v_active INT; DECLARE v_count INT DEFAULT 0;
 DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
 IF p_sections IS NULL OR JSON_TYPE(p_sections)<>'ARRAY' OR JSON_LENGTH(p_sections)>500 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Provide an array of up to 500 section IDs.'; END IF;
 START TRANSACTION;
 SELECT id INTO v_lock FROM cms_tt_generation_lock WHERE id=1 FOR UPDATE;
 IF v_lock IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable generation lock row is missing.'; END IF;
 SELECT classroom_id,campus_id,COALESCE(capacity,0),classroom_code,room_type,allocated_section_id,availability_status,status INTO v_room,v_campus,v_capacity,v_code,v_type,v_old,v_status,v_active FROM classrooms WHERE classroom_id=p_room AND college_id=p_college AND deleted_at IS NULL AND (p_campus IS NULL OR campus_id=p_campus) FOR UPDATE;
 IF v_room IS NULL OR NOT (LOWER(COALESCE(v_type,'')) REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Laboratory or seminar hall not found in the selected college or campus.'; END IF;
 IF JSON_LENGTH(p_sections)>0 AND (v_active<>1 OR v_status NOT IN ('AVAILABLE','ALLOCATED')) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Only available facilities can receive section allocations.'; END IF;
 SELECT COUNT(DISTINCT j.section_id) INTO v_count FROM JSON_TABLE(p_sections,'$[*]' COLUMNS(section_id BIGINT PATH '$' ERROR ON EMPTY ERROR ON ERROR)) j JOIN sections s ON s.section_id=j.section_id AND s.college_id=p_college AND (v_campus IS NULL OR s.campus_id=v_campus) WHERE j.section_id>0 AND s.status=1 AND s.is_archived=0 AND s.deleted_at IS NULL AND v_capacity>=GREATEST(COALESCE(s.capacity,0),(SELECT COUNT(DISTINCT ss.student_id) FROM student_sections ss WHERE ss.section_id=s.section_id AND ss.academic_year_id=s.academic_year_id AND ss.is_active=1),(SELECT COUNT(DISTINCT a.student_id) FROM student_section_assignments a WHERE a.section_id=s.section_id AND a.academic_year_id=s.academic_year_id AND a.status=1 AND a.removed_at IS NULL));
 IF v_count<>JSON_LENGTH(p_sections) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='A selected section is duplicate, inactive, outside the selected college or campus or exceeds the facility capacity.'; END IF;
 INSERT INTO cms_tt_lab_section_config(classroom_id,updated_by) VALUES(p_room,p_actor) ON DUPLICATE KEY UPDATE updated_by=p_actor,updated_at=CURRENT_TIMESTAMP;
 IF EXISTS(SELECT 1 FROM timetable_entries e JOIN timetables t ON t.timetable_id=e.timetable_id WHERE e.classroom_id=p_room AND e.status=1 AND t.status IN ('DRAFT','GENERATED','PUBLISHED') AND (t.effective_to IS NULL OR t.effective_to>=CURRENT_DATE) AND NOT EXISTS(SELECT 1 FROM JSON_TABLE(p_sections,'$[*]' COLUMNS(sec BIGINT PATH '$')) j WHERE j.sec=e.section_id)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Section removal would invalidate a current timetable booking. Revise the timetable first.'; END IF;
 DELETE m FROM cms_tt_section_lab_rooms m WHERE m.classroom_id=p_room AND NOT EXISTS(SELECT 1 FROM JSON_TABLE(p_sections,'$[*]' COLUMNS(sec BIGINT PATH '$')) j WHERE j.sec=m.section_id);
 DELETE FROM cms_tt_lab_sections WHERE classroom_id=p_room;
 INSERT INTO cms_tt_lab_sections(classroom_id,section_id) SELECT p_room,j.section_id FROM JSON_TABLE(p_sections,'$[*]' COLUMNS(section_id BIGINT PATH '$')) j;
 IF v_old IS NOT NULL THEN UPDATE sections SET room=NULL,updated_at=CURRENT_TIMESTAMP,updated_by=p_actor WHERE section_id=v_old AND college_id=p_college AND (campus_id <=> v_campus) AND room=v_code; END IF;
 UPDATE classrooms SET allocated_section_id=NULL,availability_status=CASE WHEN availability_status='ALLOCATED' THEN 'AVAILABLE' ELSE availability_status END,updated_by=p_actor,updated_at=CURRENT_TIMESTAMP WHERE classroom_id=p_room;
 COMMIT;
END;;
CREATE PROCEDURE sp_tt_room_lab_subject_save(IN p_college BIGINT, IN p_campus BIGINT, IN p_room BIGINT, IN p_mappings JSON, IN p_actor BIGINT)
BEGIN
 DECLARE v_lock INT DEFAULT NULL; DECLARE v_room BIGINT DEFAULT NULL; DECLARE v_count INT DEFAULT 0;
 DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
 IF p_mappings IS NULL OR JSON_TYPE(p_mappings)<>'ARRAY' OR JSON_LENGTH(p_mappings)>2000 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Provide up to 2000 section/subject mappings.'; END IF;
 START TRANSACTION;
 SELECT id INTO v_lock FROM cms_tt_generation_lock WHERE id=1 FOR UPDATE;
 IF v_lock IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable generation lock row is missing.'; END IF;
 SELECT classroom_id INTO v_room FROM classrooms WHERE classroom_id=p_room AND college_id=p_college AND (p_campus IS NULL OR campus_id=p_campus) AND deleted_at IS NULL AND LOWER(COALESCE(room_type,'')) REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall' FOR UPDATE;
 IF v_room IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Laboratory or seminar hall not found in selected college or campus.'; END IF;
 SELECT COUNT(DISTINCT j.sec,j.sub) INTO v_count FROM JSON_TABLE(p_mappings,'$[*]' COLUMNS(sec BIGINT PATH '$.sectionId' ERROR ON EMPTY ERROR ON ERROR,sub BIGINT PATH '$.subjectId' ERROR ON EMPTY ERROR ON ERROR)) j JOIN cms_tt_lab_subject_candidates v ON v.classroom_id=p_room AND v.section_id=j.sec AND v.subject_id=j.sub AND v.college_id=p_college;
 IF v_count<>JSON_LENGTH(p_mappings) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Duplicate or invalid section/subject mapping. Check allocations, curriculum, capacity and campus.'; END IF;
 IF EXISTS(SELECT 1 FROM timetable_entries e JOIN timetables t ON t.timetable_id=e.timetable_id JOIN subjects u ON u.subject_id=e.subject_id WHERE e.classroom_id=p_room AND e.status=1 AND t.status IN ('DRAFT','GENERATED','PUBLISHED') AND (t.effective_to IS NULL OR t.effective_to>=CURRENT_DATE) AND LOWER(COALESCE(u.subject_type,'')) REGEXP 'lab|practical' AND NOT EXISTS(SELECT 1 FROM JSON_TABLE(p_mappings,'$[*]' COLUMNS(sec BIGINT PATH '$.sectionId',sub BIGINT PATH '$.subjectId')) j WHERE j.sec=e.section_id AND j.sub=e.subject_id)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Mapping removal would invalidate a current timetable booking. Revise the timetable first.'; END IF;
 DELETE FROM cms_tt_section_lab_rooms WHERE classroom_id=p_room;
 INSERT INTO cms_tt_section_lab_rooms(section_id,subject_id,classroom_id) SELECT j.sec,j.sub,p_room FROM JSON_TABLE(p_mappings,'$[*]' COLUMNS(sec BIGINT PATH '$.sectionId',sub BIGINT PATH '$.subjectId')) j;
 UPDATE cms_tt_lab_section_config SET updated_by=p_actor,updated_at=CURRENT_TIMESTAMP WHERE classroom_id=p_room;
 COMMIT;
END;;
DELIMITER ;
DROP PROCEDURE IF EXISTS sp_tt_requirements_save;
DELIMITER ;;
CREATE PROCEDURE `sp_tt_requirements_save`(
 IN p_timetable_id BIGINT, IN p_requirements_json JSON, IN p_actor_id BIGINT,
 IN p_college_id BIGINT, IN p_is_super_admin TINYINT)
main: BEGIN
 IF NOT EXISTS (SELECT 1 FROM timetables t JOIN sections s ON s.section_id=t.section_id
                WHERE t.timetable_id=p_timetable_id AND (p_is_super_admin=1 OR s.college_id=p_college_id))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable not found.'; END IF;
 IF EXISTS (SELECT 1 FROM timetables WHERE timetable_id=p_timetable_id
           AND (is_published<>0 OR status NOT IN ('DRAFT','GENERATED')))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Only unpublished timetables can change requirements.'; END IF;
 CALL sp_tt_check_context(p_timetable_id);
 IF EXISTS (
   SELECT 1
   FROM JSON_TABLE(p_requirements_json,'$[*]' COLUMNS(
     sid BIGINT PATH '$.SubjectId', qty INT PATH '$.PeriodsPerWeek', bs INT PATH '$.BlockSize')) j
   JOIN timetables t ON t.timetable_id=p_timetable_id
   JOIN sections sec ON sec.section_id=t.section_id
   WHERE j.qty IS NULL OR j.bs IS NULL OR j.qty<1 OR j.bs<1 OR MOD(j.qty,j.bs)<>0
      OR NOT EXISTS (
        SELECT 1
        FROM subjects s
        JOIN subject_semesters m ON m.subject_id=s.subject_id
          AND m.semester_id=t.semester_id AND m.course_id=t.course_id
          AND m.branch_id=t.branch_id AND m.status=1
        WHERE s.subject_id=j.sid AND s.status=1 AND s.deleted_at IS NULL
          AND (s.college_id=sec.college_id OR s.college_id IS NULL)))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid subject requirement or curriculum mapping.'; END IF;
 IF EXISTS (
   SELECT 1 FROM timetable_entries e
   WHERE e.timetable_id=p_timetable_id AND e.status=1 AND e.generated_source<>'GENERATED'
     AND NOT EXISTS (SELECT 1 FROM JSON_TABLE(p_requirements_json,'$[*]' COLUMNS(sid BIGINT PATH '$.SubjectId')) j WHERE j.sid=e.subject_id))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Remove manual entries for excluded subjects first.'; END IF;
 IF (SELECT COUNT(*) FROM timetable_subject_requirements WHERE timetable_id=p_timetable_id AND status=1)=JSON_LENGTH(COALESCE(p_requirements_json,JSON_ARRAY()))
    AND NOT EXISTS (SELECT 1 FROM timetable_subject_requirements old
      WHERE old.timetable_id=p_timetable_id AND old.status=1 AND NOT EXISTS (
        SELECT 1 FROM JSON_TABLE(COALESCE(p_requirements_json,JSON_ARRAY()),'$[*]' COLUMNS(
          sid BIGINT PATH '$.SubjectId',qty INT PATH '$.PeriodsPerWeek',bs INT PATH '$.BlockSize')) j
        WHERE j.sid=old.subject_id AND j.qty=old.periods_per_week AND j.bs=old.block_size))
 THEN CALL sp_tt_requirements_get(p_timetable_id,p_college_id,p_is_super_admin); LEAVE main; END IF;
 UPDATE timetable_entries SET status=0,updated_by=p_actor_id WHERE timetable_id=p_timetable_id AND status=1 AND generated_source='GENERATED';
 UPDATE timetables SET status='DRAFT',revision=revision+1,updated_by=p_actor_id WHERE timetable_id=p_timetable_id;
 UPDATE timetable_subject_requirements SET status=0,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP
 WHERE timetable_id=p_timetable_id AND status<>0;
 INSERT INTO timetable_subject_requirements(timetable_id,subject_id,periods_per_week,block_size,status,created_by,updated_by)
 SELECT p_timetable_id,x.subject_id,x.periods_per_week,x.block_size,1,p_actor_id,p_actor_id
 FROM JSON_TABLE(COALESCE(p_requirements_json,JSON_ARRAY()),'$[*]' COLUMNS(
   subject_id BIGINT PATH '$.SubjectId', periods_per_week INT PATH '$.PeriodsPerWeek', block_size INT PATH '$.BlockSize')) x
 ON DUPLICATE KEY UPDATE periods_per_week=VALUES(periods_per_week),block_size=VALUES(block_size),
   status=1,updated_by=VALUES(updated_by),updated_at=CURRENT_TIMESTAMP;
 CALL sp_tt_requirements_get(p_timetable_id,p_college_id,p_is_super_admin);
END ;;
DELIMITER ;
DELIMITER ;
DROP PROCEDURE IF EXISTS sp_tt_generate;
DELIMITER ;;
CREATE PROCEDURE `sp_tt_generate`(
 IN p_timetable_id BIGINT,IN p_replace_generated TINYINT,IN p_missing_only TINYINT,
 IN p_classroom_ids_json JSON,IN p_actor_id BIGINT,IN p_college_id BIGINT,IN p_is_super_admin TINYINT)
main: BEGIN
 DECLARE done INT DEFAULT 0;
 DECLARE v_subject BIGINT; DECLARE v_periods INT; DECLARE v_block INT; DECLARE v_name VARCHAR(255);
 DECLARE v_existing INT; DECLARE v_target INT; DECLARE v_done INT;
 DECLARE v_day VARCHAR(20); DECLARE v_slot BIGINT; DECLARE v_faculty BIGINT; DECLARE v_room BIGINT; DECLARE v_candidate_count INT DEFAULT 0;
 DECLARE v_lock INT; DECLARE v_end TIME; DECLARE v_start TIME; DECLARE v_group VARCHAR(64); DECLARE v_rooms INT; DECLARE v_scheduled INT DEFAULT 0; DECLARE v_added INT DEFAULT 0;
 DECLARE cur CURSOR FOR
   SELECT r.subject_id,r.periods_per_week,r.block_size,su.subject_name
   FROM timetable_subject_requirements r JOIN subjects su ON su.subject_id=r.subject_id
   WHERE r.timetable_id=p_timetable_id AND r.status=1 ORDER BY (LOWER(su.subject_type) REGEXP 'lab|practical') DESC,r.subject_id;
 DECLARE CONTINUE HANDLER FOR NOT FOUND SET done=1;

 IF NOT (IS_USED_LOCK(CONCAT('cms_btech:timetable:',p_timetable_id)) <=> CONNECTION_ID()) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable lock is required.'; END IF;
 SELECT id INTO v_candidate_count FROM cms_tt_generation_lock WHERE id=1 FOR UPDATE;
 IF done=1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable generation lock row is missing.'; END IF;

 IF NOT EXISTS (SELECT 1 FROM timetables t JOIN sections s ON s.section_id=t.section_id
                WHERE t.timetable_id=p_timetable_id AND (p_is_super_admin=1 OR s.college_id=p_college_id))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable not found.'; END IF;

 IF EXISTS (SELECT 1 FROM timetables WHERE timetable_id=p_timetable_id AND (status NOT IN ('DRAFT','GENERATED') OR is_published<>0))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Only draft timetables can be generated.'; END IF;

 IF NOT EXISTS (SELECT 1 FROM timetable_slots WHERE timetable_id=p_timetable_id AND status=1)
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synchronize timetable slots before generation.'; END IF;

 IF NOT EXISTS (SELECT 1 FROM timetable_subject_requirements WHERE timetable_id=p_timetable_id AND status=1)
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Configure active weekly subject requirements before generation.'; END IF;

 CREATE TEMPORARY TABLE IF NOT EXISTS tmp_tt_rooms(classroom_id BIGINT PRIMARY KEY);
 DELETE FROM tmp_tt_rooms;
 INSERT IGNORE INTO tmp_tt_rooms(classroom_id)
 SELECT CAST(j.classroom_id AS UNSIGNED)
 FROM JSON_TABLE(COALESCE(p_classroom_ids_json,JSON_ARRAY()),'$[*]'
      COLUMNS(classroom_id BIGINT PATH '$')) j
 JOIN classrooms c ON c.classroom_id=j.classroom_id AND c.status=1 AND c.deleted_at IS NULL
 JOIN sections s ON s.section_id=(SELECT section_id FROM timetables WHERE timetable_id=p_timetable_id)
 WHERE c.college_id=s.college_id;
 SELECT COUNT(*) INTO v_rooms FROM tmp_tt_rooms;

 IF JSON_LENGTH(p_classroom_ids_json)>0 AND v_rooms<>JSON_LENGTH(p_classroom_ids_json)
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Select distinct, active rooms belonging to this college.'; END IF;

 CALL sp_tt_check_context(p_timetable_id);
 IF EXISTS(SELECT 1 FROM timetable_subject_requirements r JOIN timetables t ON t.timetable_id=r.timetable_id JOIN sections sec ON sec.section_id=t.section_id WHERE r.timetable_id=p_timetable_id AND r.status=1 AND NOT EXISTS(SELECT 1 FROM subjects su JOIN subject_semesters m ON m.subject_id=su.subject_id AND m.semester_id=t.semester_id AND m.course_id=t.course_id AND m.branch_id=t.branch_id AND m.status=1 WHERE su.subject_id=r.subject_id AND su.status=1 AND su.deleted_at IS NULL AND (su.college_id=sec.college_id OR su.college_id IS NULL))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid curriculum mapping for timetable requirements.'; END IF;
 IF v_rooms=0 AND COALESCE((SELECT r.require_room FROM cms_tt_rules r JOIN sections z ON z.college_id=r.college_id JOIN timetables tt ON tt.section_id=z.section_id WHERE tt.timetable_id=p_timetable_id),0)=1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Classroom selection required.'; END IF;
 IF p_replace_generated=1 AND p_missing_only=0 THEN
   UPDATE timetable_entries SET status=0,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP
   WHERE timetable_id=p_timetable_id AND status=1 AND generated_source='GENERATED';
 END IF;

 CREATE TEMPORARY TABLE IF NOT EXISTS tmp_tt_unscheduled(
   subject_id BIGINT,subject_name VARCHAR(255),reason_code VARCHAR(50),message VARCHAR(500)
 );
 DELETE FROM tmp_tt_unscheduled;

 OPEN cur;
 req_loop: LOOP
   FETCH cur INTO v_subject,v_periods,v_block,v_name;
   IF done=1 THEN LEAVE req_loop; END IF;

   SELECT COUNT(*) INTO v_existing FROM timetable_entries
   WHERE timetable_id=p_timetable_id AND subject_id=v_subject AND status=1;
   SET v_target=GREATEST(v_periods-v_existing,0);
   IF v_block<1 OR MOD(v_target,v_block)<>0 THEN
     INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'INVALID_BLOCK_REQUIREMENT','Remaining periods must be divisible by the configured block size.');
     ITERATE req_loop;
   END IF;
   IF v_target>0 AND NOT EXISTS(SELECT 1 FROM timetables t JOIN sections sec ON sec.section_id=t.section_id
     JOIN faculty_subject_allocations fsa ON fsa.subject_id=v_subject AND fsa.branch_id=t.branch_id AND fsa.semester_id=t.semester_id AND fsa.status=1 AND fsa.deleted_at IS NULL AND (fsa.course_id IS NULL OR fsa.course_id=t.course_id) AND (fsa.section_id IS NULL OR fsa.section_id=t.section_id) AND (fsa.academic_year_id IS NULL OR fsa.academic_year_id=t.academic_year_id)
     JOIN faculty f ON f.faculty_id=fsa.faculty_id AND f.status=1 AND f.deleted_at IS NULL AND f.college_id=sec.college_id
      WHERE t.timetable_id=p_timetable_id) THEN
     INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'NO_FACULTY_ALLOCATION','No active faculty allocation matches this college, course, branch, semester, section and academic year.');
     ITERATE req_loop;
   END IF;
   IF v_target>0 AND EXISTS(SELECT 1 FROM subjects WHERE subject_id=v_subject AND LOWER(COALESCE(subject_type,'')) REGEXP 'lab|practical')
      AND NOT EXISTS(SELECT 1 FROM tmp_tt_rooms rr WHERE cms_tt_room_ok(p_timetable_id,v_subject,rr.classroom_id)=1) THEN
     INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'NO_ELIGIBLE_LAB','Select a mapped laboratory in the section campus with sufficient capacity and available status.');
     ITERATE req_loop;
   END IF;
   IF v_target>0 AND v_rooms>0 AND NOT EXISTS(SELECT 1 FROM tmp_tt_rooms rr WHERE cms_tt_room_ok(p_timetable_id,v_subject,rr.classroom_id)=1) THEN
     INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'NO_ELIGIBLE_ROOM','No selected room meets the campus, capacity, availability and section allocation rules.');
     ITERATE req_loop;
   END IF;
   SET v_done=0;

   slot_loop: WHILE v_done<v_target DO
     DROP TEMPORARY TABLE IF EXISTS tmp_tt_candidate;
     CREATE TEMPORARY TABLE tmp_tt_candidate(
       day_of_week VARCHAR(20),slot_id BIGINT,faculty_id BIGINT,classroom_id BIGINT
     );

     INSERT INTO tmp_tt_candidate(day_of_week,slot_id,faculty_id,classroom_id)
     SELECT d.dy,ts.timetable_slot_id,fsa.faculty_id,c.classroom_id
     FROM timetables t JOIN sections sec ON sec.section_id=t.section_id
     JOIN subjects su ON su.subject_id=v_subject AND su.status=1 AND su.deleted_at IS NULL AND (su.college_id=sec.college_id OR su.college_id IS NULL)
     CROSS JOIN JSON_TABLE(JSON_ARRAY('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'),'$[*]' COLUMNS(dy VARCHAR(20) PATH '$')) d
     JOIN timetable_slots ts ON ts.timetable_id=t.timetable_id AND ts.status=1
     JOIN timetable_slots te ON te.timetable_id=t.timetable_id AND te.status=1 AND te.slot_number=ts.slot_number+v_block-1
     JOIN faculty_subject_allocations fsa ON fsa.subject_id=v_subject AND fsa.branch_id=t.branch_id AND fsa.semester_id=t.semester_id AND fsa.status=1 AND fsa.deleted_at IS NULL AND (fsa.course_id IS NULL OR fsa.course_id=t.course_id) AND (fsa.section_id IS NULL OR fsa.section_id=t.section_id) AND (fsa.academic_year_id IS NULL OR fsa.academic_year_id=t.academic_year_id)
     JOIN faculty f ON f.faculty_id=fsa.faculty_id AND f.status=1 AND f.deleted_at IS NULL AND f.college_id=sec.college_id
     LEFT JOIN tmp_tt_rooms r ON TRUE LEFT JOIN classrooms c ON c.classroom_id=r.classroom_id
     LEFT JOIN cms_tt_rules rules ON rules.college_id=sec.college_id
     WHERE t.timetable_id=p_timetable_id AND cms_tt_working_day(t.timetable_id,d.dy)=1
     AND cms_tt_leave_ok(t.timetable_id,fsa.faculty_id,d.dy)=1
     AND cms_tt_consecutive_ok(t.timetable_id,fsa.faculty_id,d.dy,ts.start_time,te.end_time,v_block,0)=1
     AND (SELECT COUNT(*) FROM timetable_slots x WHERE x.timetable_id=t.timetable_id AND x.status=1 AND x.slot_number BETWEEN ts.slot_number AND te.slot_number)=v_block
     AND NOT EXISTS(SELECT 1 FROM timetable_slots x JOIN timetable_slots y ON y.timetable_id=x.timetable_id AND y.slot_number=x.slot_number+1 AND y.status=1 WHERE x.timetable_id=t.timetable_id AND x.status=1 AND x.slot_number>=ts.slot_number AND x.slot_number<te.slot_number AND x.end_time<>y.start_time)
     AND ((c.classroom_id IS NOT NULL AND cms_tt_room_ok(t.timetable_id,v_subject,c.classroom_id)=1) OR (v_rooms=0 AND COALESCE(rules.require_room,0)=0 AND LOWER(COALESCE(su.subject_type,'')) NOT REGEXP 'lab|practical'))
     AND (LOWER(COALESCE(su.subject_type,'')) REGEXP 'lab|practical' OR v_block+(SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=t.timetable_id AND e.subject_id=v_subject AND e.day_of_week=d.dy AND e.status=1)<=COALESCE(rules.max_theory_daily,2))
     AND v_block+(SELECT COUNT(*) FROM timetable_entries e JOIN timetables ot ON ot.timetable_id=e.timetable_id WHERE e.status=1 AND e.faculty_id=fsa.faculty_id AND e.day_of_week=d.dy AND COALESCE(ot.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31') AND COALESCE(ot.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01'))<=COALESCE(rules.max_faculty_daily,5)
     AND v_block+(SELECT COUNT(*) FROM timetable_entries e JOIN timetables ot ON ot.timetable_id=e.timetable_id WHERE e.status=1 AND e.faculty_id=fsa.faculty_id AND COALESCE(ot.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31') AND COALESCE(ot.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01'))<=COALESCE(rules.max_faculty_weekly,20)
     AND NOT EXISTS(SELECT 1 FROM timetable_entries e JOIN timetable_slots x ON x.timetable_slot_id=e.timetable_slot_id JOIN timetables ot ON ot.timetable_id=e.timetable_id WHERE e.status=1 AND e.day_of_week=d.dy AND x.start_time<te.end_time AND x.end_time>ts.start_time AND (e.faculty_id=fsa.faculty_id OR e.section_id=t.section_id OR e.classroom_id=c.classroom_id) AND COALESCE(ot.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31') AND COALESCE(ot.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01'))
     ORDER BY (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=t.timetable_id AND e.subject_id=v_subject AND e.day_of_week=d.dy AND e.status=1), (SELECT COUNT(*) FROM timetable_entries e JOIN timetables ot ON ot.timetable_id=e.timetable_id WHERE e.faculty_id=fsa.faculty_id AND e.status=1 AND COALESCE(ot.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31') AND COALESCE(ot.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01')), (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=t.timetable_id AND e.day_of_week=d.dy AND e.status=1),RAND(),ts.slot_number,fsa.faculty_id,c.classroom_id LIMIT 1;

     SELECT COUNT(*) INTO v_candidate_count FROM tmp_tt_candidate;
     IF v_candidate_count=0 THEN
       INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'NO_VALID_BLOCK','No eligible consecutive block, room mapping, available faculty or workload capacity was found.');
       LEAVE slot_loop;
     END IF;
     SELECT day_of_week,slot_id,faculty_id,classroom_id INTO v_day,v_slot,v_faculty,v_room
     FROM tmp_tt_candidate LIMIT 1;

     SET v_group=LEFT(CONCAT('GEN-',UUID()),64);
     INSERT INTO timetable_entries
     (timetable_id,timetable_slot_id,faculty_id,subject_id,section_id,day_of_week,classroom,classroom_id,
      entry_type,generated_source,schedule_group_key,status,created_by,updated_by)
     SELECT p_timetable_id,x.timetable_slot_id,v_faculty,v_subject,t.section_id,v_day,
            c.classroom_name,v_room,CASE WHEN EXISTS(SELECT 1 FROM subjects q WHERE q.subject_id=v_subject AND LOWER(q.subject_type) REGEXP 'lab|practical') THEN 'LAB' ELSE 'LECTURE' END,'GENERATED',
            v_group,1,p_actor_id,p_actor_id
     FROM timetables t JOIN timetable_slots first_slot ON first_slot.timetable_slot_id=v_slot JOIN timetable_slots x ON x.timetable_id=t.timetable_id AND x.status=1 AND x.slot_number BETWEEN first_slot.slot_number AND first_slot.slot_number+v_block-1 LEFT JOIN classrooms c ON c.classroom_id=v_room
     WHERE t.timetable_id=p_timetable_id;

     SET v_done=v_done+v_block; SET v_scheduled=v_scheduled+v_block; SET v_added=v_added+v_block;
   END WHILE slot_loop;
 END LOOP;
 CLOSE cur;

 
 
 
 SELECT COUNT(*) INTO v_scheduled FROM timetable_entries WHERE timetable_id=p_timetable_id AND status=1;
 UPDATE timetables
 SET status=IF(v_scheduled>0,'GENERATED','DRAFT'),
     is_published=0, published_at=NULL, published_by=NULL,
     updated_by=p_actor_id, updated_at=CURRENT_TIMESTAMP, revision=revision+1
 WHERE timetable_id=p_timetable_id
   AND (v_added>0 OR (p_replace_generated=1 AND p_missing_only=0)
        OR status<>IF(v_scheduled>0,'GENERATED','DRAFT'));


 SELECT p_timetable_id AS TimetableId,v_scheduled AS ScheduledCount,v_added AS AddedCount;
 SELECT subject_id AS SubjectId,subject_name AS SubjectName,reason_code AS ReasonCode,message AS Message
 FROM tmp_tt_unscheduled;
 SELECT 'GENERATION' AS Type,NULL AS FacultyId,NULL AS ClassroomId,NULL AS SectionId,NULL AS ConflictingEntryId,
        'Generation completed; see unscheduled rows for subjects that could not be placed.' AS Message
 WHERE EXISTS(SELECT 1 FROM tmp_tt_unscheduled);

 DROP TEMPORARY TABLE IF EXISTS tmp_tt_candidate;
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_unscheduled;
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_rooms;
END ;;
DELIMITER ;
