-- Fixes the tenant lookup in the publication notification query and makes
-- consecutive faculty checks ignore only a verified published predecessor.
DELIMITER $$
DROP FUNCTION IF EXISTS cms_tt_consecutive_ok$$
CREATE FUNCTION cms_tt_consecutive_ok(tid BIGINT,fid BIGINT,dy VARCHAR(20),st TIME,en TIME,qty INT,excluded BIGINT)
RETURNS TINYINT READS SQL DATA
BEGIN
 DECLARE lim INT DEFAULT 3; DECLARE total INT; DECLARE lo TIME; DECLARE hi TIME; DECLARE nxt TIME;
 SET total=qty; SET lo=st; SET hi=en;
 SELECT COALESCE(MAX(r.max_consecutive),3) INTO lim FROM timetables t JOIN sections s ON s.section_id=t.section_id LEFT JOIN cms_tt_extra_rules r ON r.college_id=s.college_id WHERE t.timetable_id=tid;
 prev_loop: WHILE total<=lim DO
  SELECT MIN(x.start_time) INTO nxt FROM timetable_entries e JOIN timetable_slots x ON x.timetable_slot_id=e.timetable_slot_id JOIN timetables o ON o.timetable_id=e.timetable_id JOIN timetables t ON t.timetable_id=tid WHERE e.status=1 AND e.faculty_id=fid AND e.day_of_week=dy AND e.timetable_entry_id<>excluded AND x.end_time=lo AND x.start_time<lo AND COALESCE(o.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31') AND COALESCE(o.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01') AND NOT (o.status='PUBLISHED' AND cms_tt_verified_predecessor(tid,o.timetable_id));
  IF nxt IS NULL THEN LEAVE prev_loop; END IF; SET lo=nxt; SET total=total+1;
 END WHILE;
 next_loop: WHILE total<=lim DO
  SELECT MAX(x.end_time) INTO nxt FROM timetable_entries e JOIN timetable_slots x ON x.timetable_slot_id=e.timetable_slot_id JOIN timetables o ON o.timetable_id=e.timetable_id JOIN timetables t ON t.timetable_id=tid WHERE e.status=1 AND e.faculty_id=fid AND e.day_of_week=dy AND e.timetable_entry_id<>excluded AND x.start_time=hi AND x.end_time>hi AND COALESCE(o.effective_from,'1000-01-01')<=COALESCE(t.effective_to,'9999-12-31') AND COALESCE(o.effective_to,'9999-12-31')>=COALESCE(t.effective_from,'1000-01-01') AND NOT (o.status='PUBLISHED' AND cms_tt_verified_predecessor(tid,o.timetable_id));
  IF nxt IS NULL THEN LEAVE next_loop; END IF; SET hi=nxt; SET total=total+1;
 END WHILE;
 RETURN total<=lim;
END$$
DELIMITER ;

DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tt_check_entry_patch$$
CREATE PROCEDURE sp_tt_check_entry_patch(IN tid BIGINT, IN eid BIGINT, IN sid BIGINT, IN fid BIGINT, IN rid BIGINT, IN dy VARCHAR(20), IN qty INT)
BEGIN
 CALL sp_tt_check_context(tid);
 IF NOT EXISTS(SELECT 1 FROM timetable_subject_requirements WHERE timetable_id=tid AND subject_id=sid AND status=1) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Subject requirement not configured.'; END IF;
 IF qty+(SELECT COUNT(*) FROM timetable_entries ee JOIN timetables ot ON ot.timetable_id=ee.timetable_id JOIN timetables ct ON ct.timetable_id=tid WHERE ee.status=1 AND ee.faculty_id=fid AND ee.timetable_entry_id<>eid AND COALESCE(ot.effective_from,'1000-01-01')<=COALESCE(ct.effective_to,'9999-12-31') AND COALESCE(ot.effective_to,'9999-12-31')>=COALESCE(ct.effective_from,'1000-01-01') AND ee.day_of_week=dy AND NOT (ot.status='PUBLISHED' AND cms_tt_verified_predecessor(tid,ot.timetable_id)))>COALESCE((SELECT r.max_faculty_daily FROM cms_tt_rules r JOIN sections z ON z.college_id=r.college_id JOIN timetables tt ON tt.section_id=z.section_id WHERE tt.timetable_id=tid),5) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Faculty workload limit exceeded.'; END IF;
 IF qty+(SELECT COUNT(*) FROM timetable_entries ee JOIN timetables ot ON ot.timetable_id=ee.timetable_id JOIN timetables ct ON ct.timetable_id=tid WHERE ee.status=1 AND ee.faculty_id=fid AND ee.timetable_entry_id<>eid AND COALESCE(ot.effective_from,'1000-01-01')<=COALESCE(ct.effective_to,'9999-12-31') AND COALESCE(ot.effective_to,'9999-12-31')>=COALESCE(ct.effective_from,'1000-01-01') AND NOT (ot.status='PUBLISHED' AND cms_tt_verified_predecessor(tid,ot.timetable_id)))>COALESCE((SELECT r.max_faculty_weekly FROM cms_tt_rules r JOIN sections z ON z.college_id=r.college_id JOIN timetables tt ON tt.section_id=z.section_id WHERE tt.timetable_id=tid),20) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Faculty workload limit exceeded.'; END IF;
 IF rid IS NULL AND COALESCE((SELECT r.require_room FROM cms_tt_rules r JOIN sections z ON z.college_id=r.college_id JOIN timetables tt ON tt.section_id=z.section_id WHERE tt.timetable_id=tid),0)=1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Classroom is mandatory.'; END IF;
 IF cms_tt_working_day(tid,dy)=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Not a working day.'; END IF;
 IF cms_tt_leave_ok(tid,fid,dy)=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Faculty has approved leave on this weekday.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM timetables t JOIN faculty_subject_allocations a ON a.branch_id=t.branch_id AND a.semester_id=t.semester_id JOIN faculty f ON f.faculty_id=a.faculty_id AND f.status=1 AND f.deleted_at IS NULL AND f.college_id=(SELECT college_id FROM sections WHERE section_id=t.section_id) WHERE t.timetable_id=tid AND a.faculty_id=fid AND a.subject_id=sid AND a.status=1 AND a.deleted_at IS NULL AND (a.course_id IS NULL OR a.course_id=t.course_id) AND (a.section_id IS NULL OR a.section_id=t.section_id) AND (a.academic_year_id IS NULL OR a.academic_year_id=t.academic_year_id)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Faculty is inactive or not allocated.'; END IF;
 IF rid IS NOT NULL AND cms_tt_room_ok(tid,sid,rid)=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Room capacity, type, subject mapping or campus mismatch.'; END IF;
 IF rid IS NULL AND EXISTS(SELECT 1 FROM subjects WHERE subject_id=sid AND LOWER(subject_type) REGEXP 'lab|practical') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Practical subjects require a mapped laboratory.'; END IF;
 IF EXISTS(SELECT 1 FROM subjects WHERE subject_id=sid AND LOWER(subject_type) NOT REGEXP 'lab|practical') AND qty+(SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=tid AND e.subject_id=sid AND e.day_of_week=dy AND e.status=1 AND e.timetable_entry_id<>eid)>COALESCE((SELECT r.max_theory_daily FROM cms_tt_rules r JOIN sections z ON z.college_id=r.college_id JOIN timetables tt ON tt.section_id=z.section_id WHERE tt.timetable_id=tid),2) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Maximum two theory periods per day.'; END IF;
 IF EXISTS(SELECT 1 FROM timetable_subject_requirements r WHERE r.timetable_id=tid AND r.subject_id=sid AND r.status=1 AND r.periods_per_week<qty+(SELECT COUNT(*) FROM timetable_entries e WHERE e.timetable_id=tid AND e.subject_id=sid AND e.status=1 AND e.timetable_entry_id<>eid)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Weekly subject limit exceeded.'; END IF;
END$$
DELIMITER ;
