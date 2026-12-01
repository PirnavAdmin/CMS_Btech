USE cms_btech;

DROP PROCEDURE IF EXISTS sp_student_admission_list_v2;

DELIMITER $$
CREATE PROCEDURE sp_student_admission_list_v2(
    IN p_search VARCHAR(255), 
    IN p_admission_status VARCHAR(50), 
    IN p_page_number INT, 
    IN p_page_size INT, 
    IN p_course_id BIGINT, 
    IN p_department_id BIGINT, 
    IN p_branch_id BIGINT, 
    IN p_semester_id BIGINT, 
    IN p_academic_year_id BIGINT,
    IN p_college_id BIGINT
)
BEGIN
    DECLARE v_offset INT;
    IF p_page_size = 0 THEN 
        SET p_page_size = 2147483647; 
        SET p_page_number = 1; 
    END IF;
    SET v_offset = (p_page_number - 1) * p_page_size;

    SELECT 
        v.*,
        COUNT(*) OVER() AS TotalRecords 
    FROM vw_cms_admission_directory v 
    WHERE IsDeleted = 0 
      AND (p_college_id IS NULL OR p_college_id = 0 OR COALESCE(v.AdmissionCollegeId, v.AcademicCollegeId) = p_college_id)
      AND (NULLIF(TRIM((p_search COLLATE utf8mb4_unicode_ci)), '') IS NULL 
           OR CONCAT_WS(' ', RegistrationNo, ApplicationNo, AdmissionNo, FirstName, LastName, StudentEmail, MobileNumber) 
           LIKE CONCAT('%', TRIM((p_search COLLATE utf8mb4_unicode_ci)), '%'))
      AND (NULLIF(TRIM((p_admission_status COLLATE utf8mb4_unicode_ci)), '') IS NULL 
           OR REPLACE(UPPER(AdmissionStatus), ' ', '_') = REPLACE(UPPER((p_admission_status COLLATE utf8mb4_unicode_ci)), ' ', '_'))
      AND (p_course_id IS NULL OR AdmissionCourseId = p_course_id)
      AND (p_department_id IS NULL OR AdmissionDepartmentId = p_department_id)
      AND (p_branch_id IS NULL OR AdmissionBranchId = p_branch_id)
      AND (p_semester_id IS NULL OR SemesterId = p_semester_id)
      AND (p_academic_year_id IS NULL OR AcademicYearId = p_academic_year_id)
    ORDER BY CreatedAt DESC, AdmissionId DESC 
    LIMIT p_page_size OFFSET v_offset;
END$$
DELIMITER ;
