-- Direct procedure definitions; PREPARE/EXECUTE is unsupported by the tenant runner.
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
 JOIN subjects su ON su.subject_id=sid AND su.college_id=sec.college_id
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
END;;
CREATE VIEW cms_tt_lab_subject_candidates AS
SELECT DISTINCT c.classroom_id,c.college_id,c.campus_id,s.section_id,s.section_code,
       u.subject_id,u.subject_code,u.subject_name
FROM cms_tt_lab_sections ls
JOIN classrooms c ON c.classroom_id=ls.classroom_id
JOIN sections s ON s.section_id=ls.section_id AND s.college_id=c.college_id
JOIN subject_semesters m ON m.course_id=s.course_id AND m.branch_id=s.branch_id AND m.semester_id=s.semester_id AND m.status=1
JOIN subjects u ON u.subject_id=m.subject_id AND u.college_id=s.college_id
WHERE c.status=1 AND c.deleted_at IS NULL AND c.availability_status IN ('AVAILABLE','ALLOCATED')
  AND LOWER(COALESCE(c.room_type,'')) REGEXP 'lab|workshop|drawing|seminar[[:space:]]*hall'
  AND s.status=1 AND s.is_archived=0 AND s.deleted_at IS NULL
  AND u.status=1 AND u.deleted_at IS NULL
  AND (LOWER(COALESCE(c.room_type,'')) REGEXP 'seminar[[:space:]]*hall'
       OR LOWER(COALESCE(u.subject_type,'')) REGEXP 'lab|practical')
  AND c.capacity>=GREATEST(COALESCE(s.capacity,0),
      (SELECT COUNT(DISTINCT ss.student_id) FROM student_sections ss WHERE ss.section_id=s.section_id AND ss.academic_year_id=s.academic_year_id AND ss.is_active=1),
      (SELECT COUNT(DISTINCT a.student_id) FROM student_section_assignments a WHERE a.section_id=s.section_id AND a.academic_year_id=s.academic_year_id AND a.status=1 AND a.removed_at IS NULL));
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
