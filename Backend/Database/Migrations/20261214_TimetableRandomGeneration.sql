-- Randomize eligible timetable periods while preserving all existing conflict rules.
-- This migration replaces the tenant sp_tt_generate procedure.
DROP PROCEDURE IF EXISTS sp_tt_generate;
DELIMITER ;;
CREATE PROCEDURE sp_tt_generate(
 IN p_timetable_id BIGINT, IN p_replace_generated TINYINT, IN p_missing_only TINYINT,
 IN p_classroom_ids_json JSON, IN p_actor_id BIGINT, IN p_college_id BIGINT, IN p_is_super_admin TINYINT)
main: BEGIN
 DECLARE done INT DEFAULT 0;
 DECLARE v_subject BIGINT; DECLARE v_periods INT; DECLARE v_block INT; DECLARE v_name VARCHAR(255);
 DECLARE v_existing INT; DECLARE v_target INT; DECLARE v_done INT;
 DECLARE v_day VARCHAR(20); DECLARE v_slot BIGINT; DECLARE v_faculty BIGINT; DECLARE v_room BIGINT;
 DECLARE v_candidate_count INT DEFAULT 0; DECLARE v_lock INT; DECLARE v_group VARCHAR(64);
 DECLARE v_rooms INT DEFAULT 0; DECLARE v_scheduled INT DEFAULT 0; DECLARE v_added INT DEFAULT 0;
 DECLARE cur CURSOR FOR
   SELECT r.subject_id,r.periods_per_week,r.block_size,su.subject_name
   FROM timetable_subject_requirements r JOIN subjects su ON su.subject_id=r.subject_id
   WHERE r.timetable_id=p_timetable_id AND r.status=1
   ORDER BY (LOWER(su.subject_type) REGEXP 'lab|practical') DESC,r.subject_id;
 DECLARE CONTINUE HANDLER FOR NOT FOUND SET done=1;

 IF NOT (IS_USED_LOCK(CONCAT('cms_btech:timetable:',p_timetable_id)) <=> CONNECTION_ID()) THEN
   SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable lock is required.';
 END IF;
 SELECT id INTO v_lock FROM cms_tt_generation_lock WHERE id=1 FOR UPDATE;
 IF v_lock IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable generation lock row is missing.'; END IF;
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
 FROM JSON_TABLE(COALESCE(p_classroom_ids_json,JSON_ARRAY()),'$[*]' COLUMNS(classroom_id BIGINT PATH '$')) j
 JOIN classrooms c ON c.classroom_id=j.classroom_id AND c.status=1 AND c.deleted_at IS NULL
 JOIN sections s ON s.section_id=(SELECT section_id FROM timetables WHERE timetable_id=p_timetable_id)
 WHERE c.college_id=s.college_id;
 SELECT COUNT(*) INTO v_rooms FROM tmp_tt_rooms;
 IF JSON_LENGTH(p_classroom_ids_json)>0 AND v_rooms<>JSON_LENGTH(p_classroom_ids_json)
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Select distinct, active rooms belonging to this college.'; END IF;
 CALL sp_tt_check_context(p_timetable_id);
 IF p_replace_generated=1 AND p_missing_only=0 THEN
   UPDATE timetable_entries SET status=0,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP
   WHERE timetable_id=p_timetable_id AND status=1 AND generated_source='GENERATED';
 END IF;

 CREATE TEMPORARY TABLE IF NOT EXISTS tmp_tt_unscheduled(
   subject_id BIGINT,subject_name VARCHAR(255),reason_code VARCHAR(50),message VARCHAR(500));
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
     JOIN faculty_subject_allocations fsa ON fsa.subject_id=v_subject AND fsa.branch_id=t.branch_id AND fsa.semester_id=t.semester_id
       AND fsa.status=1 AND fsa.deleted_at IS NULL AND (fsa.course_id IS NULL OR fsa.course_id=t.course_id)
       AND (fsa.section_id IS NULL OR fsa.section_id=t.section_id) AND (fsa.academic_year_id IS NULL OR fsa.academic_year_id=t.academic_year_id)
     JOIN faculty f ON f.faculty_id=fsa.faculty_id AND f.status=1 AND f.deleted_at IS NULL AND f.college_id=sec.college_id
     WHERE t.timetable_id=p_timetable_id) THEN
     INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'NO_FACULTY_ALLOCATION','No active faculty allocation matches this timetable.');
     ITERATE req_loop;
   END IF;
   SET v_done=0;
   slot_loop: WHILE v_done<v_target DO
     DROP TEMPORARY TABLE IF EXISTS tmp_tt_candidate;
     CREATE TEMPORARY TABLE tmp_tt_candidate(day_of_week VARCHAR(20),slot_id BIGINT,faculty_id BIGINT,classroom_id BIGINT);
     INSERT INTO tmp_tt_candidate(day_of_week,slot_id,faculty_id,classroom_id)
     SELECT d.dy,ts.timetable_slot_id,fsa.faculty_id,c.classroom_id
     FROM timetables t JOIN sections sec ON sec.section_id=t.section_id
     JOIN subjects su ON su.subject_id=v_subject AND su.status=1 AND su.deleted_at IS NULL AND su.college_id=sec.college_id
     CROSS JOIN JSON_TABLE(JSON_ARRAY('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'),'$[*]' COLUMNS(dy VARCHAR(20) PATH '$')) d
     JOIN timetable_slots ts ON ts.timetable_id=t.timetable_id AND ts.status=1
     JOIN timetable_slots te ON te.timetable_id=t.timetable_id AND te.status=1 AND te.slot_number=ts.slot_number+v_block-1
     JOIN faculty_subject_allocations fsa ON fsa.subject_id=v_subject AND fsa.branch_id=t.branch_id AND fsa.semester_id=t.semester_id
       AND fsa.status=1 AND fsa.deleted_at IS NULL AND (fsa.course_id IS NULL OR fsa.course_id=t.course_id)
       AND (fsa.section_id IS NULL OR fsa.section_id=t.section_id) AND (fsa.academic_year_id IS NULL OR fsa.academic_year_id=t.academic_year_id)
     JOIN faculty f ON f.faculty_id=fsa.faculty_id AND f.status=1 AND f.deleted_at IS NULL AND f.college_id=sec.college_id
     LEFT JOIN tmp_tt_rooms r ON TRUE LEFT JOIN classrooms c ON c.classroom_id=r.classroom_id
     LEFT JOIN cms_tt_rules rules ON rules.college_id=sec.college_id
     WHERE t.timetable_id=p_timetable_id AND cms_tt_working_day(t.timetable_id,d.dy)=1
       AND cms_tt_leave_ok(t.timetable_id,fsa.faculty_id,d.dy)=1
       AND cms_tt_consecutive_ok(t.timetable_id,fsa.faculty_id,d.dy,ts.start_time,te.end_time,v_block,0)=1
       AND (SELECT COUNT(*) FROM timetable_slots x WHERE x.timetable_id=t.timetable_id AND x.status=1 AND x.slot_number BETWEEN ts.slot_number AND te.slot_number)=v_block
       AND ((c.classroom_id IS NOT NULL AND cms_tt_room_ok(t.timetable_id,v_subject,c.classroom_id)=1)
         OR (v_rooms=0 AND COALESCE(rules.require_room,0)=0 AND LOWER(COALESCE(su.subject_type,'')) NOT REGEXP 'lab|practical'))
       AND (LOWER(COALESCE(su.subject_type,'')) REGEXP 'lab|practical' OR v_block+(SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=t.timetable_id AND e.subject_id=v_subject AND e.day_of_week=d.dy AND e.status=1)<=COALESCE(rules.max_theory_daily,2))
       AND v_block+(SELECT COUNT(*) FROM timetable_entries e JOIN timetables ot ON ot.timetable_id=e.timetable_id WHERE e.status=1 AND e.faculty_id=fsa.faculty_id AND e.day_of_week=d.dy)<=COALESCE(rules.max_faculty_daily,5)
       AND NOT EXISTS(SELECT 1 FROM timetable_entries e JOIN timetable_slots x ON x.timetable_slot_id=e.timetable_slot_id JOIN timetables ot ON ot.timetable_id=e.timetable_id
         WHERE e.status=1 AND e.day_of_week=d.dy AND x.start_time<te.end_time AND x.end_time>ts.start_time
         AND (e.faculty_id=fsa.faculty_id OR e.section_id=t.section_id OR e.classroom_id=c.classroom_id))
     ORDER BY
       (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=t.timetable_id AND e.subject_id=v_subject AND e.day_of_week=d.dy AND e.status=1),
       (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=t.timetable_id AND e.day_of_week=d.dy AND e.status=1),
       RAND(), ts.slot_number LIMIT 1;
     SELECT COUNT(*) INTO v_candidate_count FROM tmp_tt_candidate;
     IF v_candidate_count=0 THEN
       INSERT INTO tmp_tt_unscheduled VALUES(v_subject,v_name,'NO_VALID_BLOCK','No eligible period, room or faculty slot was found.');
       LEAVE slot_loop;
     END IF;
     SELECT day_of_week,slot_id,faculty_id,classroom_id INTO v_day,v_slot,v_faculty,v_room FROM tmp_tt_candidate LIMIT 1;
     SET v_group=LEFT(CONCAT('GEN-',UUID()),64);
     INSERT INTO timetable_entries(timetable_id,timetable_slot_id,faculty_id,subject_id,section_id,day_of_week,classroom,classroom_id,entry_type,generated_source,schedule_group_key,status,created_by,updated_by)
     SELECT p_timetable_id,x.timetable_slot_id,v_faculty,v_subject,t.section_id,v_day,c.classroom_name,v_room,
       CASE WHEN LOWER(su.subject_type) REGEXP 'lab|practical' THEN 'LAB' ELSE 'LECTURE' END,'GENERATED',v_group,1,p_actor_id,p_actor_id
     FROM timetables t JOIN subjects su ON su.subject_id=v_subject JOIN timetable_slots first_slot ON first_slot.timetable_slot_id=v_slot
     JOIN timetable_slots x ON x.timetable_id=t.timetable_id AND x.status=1 AND x.slot_number BETWEEN first_slot.slot_number AND first_slot.slot_number+v_block-1
     LEFT JOIN classrooms c ON c.classroom_id=v_room WHERE t.timetable_id=p_timetable_id;
     SET v_done=v_done+v_block; SET v_added=v_added+v_block;
   END WHILE slot_loop;
 END LOOP;
 CLOSE cur;
 SELECT COUNT(*) INTO v_scheduled FROM timetable_entries WHERE timetable_id=p_timetable_id AND status=1;
 UPDATE timetables SET status=IF(v_scheduled>0,'GENERATED','DRAFT'),is_published=0,published_at=NULL,published_by=NULL,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE timetable_id=p_timetable_id;
 SELECT p_timetable_id AS TimetableId,v_scheduled AS ScheduledCount,v_added AS AddedCount;
 SELECT subject_id AS SubjectId,subject_name AS SubjectName,reason_code AS ReasonCode,message AS Message FROM tmp_tt_unscheduled;
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_candidate,tmp_tt_unscheduled,tmp_tt_rooms;
END;;
DELIMITER ;
