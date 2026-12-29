-- Publication validation consistency fix.  This migration does not alter sp_tt_generate.
DELIMITER $$

DROP FUNCTION IF EXISTS cms_tt_verified_predecessor$$
CREATE FUNCTION cms_tt_verified_predecessor(candidate_id BIGINT, other_id BIGINT)
RETURNS TINYINT READS SQL DATA
BEGIN
 DECLARE ok TINYINT DEFAULT 0;
 SELECT EXISTS(
   SELECT 1 FROM timetables c JOIN sections cs ON cs.section_id=c.section_id
   JOIN timetables o ON o.timetable_id=other_id JOIN sections os ON os.section_id=o.section_id
   WHERE c.timetable_id=candidate_id AND c.source_timetable_id=other_id
     AND o.status='PUBLISHED' AND o.is_published=1
     AND c.section_id=o.section_id AND c.academic_year_id=o.academic_year_id
     AND c.course_id<=>o.course_id AND c.branch_id<=>o.branch_id AND c.semester_id=o.semester_id
     AND c.effective_from<=>o.effective_from AND c.effective_to<=>o.effective_to
     AND cs.college_id=os.college_id AND cs.campus_id<=>os.campus_id) INTO ok;
 RETURN ok;
END$$

DROP PROCEDURE IF EXISTS sp_tt_publish$$
CREATE PROCEDURE sp_tt_publish(IN p_timetable_id BIGINT,IN p_actor_id BIGINT,IN p_college_id BIGINT,IN p_is_super_admin TINYINT)
BEGIN
 DECLARE src BIGINT DEFAULT NULL; DECLARE rev BIGINT DEFAULT NULL; DECLARE bad INT DEFAULT 0;
 DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
 START TRANSACTION;
 SELECT t.source_timetable_id,t.revision INTO src,rev FROM timetables t JOIN sections s ON s.section_id=t.section_id
 WHERE t.timetable_id=p_timetable_id AND t.status IN ('DRAFT','GENERATED') AND (p_is_super_admin=1 OR s.college_id=p_college_id) FOR UPDATE;
 IF rev IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Timetable is not an authorized draft.'; END IF;
 IF src IS NOT NULL THEN
  SELECT timetable_id INTO rev FROM timetables WHERE timetable_id=src AND status='PUBLISHED' FOR UPDATE;
  IF rev IS NULL OR NOT cms_tt_verified_predecessor(p_timetable_id,src) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid or unauthorized published predecessor.'; END IF;
 END IF;
 CALL sp_tt_assert_ready(p_timetable_id);
 SELECT COUNT(*) INTO bad FROM timetable_entries a JOIN timetable_slots sa ON sa.timetable_slot_id=a.timetable_slot_id JOIN timetables ta ON ta.timetable_id=a.timetable_id JOIN timetable_entries b ON b.timetable_id<>a.timetable_id AND b.status=1 AND b.day_of_week=a.day_of_week JOIN timetable_slots sb ON sb.timetable_slot_id=b.timetable_slot_id JOIN timetables tb ON tb.timetable_id=b.timetable_id WHERE a.timetable_id=p_timetable_id AND a.status=1 AND sa.start_time<sb.end_time AND sb.start_time<sa.end_time AND (a.faculty_id IS NOT NULL AND a.faculty_id=b.faculty_id OR a.section_id=b.section_id OR (a.classroom_id IS NOT NULL AND a.classroom_id=b.classroom_id)) AND tb.status='PUBLISHED' AND COALESCE(ta.effective_from,'1000-01-01')<=COALESCE(tb.effective_to,'9999-12-31') AND COALESCE(tb.effective_from,'1000-01-01')<=COALESCE(ta.effective_to,'9999-12-31') AND NOT cms_tt_verified_predecessor(p_timetable_id,tb.timetable_id);
 IF bad>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Global timetable conflict.'; END IF;
 INSERT INTO timetable_publish_history(timetable_id,action,previous_status,new_status,remarks,action_by) SELECT timetable_id,'PUBLISH',status,'PUBLISHED','Predecessor-aware publication',p_actor_id FROM timetables WHERE timetable_id=p_timetable_id;
 UPDATE timetables SET status='PUBLISHED',is_published=1,published_at=CURRENT_TIMESTAMP,published_by=p_actor_id,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE timetable_id=p_timetable_id;
 IF src IS NOT NULL THEN
  INSERT INTO timetable_publish_history(timetable_id,action,previous_status,new_status,remarks,action_by) SELECT timetable_id,'SUPERSEDED',status,'SUPERSEDED',CONCAT('Superseded by ',p_timetable_id),p_actor_id FROM timetables WHERE timetable_id=src AND status='PUBLISHED';
  UPDATE timetables SET status='SUPERSEDED',is_published=0,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE timetable_id=src AND status='PUBLISHED';
 END IF;
 COMMIT;
END$$

DROP PROCEDURE IF EXISTS sp_tt_validate_global$$
CREATE PROCEDURE sp_tt_validate_global(IN p_timetable_id BIGINT,IN p_college_id BIGINT,IN p_is_super_admin TINYINT)
BEGIN
 DROP TEMPORARY TABLE IF EXISTS tmp_tt_global_conflicts;
 CREATE TEMPORARY TABLE tmp_tt_global_conflicts AS
 SELECT DISTINCT
   CASE WHEN a.faculty_id IS NOT NULL AND a.faculty_id=b.faculty_id THEN 'FACULTY' WHEN a.section_id=b.section_id THEN 'SECTION' ELSE 'CLASSROOM' END AS Type,
   CASE WHEN a.timetable_id=p_timetable_id THEN a.faculty_id ELSE b.faculty_id END AS FacultyId,
   CASE WHEN a.timetable_id=p_timetable_id THEN a.classroom_id ELSE b.classroom_id END AS ClassroomId,
   CASE WHEN a.timetable_id=p_timetable_id THEN a.section_id ELSE b.section_id END AS SectionId,
   CASE WHEN a.timetable_id=p_timetable_id THEN b.timetable_entry_id ELSE a.timetable_entry_id END AS ConflictingEntryId,
   CONCAT('Conflict with timetable ',CASE WHEN a.timetable_id=p_timetable_id THEN b.timetable_id ELSE a.timetable_id END,' on ',a.day_of_week,' ',sa.start_time,'-',sa.end_time) AS Message
 FROM timetable_entries a JOIN timetable_slots sa ON sa.timetable_slot_id=a.timetable_slot_id
 JOIN timetables ta ON ta.timetable_id=a.timetable_id JOIN sections s1 ON s1.section_id=a.section_id
 JOIN timetable_entries b ON b.status=1 AND b.day_of_week=a.day_of_week JOIN timetable_slots sb ON sb.timetable_slot_id=b.timetable_slot_id
 JOIN timetables tb ON tb.timetable_id=b.timetable_id JOIN sections s2 ON s2.section_id=b.section_id
 WHERE a.status=1 AND (a.timetable_id=p_timetable_id OR b.timetable_id=p_timetable_id)
   AND (a.timetable_id<b.timetable_id OR (a.timetable_id=b.timetable_id AND a.timetable_entry_id<b.timetable_entry_id))
   AND sa.start_time<sb.end_time AND sb.start_time<sa.end_time
   AND (a.faculty_id IS NOT NULL AND a.faculty_id=b.faculty_id OR a.section_id=b.section_id OR (a.classroom_id IS NOT NULL AND a.classroom_id=b.classroom_id))
   AND COALESCE(ta.effective_from,'1000-01-01')<=COALESCE(tb.effective_to,'9999-12-31') AND COALESCE(tb.effective_from,'1000-01-01')<=COALESCE(ta.effective_to,'9999-12-31')
   AND (a.timetable_id=b.timetable_id OR ta.status='PUBLISHED' OR tb.status='PUBLISHED')
   AND (p_is_super_admin=1 OR (s1.college_id=p_college_id AND s2.college_id=p_college_id))
   AND NOT (a.timetable_id<>b.timetable_id AND cms_tt_verified_predecessor(p_timetable_id,CASE WHEN a.timetable_id=p_timetable_id THEN b.timetable_id ELSE a.timetable_id END));
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM tmp_tt_global_conflicts) AND NOT EXISTS(
   SELECT 1 FROM timetable_subject_requirements r WHERE r.timetable_id=p_timetable_id AND r.status=1 AND
   (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=p_timetable_id AND e.subject_id=r.subject_id AND e.status=1)<>r.periods_per_week)
   THEN 1 ELSE 0 END AS Valid;
 SELECT Type,FacultyId,ClassroomId,SectionId,ConflictingEntryId,Message FROM tmp_tt_global_conflicts;
 SELECT r.subject_id AS SubjectId,COALESCE(s.subject_name,'') AS SubjectName,'WEEKLY_REQUIREMENT' AS ReasonCode,
   CONCAT('Required ',r.periods_per_week,' periods but found ',(SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=r.timetable_id AND e.subject_id=r.subject_id AND e.status=1)) AS Message
   FROM timetable_subject_requirements r LEFT JOIN subjects s ON s.subject_id=r.subject_id
   WHERE r.timetable_id=p_timetable_id AND r.status=1 AND (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=r.timetable_id AND e.subject_id=r.subject_id AND e.status=1)<>r.periods_per_week;
 SELECT CAST(NULL AS CHAR) AS Warning WHERE 1=0;
END$$

DROP PROCEDURE IF EXISTS sp_tt_publish_batch$$
CREATE PROCEDURE sp_tt_publish_batch(IN p_items_json JSON,IN p_actor_id BIGINT,IN p_college_id BIGINT,IN p_is_super_admin TINYINT)
BEGIN
 DECLARE i INT DEFAULT 0; DECLARE n INT DEFAULT JSON_LENGTH(p_items_json); DECLARE tid BIGINT; DECLARE src BIGINT; DECLARE expected BIGINT; DECLARE rev BIGINT; DECLARE bad INT DEFAULT 0;
 DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
 IF n IS NULL OR n<1 OR n>100 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Batch must contain between 1 and 100 timetables.'; END IF;
 IF (SELECT COUNT(*) FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j)<>(SELECT COUNT(DISTINCT id) FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Duplicate timetable IDs are not allowed.'; END IF;
 START TRANSACTION;
 WHILE i<n DO
  SET tid=CAST(JSON_UNQUOTE(JSON_EXTRACT(p_items_json,CONCAT('$[',i,'].timetableId'))) AS UNSIGNED);
  SET expected=CAST(JSON_UNQUOTE(JSON_EXTRACT(p_items_json,CONCAT('$[',i,'].expectedRevision'))) AS UNSIGNED); SET rev=NULL;
  SELECT t.source_timetable_id,t.revision INTO src,rev FROM timetables t JOIN sections s ON s.section_id=t.section_id WHERE t.timetable_id=tid AND t.status IN ('DRAFT','GENERATED') AND (p_is_super_admin=1 OR s.college_id=p_college_id) FOR UPDATE;
  IF rev IS NULL OR expected IS NULL OR rev<>expected THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid, unauthorized, or stale timetable revision.'; END IF;
  IF src IS NOT NULL THEN
   SELECT timetable_id INTO rev FROM timetables WHERE timetable_id=src AND status='PUBLISHED' FOR UPDATE;
   IF rev IS NULL OR NOT cms_tt_verified_predecessor(tid,src) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid or unauthorized published predecessor.'; END IF;
  END IF;
  CALL sp_tt_assert_ready(tid);
  SET i=i+1;
 END WHILE;
 SELECT COUNT(*) INTO bad
 FROM timetable_entries a JOIN timetable_slots sa ON sa.timetable_slot_id=a.timetable_slot_id
 JOIN timetables ta ON ta.timetable_id=a.timetable_id JOIN sections s1 ON s1.section_id=a.section_id
 JOIN timetable_entries b ON b.status=1 AND b.day_of_week=a.day_of_week JOIN timetable_slots sb ON sb.timetable_slot_id=b.timetable_slot_id
 JOIN timetables tb ON tb.timetable_id=b.timetable_id JOIN sections s2 ON s2.section_id=b.section_id
 WHERE JSON_CONTAINS(p_items_json,JSON_OBJECT('timetableId',a.timetable_id)) AND a.status=1
   AND sa.start_time<sb.end_time AND sb.start_time<sa.end_time
   AND (a.faculty_id IS NOT NULL AND a.faculty_id=b.faculty_id OR a.section_id=b.section_id OR (a.classroom_id IS NOT NULL AND a.classroom_id=b.classroom_id))
   AND tb.status='PUBLISHED'
   AND COALESCE(ta.effective_from,'1000-01-01')<=COALESCE(tb.effective_to,'9999-12-31') AND COALESCE(tb.effective_from,'1000-01-01')<=COALESCE(ta.effective_to,'9999-12-31')
   AND (p_is_super_admin=1 OR (s1.college_id=p_college_id AND s2.college_id=p_college_id))
   AND NOT cms_tt_verified_predecessor(a.timetable_id,tb.timetable_id);
 IF bad>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Global timetable conflict with an unrelated published timetable.'; END IF;
 SELECT COUNT(*) INTO bad FROM timetable_entries a JOIN timetable_slots sa ON sa.timetable_slot_id=a.timetable_slot_id JOIN timetables ta ON ta.timetable_id=a.timetable_id JOIN timetable_entries b ON b.timetable_entry_id>a.timetable_entry_id AND b.status=1 AND b.day_of_week=a.day_of_week JOIN timetable_slots sb ON sb.timetable_slot_id=b.timetable_slot_id JOIN timetables tb ON tb.timetable_id=b.timetable_id WHERE JSON_CONTAINS(p_items_json,JSON_OBJECT('timetableId',a.timetable_id)) AND JSON_CONTAINS(p_items_json,JSON_OBJECT('timetableId',b.timetable_id)) AND a.status=1 AND sa.start_time<sb.end_time AND sb.start_time<sa.end_time AND (a.faculty_id IS NOT NULL AND a.faculty_id=b.faculty_id OR a.section_id=b.section_id OR (a.classroom_id IS NOT NULL AND a.classroom_id=b.classroom_id)) AND COALESCE(ta.effective_from,'1000-01-01')<=COALESCE(tb.effective_to,'9999-12-31') AND COALESCE(tb.effective_from,'1000-01-01')<=COALESCE(ta.effective_to,'9999-12-31');
 IF bad>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Publication batch contains timetable conflicts.'; END IF;
 SET i=0; WHILE i<n DO
  SET tid=CAST(JSON_UNQUOTE(JSON_EXTRACT(p_items_json,CONCAT('$[',i,'].timetableId'))) AS UNSIGNED);
  INSERT INTO timetable_publish_history(timetable_id,action,previous_status,new_status,remarks,action_by) SELECT timetable_id,'PUBLISH_BATCH',status,'PUBLISHED','Predecessor-aware atomic batch publication',p_actor_id FROM timetables WHERE timetable_id=tid;
  UPDATE timetables SET status='PUBLISHED',is_published=1,published_at=CURRENT_TIMESTAMP,published_by=p_actor_id,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE timetable_id=tid;
  SET src=NULL; SELECT source_timetable_id INTO src FROM timetables WHERE timetable_id=tid;
  IF src IS NOT NULL THEN
   IF NOT cms_tt_verified_predecessor(tid,src) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cannot supersede an unverified predecessor.'; END IF;
   INSERT INTO timetable_publish_history(timetable_id,action,previous_status,new_status,remarks,action_by) SELECT timetable_id,'SUPERSEDED',status,'SUPERSEDED',CONCAT('Superseded by ',tid),p_actor_id FROM timetables WHERE timetable_id=src AND status='PUBLISHED';
   UPDATE timetables SET status='SUPERSEDED',is_published=0,updated_by=p_actor_id,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE timetable_id=src AND status='PUBLISHED';
  END IF; SET i=i+1;
 END WHILE; COMMIT; SELECT 1 AS Published,n AS PublishedCount;
END$$
DELIMITER ;
