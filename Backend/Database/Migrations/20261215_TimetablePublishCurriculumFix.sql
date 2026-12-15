-- Fix timetable publish validation for college-owned and shared/global subjects.
-- Deploy to each active tenant database through the tenant schema sync runner.
-- Keeps the existing publish checks; only permits a NULL-college subject when it
-- has an active subject_semesters mapping for this timetable's course/branch/semester.

DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tt_assert_ready$$
CREATE PROCEDURE `sp_tt_assert_ready`(IN tid BIGINT)
BEGIN
 DECLARE finished INT DEFAULT 0; DECLARE eid BIGINT; DECLARE sid BIGINT; DECLARE fid BIGINT; DECLARE rid BIGINT; DECLARE dy VARCHAR(20); DECLARE st TIME; DECLARE en TIME;
 DECLARE cur CURSOR FOR SELECT e.timetable_entry_id,e.subject_id,e.faculty_id,e.classroom_id,e.day_of_week,x.start_time,x.end_time FROM timetable_entries e JOIN timetable_slots x ON x.timetable_slot_id=e.timetable_slot_id WHERE e.timetable_id=tid AND e.status=1;
 DECLARE CONTINUE HANDLER FOR NOT FOUND SET finished=1;
 CALL sp_tt_check_context(tid);
 IF EXISTS(SELECT 1 FROM timetable_subject_requirements r JOIN timetables t ON t.timetable_id=r.timetable_id JOIN sections sec ON sec.section_id=t.section_id WHERE r.timetable_id=tid AND r.status=1 AND NOT EXISTS(SELECT 1 FROM subjects su JOIN subject_semesters m ON m.subject_id=su.subject_id AND m.semester_id=t.semester_id AND m.course_id=t.course_id AND m.branch_id=t.branch_id AND m.status=1 WHERE su.subject_id=r.subject_id AND su.status=1 AND su.deleted_at IS NULL AND (su.college_id=sec.college_id OR su.college_id IS NULL))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid curriculum mapping for timetable requirements.'; END IF;
 OPEN cur;
 check_loop: LOOP
 FETCH cur INTO eid,sid,fid,rid,dy,st,en;
 IF finished=1 THEN LEAVE check_loop; END IF;
 CALL sp_tt_check_entry_patch(tid,eid,sid,fid,rid,dy,1);
 IF cms_tt_consecutive_ok(tid,fid,dy,st,en,1,eid)=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Faculty consecutive period limit exceeded.'; END IF;
 END LOOP;
 CLOSE cur;
 IF EXISTS(SELECT 1 FROM timetable_entries e JOIN timetable_slots x ON x.timetable_slot_id=e.timetable_slot_id JOIN timetable_subject_requirements r ON r.timetable_id=e.timetable_id AND r.subject_id=e.subject_id AND r.status=1 WHERE e.timetable_id=tid AND e.status=1 AND (x.status<>1 OR (r.block_size>1 AND NOT EXISTS(SELECT 1 FROM timetable_entries a JOIN timetable_slots sa ON sa.timetable_slot_id=a.timetable_slot_id JOIN timetable_entries b ON b.timetable_id=a.timetable_id AND b.subject_id=a.subject_id AND b.faculty_id=a.faculty_id AND (b.classroom_id <=> a.classroom_id) AND b.day_of_week=a.day_of_week AND b.status=1 JOIN timetable_slots sb ON sb.timetable_slot_id=b.timetable_slot_id AND sb.slot_number=sa.slot_number+r.block_size-1 WHERE a.timetable_id=tid AND a.subject_id=e.subject_id AND a.faculty_id=e.faculty_id AND (a.classroom_id <=> e.classroom_id) AND a.day_of_week=e.day_of_week AND a.status=1 AND x.slot_number BETWEEN sa.slot_number AND sb.slot_number AND (SELECT COUNT(*) FROM timetable_entries z JOIN timetable_slots sz ON sz.timetable_slot_id=z.timetable_slot_id WHERE z.timetable_id=tid AND z.status=1 AND z.subject_id=e.subject_id AND z.faculty_id=e.faculty_id AND (z.classroom_id <=> e.classroom_id) AND z.day_of_week=e.day_of_week AND sz.slot_number BETWEEN sa.slot_number AND sb.slot_number)=r.block_size AND NOT EXISTS(SELECT 1 FROM timetable_slots u JOIN timetable_slots v ON v.timetable_id=u.timetable_id AND v.slot_number=u.slot_number+1 WHERE u.timetable_id=tid AND u.slot_number>=sa.slot_number AND u.slot_number<sb.slot_number AND u.end_time<>v.start_time))))) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid or incomplete consecutive teaching block.'; END IF;
END$$
DELIMITER ;
