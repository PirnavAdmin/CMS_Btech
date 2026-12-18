-- Persist the optional faculty invigilator selected for an exam hall allocation.
SET @has_invigilator_column := (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'exam_hall_allocations'
      AND column_name = 'invigilator_faculty_id'
);
SET @add_invigilator_column := IF(@has_invigilator_column = 0,
    'ALTER TABLE exam_hall_allocations ADD COLUMN invigilator_faculty_id BIGINT NULL AFTER seat_end_number',
    'SELECT 1');
PREPARE add_invigilator_column FROM @add_invigilator_column;
EXECUTE add_invigilator_column;
DEALLOCATE PREPARE add_invigilator_column;

SET @has_invigilator_index := (
    SELECT COUNT(*) FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'exam_hall_allocations'
      AND index_name = 'idx_exam_hall_allocations_invigilator'
);
SET @add_invigilator_index := IF(@has_invigilator_index = 0,
    'ALTER TABLE exam_hall_allocations ADD INDEX idx_exam_hall_allocations_invigilator (invigilator_faculty_id)',
    'SELECT 1');
PREPARE add_invigilator_index FROM @add_invigilator_index;
EXECUTE add_invigilator_index;
DEALLOCATE PREPARE add_invigilator_index;

-- Refresh the tenant read view so API responses include the saved invigilator.
CREATE OR REPLACE VIEW vw_exam_hall_allocation_details AS
SELECT
    eha.exam_hall_allocation_id,
    eha.exam_schedule_id,
    es.exam_id,
    e.college_id,
    e.academic_year_id,
    e.exam_code,
    e.exam_name,
    es.subject_id,
    s.subject_code,
    s.subject_name,
    es.section_id,
    sec.section_code,
    sec.section_name,
    es.exam_date,
    es.start_time,
    es.end_time,
    es.reporting_time,
    eha.classroom_id,
    c.classroom_code,
    c.classroom_name,
    c.capacity AS classroom_capacity,
    eha.allocated_students,
    eha.seat_start_number,
    eha.seat_end_number,
    eha.invigilator_faculty_id,
    f.faculty_name AS invigilator_name,
    eha.status,
    eha.created_at,
    eha.created_by,
    eha.updated_at,
    eha.updated_by
FROM exam_hall_allocations eha
JOIN exam_schedules es ON es.exam_schedule_id = eha.exam_schedule_id
JOIN exams e ON e.exam_id = es.exam_id
JOIN subjects s ON s.subject_id = es.subject_id
LEFT JOIN sections sec ON sec.section_id = es.section_id
JOIN classrooms c ON c.classroom_id = eha.classroom_id
LEFT JOIN faculty f ON f.faculty_id = eha.invigilator_faculty_id
WHERE eha.deleted_at IS NULL
  AND es.deleted_at IS NULL
  AND e.deleted_at IS NULL;
