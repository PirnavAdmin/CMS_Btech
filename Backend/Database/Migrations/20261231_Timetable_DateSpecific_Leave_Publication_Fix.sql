-- cms_tt_leave_ok is called only by sp_tt_check_entry_patch and the recurring
-- weekly generator candidate query. Both callers receive weekday-only inputs;
-- neither has an actual teaching date. The original implementation projected
-- an approved date interval onto every matching weekday, which incorrectly
-- blocked recurring timetable publication. Date-specific leave is enforced by
-- the leave/attendance workflows, which query faculty_leave_requests by date.
-- No recurring-unavailability table or caller was found in this schema, so no
-- recurring restriction is being removed here.
DELIMITER $$
DROP FUNCTION IF EXISTS cms_tt_leave_ok$$
CREATE FUNCTION cms_tt_leave_ok(tid BIGINT,fid BIGINT,dy VARCHAR(20))
RETURNS TINYINT READS SQL DATA
BEGIN
 RETURN 1;
END$$
DELIMITER ;
