-- CMS_Btech timetable generator: single canonical procedure.
-- Back up each tenant database before running a schema synchronization.
-- Intended for MySQL 8.0+; test on a disposable tenant first.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tt_generate$$
CREATE PROCEDURE sp_tt_generate(
 IN p_timetable_id BIGINT, IN p_replace_generated TINYINT,
 IN p_missing_only TINYINT, IN p_classroom_ids_json JSON,
 IN p_actor_id BIGINT, IN p_college_id BIGINT, IN p_is_super_admin TINYINT)
main: BEGIN
 DECLARE v_finished INT DEFAULT 0;
 DECLARE v_subject BIGINT;
 DECLARE v_subject_name VARCHAR(255);
 DECLARE v_needed INT;
 DECLARE v_block INT;
 DECLARE v_existing INT;
 DECLARE v_remaining INT;
 DECLARE v_is_lab INT;
 DECLARE v_section BIGINT;
 DECLARE v_college BIGINT;
 DECLARE v_campus BIGINT;
 DECLARE v_year BIGINT;
 DECLARE v_course BIGINT;
 DECLARE v_branch BIGINT;
 DECLARE v_sem BIGINT;
 DECLARE v_from DATE;
 DECLARE v_to DATE;
 DECLARE v_source BIGINT;
 DECLARE v_source_count INT;
 DECLARE v_day VARCHAR(20);
 DECLARE v_slot BIGINT;
 DECLARE v_faculty BIGINT;
 DECLARE v_room BIGINT;
 DECLARE v_group VARCHAR(64);
 DECLARE v_found INT;
 DECLARE v_added INT DEFAULT 0;
 DECLARE v_scheduled INT DEFAULT 0;
 DECLARE v_room_count INT;
 DECLARE v_workdays INT;
 DECLARE v_slots INT;
 DECLARE cur CURSOR FOR
   SELECT r.subject_id, su.subject_name, r.periods_per_week, r.block_size,
          CASE WHEN UPPER(COALESCE(su.subject_type,'')) REGEXP 'LAB|PRACTICAL'
                    OR r.block_size>1 THEN 1 ELSE 0 END
   FROM timetable_subject_requirements r JOIN subjects su ON su.subject_id=r.subject_id
   WHERE r.timetable_id=p_timetable_id AND r.status=1
   ORDER BY CASE WHEN r.block_size>1 OR UPPER(COALESCE(su.subject_type,'')) REGEXP 'LAB|PRACTICAL' THEN 0 ELSE 1 END,
            r.block_size DESC,r.periods_per_week DESC,r.subject_id;
 DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_finished=1;

 SELECT COUNT(*) INTO v_found
 FROM timetables t JOIN sections s ON s.section_id=t.section_id
 WHERE t.timetable_id=p_timetable_id AND t.status IN ('DRAFT','GENERATED')
 AND (p_is_super_admin=1 OR s.college_id=p_college_id);
 IF v_found=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Draft timetable not found or not authorized.'; END IF;
 SELECT t.section_id,s.college_id,s.campus_id,t.academic_year_id,t.course_id,t.branch_id,t.semester_id,
        t.effective_from,t.effective_to,t.source_timetable_id
 INTO v_section,v_college,v_campus,v_year,v_course,v_branch,v_sem,v_from,v_to,v_source
 FROM timetables t JOIN sections s ON s.section_id=t.section_id WHERE t.timetable_id=p_timetable_id;
 SELECT COUNT(*) INTO v_slots FROM timetable_slots
 WHERE timetable_id=p_timetable_id AND status=1;
 IF v_slots=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synchronize teaching periods before generation.'; END IF;

 -- The original Chandu College draft (15) has NULL source even though (8) is published.
 -- Only auto-link a single IDENTICAL section/year/date predecessor; an ambiguous match is rejected.
 IF v_source IS NULL THEN
   SELECT COUNT(*) INTO v_source_count FROM timetables old
   WHERE old.timetable_id<>p_timetable_id AND old.section_id=v_section
   AND old.academic_year_id=v_year AND old.status='PUBLISHED' AND old.is_published=1
   AND old.effective_from <=> v_from AND old.effective_to <=> v_to;
   IF v_source_count>1 THEN
     SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Multiple published predecessors. Create an explicit timetable revision.';
   END IF;
   IF v_source_count=1 THEN
     SELECT old.timetable_id INTO v_source FROM timetables old
     WHERE old.timetable_id<>p_timetable_id AND old.section_id=v_section
       AND old.academic_year_id=v_year AND old.status='PUBLISHED' AND old.is_published=1
       AND old.effective_from <=> v_from AND old.effective_to <=> v_to LIMIT 1;
     -- Safe only for same-section, same-year, same-date published replacement.
     UPDATE timetables SET source_timetable_id=v_source WHERE timetable_id=p_timetable_id AND source_timetable_id IS NULL;
   END IF;
 END IF;
 IF v_source IS NOT NULL AND NOT EXISTS(
     SELECT 1 FROM timetables old WHERE old.timetable_id=v_source AND old.section_id=v_section
       AND old.academic_year_id=v_year AND old.status='PUBLISHED' AND old.is_published=1)
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid or unpublished replacement predecessor.'; END IF;

 DROP TEMPORARY TABLE IF EXISTS tmp_tt_fix_days;
 CREATE TEMPORARY TABLE tmp_tt_fix_days(day_of_week VARCHAR(20) PRIMARY KEY) ENGINE=MEMORY;
 -- Timetable-specific calendar takes precedence over academic year defaults.
 INSERT IGNORE INTO tmp_tt_fix_days
 SELECT UPPER(TRIM(j.day_name)) FROM timetable_planning p
 JOIN JSON_TABLE(p.planning,'$.calendar.workingDays[*]' COLUMNS(day_name VARCHAR(20) PATH '$')) j
 WHERE p.timetable_id=p_timetable_id AND j.day_name IS NOT NULL;
 SELECT COUNT(*) INTO v_workdays FROM tmp_tt_fix_days;
 IF v_workdays=0 THEN
   INSERT IGNORE INTO tmp_tt_fix_days
   SELECT UPPER(TRIM(w.day_of_week)) FROM academic_working_days w
   WHERE w.academic_year_id=v_year AND w.status=1;
 END IF;
 DELETE FROM tmp_tt_fix_days WHERE day_of_week NOT IN
 ('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY');
 SELECT COUNT(*) INTO v_workdays FROM tmp_tt_fix_days;
 IF v_workdays=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='No working days configured.'; END IF;

 DROP TEMPORARY TABLE IF EXISTS tmp_tt_fix_rooms;
 CREATE TEMPORARY TABLE tmp_tt_fix_rooms (subject_id BIGINT NOT NULL, classroom_id BIGINT NOT NULL,
 PRIMARY KEY(subject_id,classroom_id)) ENGINE=MEMORY;
 -- Only allow eligible rooms in the same college and authorized campus.
 INSERT IGNORE INTO tmp_tt_fix_rooms
 SELECT r.subject_id,c.classroom_id FROM timetable_subject_requirements r
 JOIN cms_tt_section_lab_rooms m ON m.section_id=v_section AND m.subject_id=r.subject_id
 JOIN classrooms c ON c.classroom_id=m.classroom_id AND c.college_id=v_college AND c.status=1
   AND c.deleted_at IS NULL AND (v_campus IS NULL OR c.campus_id IS NULL OR c.campus_id=v_campus)
 WHERE r.timetable_id=p_timetable_id AND r.status=1;
 INSERT IGNORE INTO tmp_tt_fix_rooms
 SELECT r.subject_id,c.classroom_id FROM timetable_subject_requirements r
 JOIN cms_tt_lab_subject_rooms m ON m.subject_id=r.subject_id
 JOIN classrooms c ON c.classroom_id=m.classroom_id AND c.college_id=v_college AND c.status=1
   AND c.deleted_at IS NULL AND (v_campus IS NULL OR c.campus_id IS NULL OR c.campus_id=v_campus)
 WHERE r.timetable_id=p_timetable_id AND r.status=1
 AND NOT EXISTS(SELECT 1 FROM cms_tt_section_lab_rooms x WHERE x.section_id=v_section AND x.subject_id=r.subject_id);
 INSERT IGNORE INTO tmp_tt_fix_rooms
 SELECT r.subject_id,c.classroom_id FROM timetable_subject_requirements r
 JOIN cms_tt_lab_sections m ON m.section_id=v_section
 JOIN classrooms c ON c.classroom_id=m.classroom_id AND c.college_id=v_college AND c.status=1
   AND c.deleted_at IS NULL AND (v_campus IS NULL OR c.campus_id IS NULL OR c.campus_id=v_campus)
 WHERE r.timetable_id=p_timetable_id AND r.status=1
 AND NOT EXISTS(SELECT 1 FROM cms_tt_section_lab_rooms x WHERE x.section_id=v_section AND x.subject_id=r.subject_id)
 AND NOT EXISTS(SELECT 1 FROM cms_tt_lab_subject_rooms x WHERE x.subject_id=r.subject_id);
 -- General theory rooms: request-provided eligible rooms, then section room, then other regular rooms.
 INSERT IGNORE INTO tmp_tt_fix_rooms
 SELECT r.subject_id,c.classroom_id FROM timetable_subject_requirements r
 JOIN subjects su ON su.subject_id=r.subject_id
 JOIN classrooms c ON c.college_id=v_college AND c.status=1 AND c.deleted_at IS NULL
   AND (v_campus IS NULL OR c.campus_id IS NULL OR c.campus_id=v_campus)
 LEFT JOIN sections s ON s.section_id=v_section
 WHERE r.timetable_id=p_timetable_id AND r.status=1 AND r.block_size=1
 AND NOT (UPPER(COALESCE(su.subject_type,'')) REGEXP 'LAB|PRACTICAL')
 AND (UPPER(COALESCE(c.room_type,'')) REGEXP 'CLASS|LECTURE|SEMINAR'
      OR LOWER(TRIM(c.classroom_name))=LOWER(TRIM(s.room)))
 AND (COALESCE(JSON_LENGTH(p_classroom_ids_json),0)=0 OR c.classroom_id IN (
      SELECT x.classroom_id FROM JSON_TABLE(p_classroom_ids_json,'$[*]'
      COLUMNS(classroom_id BIGINT PATH '$')) x));

 DROP TEMPORARY TABLE IF EXISTS tmp_tt_fix_unscheduled;
 CREATE TEMPORARY TABLE tmp_tt_fix_unscheduled(
 subject_id BIGINT,subject_name VARCHAR(255),reason_code VARCHAR(50),message VARCHAR(500));
 IF p_replace_generated=1 THEN
   UPDATE timetable_entries SET status=0,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP
   WHERE timetable_id=p_timetable_id AND generated_source='GENERATED' AND status=1;
 END IF;

 OPEN cur;
 subject_loop: LOOP
  FETCH cur INTO v_subject,v_subject_name,v_needed,v_block,v_is_lab;
  IF v_finished=1 THEN LEAVE subject_loop; END IF;
  SELECT COUNT(*) INTO v_existing FROM timetable_entries
  WHERE timetable_id=p_timetable_id AND subject_id=v_subject AND status=1;
  SET v_remaining=GREATEST(v_needed-v_existing,0);
  IF v_block IS NULL OR v_block<1 OR MOD(v_remaining,v_block)<>0 THEN
    INSERT INTO tmp_tt_fix_unscheduled VALUES
    (v_subject,v_subject_name,'INVALID_BLOCK_REQUIREMENT','Remaining periods are not divisible by block size.');
    ITERATE subject_loop;
  END IF;
  SELECT COUNT(*) INTO v_room_count FROM tmp_tt_fix_rooms WHERE subject_id=v_subject;
  IF v_room_count=0 THEN
    INSERT INTO tmp_tt_fix_unscheduled VALUES
    (v_subject,v_subject_name,'NO_ELIGIBLE_ROOM','No approved, active classroom is mapped to this subject.');
    ITERATE subject_loop;
  END IF;
  allocation_loop: WHILE v_remaining>0 DO
   -- Candidate must be available for ALL periods of the lab block.
   -- Spread classes across days using least occupied day/subject count.
   SET v_day=NULL;SET v_slot=NULL;SET v_faculty=NULL;SET v_room=NULL;
   BEGIN
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_slot=NULL;
    SELECT q.day_of_week,q.first_slot,q.faculty_id,q.classroom_id
    INTO v_day,v_slot,v_faculty,v_room
   FROM (
    SELECT wd.day_of_week,ts.timetable_slot_id AS first_slot,ts.slot_number,
           fsa.faculty_id,rooms.classroom_id,
           (SELECT COUNT(*) FROM timetable_entries e
             WHERE e.timetable_id=p_timetable_id AND e.status=1 AND e.day_of_week=wd.day_of_week) AS day_load,
           (SELECT COUNT(*) FROM timetable_entries e
             WHERE e.timetable_id=p_timetable_id AND e.status=1
              AND e.day_of_week=wd.day_of_week AND e.subject_id=v_subject) AS subject_day_load
    FROM tmp_tt_fix_days wd
    JOIN timetable_slots ts ON ts.timetable_id=p_timetable_id AND ts.status=1
    JOIN faculty_subject_allocations fsa ON fsa.subject_id=v_subject AND fsa.branch_id=v_branch
       AND fsa.semester_id=v_sem AND (fsa.course_id IS NULL OR fsa.course_id=v_course)
       AND (fsa.section_id IS NULL OR fsa.section_id=v_section)
       AND (fsa.academic_year_id IS NULL OR fsa.academic_year_id=v_year)
       AND fsa.status=1 AND fsa.deleted_at IS NULL
    JOIN faculty f ON f.faculty_id=fsa.faculty_id AND f.status=1
    JOIN tmp_tt_fix_rooms rooms ON rooms.subject_id=v_subject
    WHERE (SELECT COUNT(*) FROM timetable_slots z WHERE z.timetable_id=p_timetable_id
          AND z.status=1 AND z.slot_number BETWEEN ts.slot_number AND ts.slot_number+v_block-1)=v_block
    AND NOT EXISTS (
       SELECT 1 FROM timetable_slots a JOIN timetable_slots b
         ON b.timetable_id=a.timetable_id AND b.slot_number=a.slot_number+1 AND b.status=1
       WHERE a.timetable_id=p_timetable_id AND a.status=1
         AND a.slot_number BETWEEN ts.slot_number AND ts.slot_number+v_block-2
         AND a.end_time<>b.start_time)
    AND NOT EXISTS (
       SELECT 1 FROM timetable_slots blockslot
       JOIN timetable_entries e ON e.day_of_week=wd.day_of_week AND e.status=1
       JOIN timetable_slots other_slot ON other_slot.timetable_slot_id=e.timetable_slot_id
       JOIN timetables other_tt ON other_tt.timetable_id=e.timetable_id
       WHERE blockslot.timetable_id=p_timetable_id AND blockslot.status=1
         AND blockslot.slot_number BETWEEN ts.slot_number AND ts.slot_number+v_block-1
         AND other_slot.start_time<blockslot.end_time AND other_slot.end_time>blockslot.start_time
         AND other_tt.timetable_id<>COALESCE(v_source,-1)
         AND (other_tt.timetable_id=p_timetable_id OR
              COALESCE(other_tt.effective_from,'1000-01-01')<=COALESCE(v_to,'9999-12-31')
               AND COALESCE(other_tt.effective_to,'9999-12-31')>=COALESCE(v_from,'1000-01-01'))
         AND (e.section_id=v_section OR e.faculty_id=fsa.faculty_id OR e.classroom_id=rooms.classroom_id))
   ) q
   ORDER BY q.subject_day_load,q.day_load,
      FIELD(q.day_of_week,'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'),
      q.slot_number,q.classroom_id,q.faculty_id LIMIT 1;
   END;
   IF v_slot IS NULL THEN
    INSERT INTO tmp_tt_fix_unscheduled VALUES
    (v_subject,v_subject_name,'NO_AVAILABLE_SLOT','No conflict-free consecutive block for eligible faculty and mapped room.');
    LEAVE allocation_loop;
   END IF;
   SET v_group=LEFT(CONCAT('GEN-',p_timetable_id,'-',v_subject,'-',UUID()),64);
   INSERT INTO timetable_entries
   (timetable_id,timetable_slot_id,faculty_id,subject_id,section_id,day_of_week,classroom,classroom_id,
    entry_type,generated_source,schedule_group_key,status,created_by,updated_by)
   SELECT p_timetable_id,z.timetable_slot_id,v_faculty,v_subject,v_section,v_day,c.classroom_name,v_room,
          IF(v_is_lab=1,'LAB','LECTURE'),'GENERATED',v_group,1,p_actor_id,p_actor_id
   FROM timetable_slots first_slot JOIN timetable_slots z ON z.timetable_id=first_slot.timetable_id
     AND z.status=1 AND z.slot_number BETWEEN first_slot.slot_number AND first_slot.slot_number+v_block-1
   JOIN classrooms c ON c.classroom_id=v_room
   WHERE first_slot.timetable_slot_id=v_slot;
   SET v_added=v_added+v_block;
   SET v_remaining=v_remaining-v_block;
  END WHILE;
 END LOOP;
 CLOSE cur;
 SELECT COUNT(*) INTO v_scheduled FROM timetable_entries WHERE timetable_id=p_timetable_id AND status=1;
 SELECT p_timetable_id AS TimetableId,v_scheduled AS ScheduledCount,v_added AS AddedCount;
 SELECT subject_id AS SubjectId,subject_name AS SubjectName,reason_code AS ReasonCode,message AS Message
 FROM tmp_tt_fix_unscheduled;
 SELECT 'GENERATION' AS Type,NULL AS FacultyId,NULL AS ClassroomId,NULL AS SectionId,
        NULL AS ConflictingEntryId,'Generation incomplete; review unscheduled subjects.' AS Message
 WHERE EXISTS(SELECT 1 FROM tmp_tt_fix_unscheduled);
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_fix_unscheduled;
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_fix_rooms;
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_fix_days;
END$$
DELIMITER ;


-- Replacement-aware batch assertion: a new revision may overlap its verified
-- published predecessor, but conflicts against all other timetables remain blocked.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tt_generation_batch_assert$$
CREATE PROCEDURE sp_tt_generation_batch_assert(IN p_items_json JSON)
BEGIN
 IF EXISTS (
  SELECT 1 FROM timetable_subject_requirements r
  JOIN JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j
    ON j.id=r.timetable_id
  WHERE r.status=1 AND
    (SELECT COUNT(*) FROM timetable_entries e
     WHERE e.timetable_id=r.timetable_id AND e.subject_id=r.subject_id AND e.status=1)
    <>r.periods_per_week
 ) THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Batch rolled back: weekly subject requirements are not met exactly.';
 END IF;
 IF EXISTS (
  SELECT 1 FROM timetable_entries e
  JOIN JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j
    ON j.id=e.timetable_id
  JOIN subjects su ON su.subject_id=e.subject_id
  JOIN timetables t ON t.timetable_id=e.timetable_id
  WHERE e.status=1 AND
   (e.section_id<>t.section_id
    OR NOT EXISTS(SELECT 1 FROM timetable_subject_requirements r
      WHERE r.timetable_id=e.timetable_id AND r.subject_id=e.subject_id AND r.status=1)
    OR (e.classroom_id IS NOT NULL AND cms_tt_room_ok(e.timetable_id,e.subject_id,e.classroom_id)=0)
    OR (e.classroom_id IS NULL AND LOWER(COALESCE(su.subject_type,'')) REGEXP 'lab|practical'))
 ) THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Batch rolled back: an existing entry has an invalid room, lab mapping or subject requirement.';
 END IF;
 IF EXISTS (
  SELECT 1 FROM timetable_entries a
  JOIN JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j
    ON j.id=a.timetable_id
  JOIN timetable_slots sa ON sa.timetable_slot_id=a.timetable_slot_id
  JOIN timetables ta ON ta.timetable_id=a.timetable_id
  JOIN timetable_entries b ON b.timetable_entry_id<>a.timetable_entry_id
    AND b.status=1 AND b.day_of_week=a.day_of_week
  JOIN timetable_slots sb ON sb.timetable_slot_id=b.timetable_slot_id
  JOIN timetables tb ON tb.timetable_id=b.timetable_id
  WHERE a.status=1
    AND sa.start_time<sb.end_time AND sb.start_time<sa.end_time
    AND (a.faculty_id=b.faculty_id OR a.section_id=b.section_id
         OR (a.classroom_id IS NOT NULL AND a.classroom_id=b.classroom_id))
    AND COALESCE(ta.effective_from,'1000-01-01')<=COALESCE(tb.effective_to,'9999-12-31')
    AND COALESCE(tb.effective_from,'1000-01-01')<=COALESCE(ta.effective_to,'9999-12-31')
    AND NOT (
      tb.timetable_id=ta.source_timetable_id
      AND tb.status='PUBLISHED' AND tb.is_published=1
      AND tb.section_id=ta.section_id
      AND tb.academic_year_id=ta.academic_year_id
      AND ta.timetable_id<>tb.timetable_id
    )
 ) THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Batch rolled back: overlapping faculty, section or classroom bookings.';
 END IF;
END$$
DELIMITER ;
