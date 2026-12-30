using BTech.DTOs.AdminGovernance;

namespace BTech.Services;

// Used only when provisioning a new HOD role. Runtime authorization still reads
// the college's saved matrix and individual restrictions.
internal static class HodWorkspacePermissions
{
    internal static readonly string[] RequiredViews =
    [
        "dashboard", "departments", "faculty_directory", "subjects", "student_profiles",
        "examinations", "marks", "materials", "notifications"
    ];

    internal static Dictionary<string, PermissionActionsDto> Defaults()
    {
        var grants = new Dictionary<string, PermissionActionsDto>(StringComparer.OrdinalIgnoreCase);
        foreach (var key in RequiredViews)
            grants[key] = new() { View = true };
        foreach (var key in new[] { "my_profile", "colleges", "academic_years", "courses", "branches",
            "semesters", "sections", "syllabus_management", "timetable", "faculty_payroll", "library", "meetings_events" })
            grants[key] = new() { View = true };
        foreach (var key in new[] { "departments", "faculty_directory", "student_profiles", "student_attendance",
            "examinations", "marks", "materials", "electives", "faculty_attendance", "faculty_leaves" })
            grants[key] = new() { View = true, Create = true, Edit = true };
        return grants;
    }
}
