namespace BTech.Helpers;

/// <summary>
/// Shared SQL expression for classifying faculty and staff into Teaching or Non-Teaching
/// when matching college leave policies, leave balances, and leave requests.
/// </summary>
internal static class FacultyLeaveEmployeeCategory
{
    internal const string CaseSql = @"
        CASE
            WHEN UPPER(COALESCE(f.employment_type, '')) LIKE '%NON%'
              OR LOWER(COALESCE(f.designation, '')) REGEXP '(^|[^a-z])(librarian|assistant librarian|librar[a-z]*|lab assistant|lab technician|system administrator|network administrator|network engineer|accountant|administrative officer|office assistant|junior assistant|attender|store keeper|technical assistant|clerk|warden|security|driver|electrician|plumber|non[[:space:]_-]*teaching)([^a-z]|$)'
              OR EXISTS (
                  SELECT 1
                  FROM user_roles ur_nt
                  JOIN roles r_nt ON r_nt.role_id = ur_nt.role_id
                  WHERE ur_nt.user_id = f.user_id
                    AND ur_nt.status = 1
                    AND ur_nt.removed_at IS NULL
                    AND r_nt.status = 1
                    AND r_nt.deleted_at IS NULL
                    AND UPPER(TRIM(r_nt.role_code)) IN ('LIBRARIAN', 'NON_TEACHING', 'NON_TEACHING_STAFF', 'NONTEACHING', 'STAFF', 'LAB_ASSISTANT', 'ACCOUNTANT')
              )
            THEN 'Non-Teaching'
            ELSE 'Teaching'
        END";
}
