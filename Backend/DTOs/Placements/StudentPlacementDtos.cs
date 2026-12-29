namespace BTech.DTOs.Placements;

public sealed record StudentPlacementOverview(
    IReadOnlyList<StudentPlacementDrive> Drives,
    IReadOnlyList<StudentPlacementApplication> Applications,
    StudentPlacementEligibility Eligibility,
    StudentPlacementStatistics Statistics);

public sealed record StudentPlacementEligibility(bool? Eligible, string Reason);

public sealed record StudentPlacementStatistics(int UpcomingDrives, int AppliedJobs, int ShortlistedCompanies);

public sealed class StudentPlacementDrive
{
    public long DriveId { get; init; }
    public string CompanyName { get; init; } = "";
    public string DriveName { get; init; } = "";
    public string JobTitle { get; init; } = "";
    public string? Location { get; init; }
    public decimal? PackageLpa { get; init; }
    public DateTime DriveDate { get; init; }
    public DateTime? ApplicationDeadline { get; init; }
    public string SelectionRounds { get; init; } = "";
    public string Status { get; init; } = "";
    public bool? Eligible { get; init; }
    public bool CanApply { get; init; }
    public string? ApplyLabel { get; init; }
}

public sealed class StudentPlacementApplication
{
    public long ApplicationId { get; init; }
    public long DriveId { get; init; }
    public long CompanyId { get; init; }
    public string CompanyName { get; init; } = "";
    public string JobTitle { get; init; } = "";
    public string ApplicationStatus { get; init; } = "";
    public DateTime AppliedAt { get; init; }
}

public sealed record StudentPlacementReceipt(long ApplicationId, long DriveId, string ApplicationStatus);
