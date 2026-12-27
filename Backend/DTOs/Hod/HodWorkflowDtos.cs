using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Hod;

public sealed class HodReportCreateDto
{
    [Required, MaxLength(200)] public string Title { get; set; } = string.Empty;
    [Required, MaxLength(50)] public string Category { get; set; } = "Monthly report";
    [Required, MaxLength(20)] public string Priority { get; set; } = "Normal";
    [Required, MaxLength(10000)] public string Details { get; set; } = string.Empty;
    [Range(1, long.MaxValue)] public long DepartmentId { get; set; }
}

public sealed class HodFacultyRequestCreateDto
{
    [Range(1, long.MaxValue)] public long DepartmentId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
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
