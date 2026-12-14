-- Expose active college placement drives to faculty in the same college/year.
-- Previously the self-service list only returned drives whose coordinator_user_id
-- matched the signed-in faculty account, hiding drives created by admins/placement staff.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tf_self_placements$$
CREATE PROCEDURE sp_tf_self_placements(IN p_user BIGINT, IN p_college BIGINT, IN p_campus BIGINT, IN p_year BIGINT)
SQL SECURITY INVOKER
BEGIN
    DECLARE v_faculty BIGINT;
    DECLARE v_year BIGINT;
    CALL sp_tf_self_scope(p_user, p_college, p_campus, p_year, v_faculty, v_year);

    SELECT d.drive_id AS id,
           d.drive_name AS driveName,
           d.job_title AS jobTitle,
           d.drive_start_at AS driveStartAt,
           d.drive_end_at AS driveEndAt,
           d.venue,
           d.drive_status AS status,
           d.company_id AS companyId
    FROM placement_drives d
    WHERE d.college_id = p_college
      AND d.academic_year_id = v_year
      AND d.deleted_at IS NULL
    ORDER BY d.drive_start_at DESC;
END$$
DELIMITER ;
