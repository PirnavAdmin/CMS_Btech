namespace BTech.Announcements;

public sealed class SaveAnnouncementRequest
{
    public long? CollegeId { get; set; }
    public long? AcademicYearId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Message { get; set; }
    public string? Category { get; set; }
    public string? Priority { get; set; }
    public bool IsImportant { get; set; }
    public bool IsHoliday { get; set; }
    public DateTime? HolidayDate { get; set; }
    public DateTime? HolidayEndDate { get; set; }
    public string? TargetAudience { get; set; }
    public long? CourseId { get; set; }
    public long? BranchId { get; set; }
    public long? SemesterId { get; set; }
    public long? DepartmentId { get; set; }
    public string? ReferenceNo { get; set; }
    public long? ExamScheduleId { get; set; }
    public DateTime? PublishedOn { get; set; }
    public DateTime? ValidTill { get; set; }
    public string? Status { get; set; }
    public bool RemovePdf { get; set; }
}

public sealed class AnnouncementStatusRequest
{
    public long? CollegeId { get; set; }
    public string Status { get; set; } = string.Empty;
}

public sealed class AnnouncementApiException(int statusCode, string code, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
    public string Code { get; } = code;
}
