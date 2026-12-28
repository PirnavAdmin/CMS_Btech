-- Fixed classroom allocation for theory periods.
-- Safe for tenant databases; run once per tenant schema.

ALTER TABLE sections ADD INDEX idx_sections_default_room (college_id, room);

UPDATE timetable_entries e
JOIN sections s ON s.section_id = e.section_id
JOIN classrooms c ON c.college_id = s.college_id
  AND LOWER(TRIM(c.classroom_name)) = LOWER(TRIM(s.room))
JOIN subjects su ON su.subject_id = e.subject_id
SET e.classroom_id = c.classroom_id,
    e.classroom = c.classroom_name
WHERE e.status = 1
  AND (su.subject_type IS NULL OR UPPER(su.subject_type) NOT LIKE '%LAB%')
  AND (su.subject_type IS NULL OR UPPER(su.subject_type) NOT LIKE '%PRACTICAL%');


DELIMITER $$
DROP TRIGGER IF EXISTS trg_tt_entry_fixed_theory_room$$

CREATE TRIGGER trg_tt_entry_fixed_theory_room
BEFORE INSERT ON timetable_entries
FOR EACH ROW
BEGIN
    DECLARE v_room_id BIGINT DEFAULT NULL;
    DECLARE v_room_name VARCHAR(100) DEFAULT NULL;
    DECLARE v_subject_type VARCHAR(100) DEFAULT '';

    SELECT COALESCE(subject_type, '') INTO v_subject_type
    FROM subjects
    WHERE subject_id = NEW.subject_id
    LIMIT 1;

    IF UPPER(v_subject_type) NOT LIKE '%LAB%'
       AND UPPER(v_subject_type) NOT LIKE '%PRACTICAL%' THEN
        SELECT c.classroom_id, c.classroom_name
        INTO v_room_id, v_room_name
        FROM sections s
        JOIN classrooms c ON c.college_id = s.college_id
          AND c.status = 1
          AND LOWER(TRIM(c.classroom_name)) = LOWER(TRIM(s.room))
        WHERE s.section_id = NEW.section_id
        LIMIT 1;

        IF v_room_id IS NOT NULL THEN
            SET NEW.classroom_id = v_room_id;
            SET NEW.classroom = v_room_name;
        END IF;
    END IF;
END$$
DELIMITER ;

