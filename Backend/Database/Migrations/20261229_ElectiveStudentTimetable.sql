DELIMITER $$
DROP PROCEDURE IF EXISTS sp_tt_view_student$$
CREATE PROCEDURE sp_tt_view_student(IN p_student_id BIGINT,IN p_academic_year_id BIGINT,IN p_date DATE,IN p_college_id BIGINT,IN p_is_super_admin TINYINT)
BEGIN
 SELECT t.timetable_id AS TimetableId,e.timetable_entry_id AS TimetableEntryId,t.academic_year_id AS AcademicYearId,ay.academic_year_name AS AcademicYearName,
        t.course_id AS CourseId,c.course_name AS CourseName,t.branch_id AS BranchId,b.branch_name AS BranchName,t.semester_id AS SemesterId,sem.semester_name AS SemesterName,
        e.section_id AS SectionId,s.capacity AS SectionCapacity,s.section_code AS SectionCode,s.section_name AS SectionName,
        e.subject_id AS SubjectId,su.subject_code AS SubjectCode,su.subject_name AS SubjectName,e.faculty_id AS FacultyId,f.faculty_code AS FacultyCode,f.faculty_name AS FacultyName,
        e.classroom_id AS ClassroomId,cr.classroom_code AS ClassroomCode,cr.classroom_name AS ClassroomName,e.day_of_week AS DayOfWeek,
        e.timetable_slot_id AS TimetableSlotId,ts.slot_number AS SlotNumber,ts.slot_name AS SlotName,ts.start_time AS StartTime,ts.end_time AS EndTime,e.entry_type AS EntryType
 FROM (
   SELECT student_id,section_id,academic_year_id,0 AS elective FROM student_sections
   WHERE student_id=p_student_id AND is_active=1
   UNION ALL
   SELECT student_id,section_id,academic_year_id,1 FROM student_section_assignments
   WHERE student_id=p_student_id AND status=1 AND removed_at IS NULL
 ) ss JOIN sections s ON s.section_id=ss.section_id
 JOIN timetable_entries e ON e.section_id=s.section_id AND e.status=1 JOIN timetables t ON t.timetable_id=e.timetable_id
 JOIN academicyears ay ON ay.academic_year_id=t.academic_year_id LEFT JOIN courses c ON c.course_id=t.course_id
 LEFT JOIN branches b ON b.branch_id=t.branch_id JOIN semesters sem ON sem.semester_id=t.semester_id
 JOIN subjects su ON su.subject_id=e.subject_id JOIN faculty f ON f.faculty_id=e.faculty_id
 JOIN timetable_slots ts ON ts.timetable_slot_id=e.timetable_slot_id LEFT JOIN classrooms cr ON cr.classroom_id=e.classroom_id
 WHERE (ss.elective=0 AND UPPER(TRIM(COALESCE(su.elective_type,'')))<>'ELECTIVE'
   OR ss.elective=1 AND UPPER(TRIM(su.elective_type))='ELECTIVE'
      AND t.academic_year_id=ss.academic_year_id AND t.is_published=1 AND t.status='PUBLISHED'
      AND EXISTS (SELECT 1 FROM vw_elective_live_seats seat WHERE seat.college_id=s.college_id
          AND seat.student_id=ss.student_id AND seat.subject_id=e.subject_id
          AND seat.academic_year_id=t.academic_year_id AND seat.semester_id=t.semester_id))
   AND ss.student_id=p_student_id AND (p_academic_year_id IS NULL OR ss.academic_year_id=p_academic_year_id)
   AND (p_date IS NULL OR e.day_of_week=UPPER(DAYNAME(p_date))) AND (p_is_super_admin=1 OR s.college_id=p_college_id)
 ORDER BY FIELD(e.day_of_week,'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'),ts.slot_number;
END$$
DELIMITER ;
