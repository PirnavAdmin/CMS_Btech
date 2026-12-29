using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Hod;

public sealed class HodReportCreateDto
{
    [Required, MaxLength(200)] public string Title { get; set; } = string.Empty;
    [Required, MaxLength(50)] public string Category { get; set; } = "Monthly report";
    [Required, MaxLength(20)] public string Priority { get; set; } = "Normal";
    [Required, MaxLength(10000)] public string Details { get; set; } = string.Empty;
    [Range(1, long.MaxValue)] public long? AcademicYearId { get; set; }
    [Range(1, long.MaxValue)] public long DepartmentId { get; set; }
}

public sealed class HodFacultyRequestCreateDto
{
    [Range(1, long.MaxValue)] public long? AcademicYearId { get; set; }
    [Range(1, long.MaxValue)] public long DepartmentId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
    [Required, RegularExpression("^(General|Syllabus coverage|Internal assessment|Teaching plan|Attendance reporting)$")]
    public string Category { get; set; } = "General";
    [Required, MaxLength(200)] public string Topic { get; set; } = string.Empty;
    [Required, MaxLength(10000)] public string Details { get; set; } = string.Empty;
}

public sealed class HodReviewDto
{
    [Required, MaxLength(30)] public string Status { get; set; } = "Reviewed";
    [MaxLength(1000)] public string? Remarks { get; set; }
}

public sealed class HodDashboardDto
{
    public long DepartmentId { get; set; }
    public int FacultyCount { get; set; }
    public int PendingUpdates { get; set; }
    public int OpenReports { get; set; }
    public int OpenRequests { get; set; }
}

public sealed class HodDepartmentDto
{
    public long DepartmentId { get; set; }
    public string DepartmentName { get; set; } = string.Empty;
    public string? DepartmentCode { get; set; }
}

public sealed class HodListQuery
{
    [Range(1,long.MaxValue)] public long DepartmentId { get; set; }
    [Range(1,long.MaxValue)] public long? AcademicYearId { get; set; }
    [Range(1,100000)] public int PageNumber { get; set; } = 1;
    [Range(1,100)] public int PageSize { get; set; } = 50;
    [MaxLength(120)] public string? Search { get; set; }
    [Range(1,long.MaxValue)] public long? StudentId { get; set; }
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
}

public sealed record HodNote([Required, MaxLength(4000)] string Message);
public sealed record HodAdvisingInput([Range(1,long.MaxValue)] long DepartmentId,
    [Range(1,long.MaxValue)] long AcademicYearId, [Range(1,long.MaxValue)] long StudentId,
    [Required, MaxLength(4000)] string Note, [Required] DateOnly? DueDate);

public enum HodList { Reports, AdminReports, Requests, Inbox, AcademicReviews, Snapshot, Students, FollowUps, Attendance, Exams }
public enum HodAction { Respond, Review, Reply, Close }
public sealed record HodActor(long CollegeId, long UserId);
public sealed record HodChange(HodAction Action, long Id, string Message, string Status);
