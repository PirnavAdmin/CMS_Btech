-- Replacement safety and diagnostic assertions.  This is tenant-local and
-- contains no database switch or production-data mutation.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tt_generation_batch_assert$$
CREATE PROCEDURE sp_tt_generation_batch_assert(IN p_items_json JSON)
BEGIN
  DECLARE v_conflicts TEXT DEFAULT NULL;
  DROP TEMPORARY TABLE IF EXISTS tmp_tt_batch_conflicts;
  CREATE TEMPORARY TABLE tmp_tt_batch_conflicts(
    left_timetable_id BIGINT NOT NULL,
    left_entry_id BIGINT NOT NULL,
    right_timetable_id BIGINT NOT NULL,
    right_entry_id BIGINT NOT NULL,
    conflict_type VARCHAR(20) NOT NULL,
    left_faculty_id BIGINT NULL,
    right_faculty_id BIGINT NULL,
    left_classroom_id BIGINT NULL,
    right_classroom_id BIGINT NULL,
    day_of_week VARCHAR(20) NOT NULL,
    period_start TIME NOT NULL,
    period_end TIME NOT NULL
  ) ENGINE=MEMORY;

  /* Validate the generated rows against the same timetable, the other items
     in this batch, and unrelated effective timetables.  A verified published
     source is the sole exception. */
  INSERT INTO tmp_tt_batch_conflicts
  SELECT DISTINCT e.timetable_id,e.timetable_entry_id,x.timetable_id,x.timetable_entry_id,
      CASE WHEN e.timetable_id=x.timetable_id THEN 'INTERNAL'
           WHEN e.section_id=x.section_id THEN 'SECTION'
           WHEN e.faculty_id=x.faculty_id THEN 'FACULTY'
           WHEN e.classroom_id=x.classroom_id THEN 'CLASSROOM'
           WHEN e.timetable_id IN (SELECT j3.id FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j3)
            AND x.timetable_id IN (SELECT j4.id FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j4)
           THEN 'BATCH' ELSE 'EXTERNAL' END,
      e.faculty_id,x.faculty_id,e.classroom_id,x.classroom_id,
      e.day_of_week,sl.start_time,sl.end_time
  FROM timetable_entries e
  JOIN timetable_slots sl ON sl.timetable_slot_id=e.timetable_slot_id
  JOIN timetables t ON t.timetable_id=e.timetable_id
  JOIN JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) i ON i.id=e.timetable_id
  JOIN timetable_entries x ON x.timetable_entry_id<>e.timetable_entry_id
    AND x.status=1 AND x.day_of_week=e.day_of_week
  JOIN timetable_slots xs ON xs.timetable_slot_id=x.timetable_slot_id
  JOIN timetables xt ON xt.timetable_id=x.timetable_id
  WHERE e.status=1
    AND xs.start_time<sl.end_time AND xs.end_time>sl.start_time
    AND (e.section_id=x.section_id OR e.faculty_id=x.faculty_id
         OR (e.classroom_id IS NOT NULL AND e.classroom_id=x.classroom_id))
    AND (x.timetable_id NOT IN (SELECT j5.id FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j5)
         OR e.timetable_id<x.timetable_id
         OR (e.timetable_id=x.timetable_id AND e.timetable_entry_id<x.timetable_entry_id))
    AND NOT COALESCE(
          xt.timetable_id=t.source_timetable_id
          AND t.source_timetable_id IS NOT NULL
          AND xt.is_published=1
          AND UPPER(COALESCE(xt.status,''))='PUBLISHED', 0)
    AND (x.timetable_id IN (SELECT j2.id FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j2)
         OR (COALESCE(xt.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31')
             AND COALESCE(xt.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01')));

  SELECT GROUP_CONCAT(CONCAT(
      'type=',conflict_type,',left_tt=',left_timetable_id,',left_entry=',left_entry_id,
      ',right_tt=',right_timetable_id,',right_entry=',right_entry_id,
      ',faculty=',COALESCE(left_faculty_id,'NULL'),'/',COALESCE(right_faculty_id,'NULL'),
      ',room=',COALESCE(left_classroom_id,'NULL'),'/',COALESCE(right_classroom_id,'NULL'),
      ',day=',day_of_week,',period=',TIME_FORMAT(period_start,'%H:%i'),'-',TIME_FORMAT(period_end,'%H:%i'))
      ORDER BY left_timetable_id,left_entry_id,right_timetable_id,right_entry_id SEPARATOR '; ')
    INTO v_conflicts
  FROM tmp_tt_batch_conflicts;

  SELECT left_timetable_id AS LeftTimetableId,left_entry_id AS LeftEntryId,
         right_timetable_id AS RightTimetableId,right_entry_id AS RightEntryId,
         conflict_type AS ConflictType,left_faculty_id AS LeftFacultyId,right_faculty_id AS RightFacultyId,
         left_classroom_id AS LeftClassroomId,right_classroom_id AS RightClassroomId,
         day_of_week AS DayOfWeek,
         period_start AS PeriodStart,period_end AS PeriodEnd
  FROM tmp_tt_batch_conflicts
  ORDER BY left_timetable_id,left_entry_id,right_timetable_id,right_entry_id;

  /* Keep the old text as a fallback for callers that only surface errors. */
  /* tt/entry resource IDs are also returned above before rollback. */
  /*
      'tt=',e.timetable_id,',entry=',e.timetable_entry_id,
      ',faculty=',COALESCE(e.faculty_id,'NULL'),',room=',COALESCE(e.classroom_id,'NULL'),
      ',section=',e.section_id,',day=',e.day_of_week,
      ',period=',TIME_FORMAT(sl.start_time,'%H:%i'),'-',TIME_FORMAT(sl.end_time,'%H:%i'))
      ORDER BY e.timetable_id,e.timetable_entry_id SEPARATOR '; ')
    INTO v_conflicts
  FROM timetable_entries e
  JOIN timetable_slots sl ON sl.timetable_slot_id=e.timetable_slot_id
  JOIN timetables t ON t.timetable_id=e.timetable_id
  JOIN JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) i
    ON i.id=e.timetable_id
  JOIN timetable_entries x ON x.timetable_entry_id<>e.timetable_entry_id
    AND x.status=1 AND x.day_of_week=e.day_of_week
  JOIN timetable_slots xs ON xs.timetable_slot_id=x.timetable_slot_id
  JOIN timetables xt ON xt.timetable_id=x.timetable_id
  WHERE e.status=1
    AND xs.start_time<sl.end_time AND xs.end_time>sl.start_time
    AND (e.section_id=x.section_id OR e.faculty_id=x.faculty_id
         OR (e.classroom_id IS NOT NULL AND e.classroom_id=x.classroom_id))
    AND NOT (xt.timetable_id=t.source_timetable_id
             AND t.source_timetable_id IS NOT NULL
             AND xt.is_published=1 AND UPPER(xt.status)='PUBLISHED')
    AND (x.timetable_id IN (SELECT j2.id FROM JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) j2)
         OR (COALESCE(xt.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31')
             AND COALESCE(xt.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01')));
  */

  /* Conflicts are returned as structured rows; the caller decides whether to
     roll back, so Dapper can consume all result sets first. */

  SELECT r.subject_id AS SubjectId,su.subject_name AS SubjectName,
         'WEEKLY_REQUIREMENT' AS ReasonCode,
         CONCAT('Expected ',r.periods_per_week,' periods, found ',
           (SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=r.timetable_id
             AND e.subject_id=r.subject_id AND e.status=1),'.') AS Message
  FROM timetable_subject_requirements r
  JOIN subjects su ON su.subject_id=r.subject_id
  JOIN JSON_TABLE(p_items_json,'$[*]' COLUMNS(id BIGINT PATH '$.timetableId')) i ON i.id=r.timetable_id
  WHERE r.status=1 AND (SELECT COUNT(*) FROM timetable_entries e
    WHERE e.timetable_id=r.timetable_id AND e.subject_id=r.subject_id AND e.status=1)<>r.periods_per_week;

END$$
DELIMITER ;
