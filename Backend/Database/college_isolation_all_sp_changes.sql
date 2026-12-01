-- =====================================================================
-- Multi-Tenant College Data Isolation - Stored Procedure Updates
-- Database: cms_btech (MySQL 8.x)
--
-- Includes all stored procedure changes for:
--   1. Student Admissions  : sp_student_admission_list_v2
--   2. Student Promotions  : sp_student_promotion_history_directory
--   3. Student Profiles    : sp_student_profile_get_all
--
-- No tables or schema columns are modified. Safe to re-run (idempotent).
-- =====================================================================

USE cms_btech;

-- ---------------------------------------------------------------------
-- 1. sp_student_admission_list_v2 (adds p_college_id filtering)
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- 2. sp_student_promotion_history_directory (exposes CollegeId & IDs)
-- ---------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_student_promotion_history_directory;

DELIMITER $$
CREATE PROCEDURE sp_student_promotion_history_directory(
    IN p_college_id BIGINT,
    IN p_search VARCHAR(255),
    IN p_status VARCHAR(30),
    IN p_page_number INT,
    IN p_page_size INT
)
BEGIN
    DECLARE v_offset INT DEFAULT 0;
    IF p_page_number IS NULL OR p_page_number < 1 THEN SET p_page_number = 1; END IF;
    IF p_page_size IS NULL OR p_page_size < 1 OR p_page_size > 100 THEN SET p_page_size = 20; END IF;
    SET v_offset = (p_page_number - 1) * p_page_size;

    SELECT
        sp.`promotion_id` AS `PromotionId`,
        sp.`student_id` AS `StudentId`,
        COALESCE(sp.`college_id`, s.`college_id`) AS `CollegeId`,
        s.`student_code` AS `StudentCode`,
        s.`full_name` AS `StudentName`,
        sad.`RollNumber` AS `RollNumber`,
        COALESCE(sa.`RegistrationNo`, sad.`RegistrationNumber`) AS `RegistrationNumber`,
        COALESCE(sa.`AdmissionNo`, sad.`AdmissionNumber`) AS `AdmissionNumber`,
        sp.`from_academic_year_id` AS `FromAcademicYearId`,
        sp.`to_academic_year_id` AS `ToAcademicYearId`,
        fay.`academic_year_name` AS `FromAcademicYearName`,
        tay.`academic_year_name` AS `ToAcademicYearName`,
        sp.`from_course_id` AS `FromCourseId`,
        sp.`to_course_id` AS `ToCourseId`,
        COALESCE(NULLIF(fc.`course_short_name`, ''), fc.`course_name`) AS `FromCourseName`,
        COALESCE(NULLIF(tc.`course_short_name`, ''), tc.`course_name`) AS `ToCourseName`,
        sp.`from_branch_id` AS `FromBranchId`,
        sp.`to_branch_id` AS `ToBranchId`,
        fb.`branch_name` AS `FromBranchName`,
        tb.`branch_name` AS `ToBranchName`,
        sp.`from_semester` AS `FromSemester`,
        sp.`to_semester` AS `ToSemester`,
        sp.`promotion_status` AS `PromotionStatus`,
        sp.`promotion_eligibility` AS `PromotionEligibility`,
        CAST(NULL AS DECIMAL(5,2)) AS `Cgpa`,
        CAST(NULL AS DECIMAL(10,2)) AS `CreditsEarned`,
        CASE WHEN sp.`decision_by` IS NULL THEN 'System' ELSE 'Individual' END AS `PromotionMode`,
        actor.`full_name` AS `PromotedBy`,
        COALESCE(sp.`decision_date`, sp.`created_at`) AS `PromotionDate`,
        sp.`remarks` AS `Remarks`,
        sp.`created_at` AS `CreatedAt`
    FROM `student_promotions` sp
    INNER JOIN `students` s ON s.`student_id` = sp.`student_id`
    LEFT JOIN `studentadmissions` sa ON sa.`AdmissionId` = s.`admission_id`
    LEFT JOIN `student_academic_details` sad
        ON sad.`AcademicId` = (
            SELECT MAX(sad2.`AcademicId`)
            FROM `student_academic_details` sad2
            WHERE sad2.`RegistrationNumber` = sa.`RegistrationNo`
               OR sad2.`AdmissionNumber` = sa.`AdmissionNo`
        )
    LEFT JOIN `users` actor ON actor.`user_id` = COALESCE(sp.`decision_by`, sp.`created_by`)
    LEFT JOIN `academicyears` fay ON fay.`academic_year_id` = sp.`from_academic_year_id`
    LEFT JOIN `academicyears` tay ON tay.`academic_year_id` = sp.`to_academic_year_id`
    LEFT JOIN `courses` fc ON fc.`course_id` = sp.`from_course_id`
    LEFT JOIN `courses` tc ON tc.`course_id` = sp.`to_course_id`
    LEFT JOIN `branches` fb ON fb.`branch_id` = sp.`from_branch_id`
    LEFT JOIN `branches` tb ON tb.`branch_id` = sp.`to_branch_id`
    WHERE sp.`deleted_at` IS NULL
      AND (p_college_id IS NULL OR COALESCE(sp.`college_id`, s.`college_id`) = p_college_id)
      AND (NULLIF(TRIM((p_search COLLATE utf8mb4_unicode_ci)), '') IS NULL
           OR s.`student_code` LIKE CONCAT('%', TRIM((p_search COLLATE utf8mb4_unicode_ci)), '%')
           OR s.`full_name` LIKE CONCAT('%', TRIM((p_search COLLATE utf8mb4_unicode_ci)), '%'))
      AND (NULLIF(TRIM((p_status COLLATE utf8mb4_unicode_ci)), '') IS NULL OR UPPER((p_status COLLATE utf8mb4_unicode_ci)) = 'ALL'
           OR sp.`promotion_status` = UPPER(TRIM((p_status COLLATE utf8mb4_unicode_ci))))
    ORDER BY sp.`created_at` DESC, sp.`promotion_id` DESC
    LIMIT p_page_size OFFSET v_offset;

    SELECT COUNT(*) AS `TotalRecords`
    FROM `student_promotions` sp
    INNER JOIN `students` s ON s.`student_id` = sp.`student_id`
    WHERE sp.`deleted_at` IS NULL
      AND (p_college_id IS NULL OR COALESCE(sp.`college_id`, s.`college_id`) = p_college_id)
      AND (NULLIF(TRIM((p_search COLLATE utf8mb4_unicode_ci)), '') IS NULL
           OR s.`student_code` LIKE CONCAT('%', TRIM((p_search COLLATE utf8mb4_unicode_ci)), '%')
           OR s.`full_name` LIKE CONCAT('%', TRIM((p_search COLLATE utf8mb4_unicode_ci)), '%'))
      AND (NULLIF(TRIM((p_status COLLATE utf8mb4_unicode_ci)), '') IS NULL OR UPPER((p_status COLLATE utf8mb4_unicode_ci)) = 'ALL'
           OR sp.`promotion_status` = UPPER(TRIM((p_status COLLATE utf8mb4_unicode_ci))));
END$$
DELIMITER ;

-- ---------------------------------------------------------------------
-- 3. sp_student_profile_get_all (exposes s.college_id AS CollegeId)
-- ---------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_student_profile_get_all;

DELIMITER $$
CREATE PROCEDURE sp_student_profile_get_all(
    IN p_college_id BIGINT,
    IN p_search VARCHAR(200),
    IN p_department_id BIGINT,
    IN p_course_id BIGINT,
    IN p_branch_id BIGINT,
    IN p_academic_year_id BIGINT,
    IN p_semester INT,
    IN p_section_id BIGINT,
    IN p_status INT
)
BEGIN
    SELECT
        s.student_id AS StudentId,
        s.college_id AS CollegeId,
        s.student_code AS StudentCode,
        s.full_name AS StudentName,
        COALESCE(sp.ProfilePhoto, sa.StudentPhoto, sa.PassportPhoto) AS ProfilePhoto,
        COALESCE(sp.ProfileCompletionPercentage, 0.00) AS ProfileCompletionPercentage,

        sa.RegistrationNo AS RegistrationNumber,
        sa.AdmissionNo AS AdmissionNumber,

        s.course_id AS CourseId,
        c.course_name AS Course,

        s.branch_id AS BranchId,
        b.branch_name AS Branch,

        b.department_id AS DepartmentId,
        d.department_name AS Department,

        s.academic_year_id AS AcademicYearId,
        ay.academic_year_name AS AcademicYear,

        sec.semester AS Semester,
        sec.section_id AS SectionId,
        sec.section_name AS Section,

        s.mobile AS Mobile,
        s.email AS Email,

        CASE
            WHEN sa.AdmissionStatus IS NOT NULL
                THEN sa.AdmissionStatus
            WHEN s.status = 1
                THEN 'Active'
            ELSE 'Inactive'
        END AS Status

    FROM students s

    LEFT JOIN studentadmissions sa
        ON sa.AdmissionId = s.admission_id

    LEFT JOIN student_profiles sp
        ON sp.StudentId = s.student_id
        AND sp.IsDeleted = 0

    LEFT JOIN courses c
        ON c.course_id = s.course_id

    LEFT JOIN branches b
        ON b.branch_id = s.branch_id

    LEFT JOIN departments d
        ON d.department_id = b.department_id

    LEFT JOIN academicyears ay
        ON ay.academic_year_id = s.academic_year_id

    LEFT JOIN student_section_assignments ssa
        ON ssa.student_id = s.student_id
        AND ssa.academic_year_id = s.academic_year_id
        AND ssa.status = 1

    LEFT JOIN sections sec
        ON sec.section_id = ssa.section_id

    WHERE
        (p_college_id = 0 OR s.college_id = p_college_id)
        AND s.deleted_at IS NULL

        AND
        (
            (p_search COLLATE utf8mb4_unicode_ci) IS NULL
            OR TRIM((p_search COLLATE utf8mb4_unicode_ci)) = ''
            OR s.full_name LIKE CONCAT('%', (p_search COLLATE utf8mb4_unicode_ci), '%')
            OR s.student_code LIKE CONCAT('%', (p_search COLLATE utf8mb4_unicode_ci), '%')
            OR s.mobile LIKE CONCAT('%', (p_search COLLATE utf8mb4_unicode_ci), '%')
            OR s.email LIKE CONCAT('%', (p_search COLLATE utf8mb4_unicode_ci), '%')
            OR sa.RegistrationNo LIKE CONCAT('%', (p_search COLLATE utf8mb4_unicode_ci), '%')
            OR sa.AdmissionNo LIKE CONCAT('%', (p_search COLLATE utf8mb4_unicode_ci), '%')
        )

        AND
        (
            p_department_id IS NULL
            OR b.department_id = p_department_id
        )

        AND
        (
            p_course_id IS NULL
            OR s.course_id = p_course_id
        )

        AND
        (
            p_branch_id IS NULL
            OR s.branch_id = p_branch_id
        )

        AND
        (
            p_academic_year_id IS NULL
            OR s.academic_year_id = p_academic_year_id
        )

        AND
        (
            p_semester IS NULL
            OR sec.semester = p_semester
        )

        AND
        (
            p_section_id IS NULL
            OR sec.section_id = p_section_id
        )

        AND
        (
            p_status IS NULL
            OR s.status = p_status
        )

    ORDER BY
        s.student_id DESC;
END$$
DELIMITER ;
