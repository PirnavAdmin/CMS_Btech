using BTech.DTOs.Faculty;
using BTech.DTOs.TimetableManagement;

namespace BTech.DTOs.Hod;

public sealed class HodWorkspaceQuery
{
    public long DepartmentId { get; set; }
    public long? AcademicYearId { get; set; }
    public long? SemesterId { get; set; }
    public long? SectionId { get; set; }
    public string? DayOfWeek { get; set; }
}

public sealed class HodWorkspaceResponse
{
    public long DepartmentId { get; set; }
    public FacultyListResponseDto Faculty { get; set; } = new();
    public IReadOnlyList<TimetableViewRowDto> Timetable { get; set; } = [];
}
