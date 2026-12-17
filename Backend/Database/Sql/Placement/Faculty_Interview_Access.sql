-- Faculty-scoped placement interviews.
-- The API filters by interviewer_user_id so faculty see only interviews assigned to them.
DROP PROCEDURE IF EXISTS sp_placement_faculty_interviews;

DELIMITER $$
CREATE PROCEDURE sp_placement_faculty_interviews(
    IN p_faculty_user_id BIGINT,
    IN p_college_id BIGINT
)
BEGIN
    SELECT x.interview_id AS InterviewId,
           x.application_id AS ApplicationId,
           x.round_number AS RoundNumber,
           x.round_name AS RoundName,
           x.round_type AS RoundType,
           x.interview_mode AS InterviewMode,
           x.scheduled_at AS ScheduledAt,
           x.completed_at AS CompletedAt,
           x.interviewer_user_id AS InterviewerUserId,
           x.interviewer_name AS InterviewerName,
           x.venue AS Venue,
           x.meeting_url AS MeetingUrl,
           x.score AS Score,
           x.max_score AS MaxScore,
           x.interview_status AS InterviewStatus,
           x.interview_result AS InterviewResult,
           x.feedback AS Feedback,
           x.created_at AS CreatedAt,
           x.created_by AS CreatedBy,
           x.updated_at AS UpdatedAt,
           x.updated_by AS UpdatedBy,
           x.deleted_at AS DeletedAt,
           x.deleted_by AS DeletedBy
    FROM placement_interviews x
    JOIN placement_applications a ON a.application_id=x.application_id
    JOIN placement_drives d ON d.drive_id=a.drive_id
    WHERE d.college_id=p_college_id
      AND x.interviewer_user_id=p_faculty_user_id
      AND x.deleted_at IS NULL
      AND a.deleted_at IS NULL
      AND d.deleted_at IS NULL
    ORDER BY x.scheduled_at,x.interview_id;
END$$
DELIMITER ;
