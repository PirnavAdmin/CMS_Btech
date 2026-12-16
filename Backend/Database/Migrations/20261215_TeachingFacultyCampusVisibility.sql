-- Make college-wide meetings visible to Teaching Faculty.
-- Targeted meetings remain restricted to their participant rows.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_meetings$$
CREATE PROCEDURE sp_tf_self_meetings(IN p_user BIGINT, IN p_college BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    CALL sp_tf_self_owner(p_user, p_college, v_faculty);

    SELECT m.meeting_id AS id,
           m.title,
           m.meeting_type AS type,
           m.description,
           DATE_FORMAT(m.meeting_date, '%Y-%m-%d') AS date,
           TIME_FORMAT(m.start_time, '%H:%i') AS startTime,
           TIME_FORMAT(m.end_time, '%H:%i') AS endTime,
           m.venue,
           m.status,
           p.invitation_status AS invitationStatus
    FROM meetings m
    LEFT JOIN meeting_participants p
      ON p.meeting_id = m.meeting_id
     AND p.user_id = p_user
    WHERE m.college_id = p_college
      AND m.deleted_at IS NULL
      AND m.status <> 'CANCELLED'
      AND (
          p.user_id IS NOT NULL
          OR NOT EXISTS (
              SELECT 1 FROM meeting_participants all_participants
              WHERE all_participants.meeting_id = m.meeting_id
          )
      )
    ORDER BY m.meeting_date DESC, m.start_time;
END$$
DELIMITER ;

-- The placement visibility procedure is also included in the previous
-- 20261211_TeachingFacultyPlacementVisibility migration. Re-run that
-- migration if the live database still has the old faculty-only procedure.
