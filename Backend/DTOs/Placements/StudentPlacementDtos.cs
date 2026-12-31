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
    public bool IsPast { get; init; }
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
    public string? Remarks { get; init; }
    public List<StudentInterviewSummary> Interviews { get; } = new();
    public StudentOfferSummary? Selection { get; set; }
}

public sealed class StudentInterviewSummary
{
    public long ApplicationId { get; init; }
    public long InterviewId { get; init; }
    public string RoundName { get; init; } = "";
    public DateTime ScheduledAt { get; init; }
    public string InterviewMode { get; init; } = "";
    public string InterviewStatus { get; init; } = "";
    public string? Venue { get; init; }
    public string? MeetingUrl { get; init; }
}

public sealed class StudentOfferSummary
{
    public long SelectionId { get; init; }
    public long ApplicationId { get; init; }
    public string SelectionStatus { get; init; } = "";
    public string OfferStatus { get; init; } = "";
    public string? OfferedJobTitle { get; init; }
    public decimal? OfferedCtc { get; init; }
    public string? CurrencyCode { get; init; }
    public string? JobLocation { get; init; }
    public DateTime? ExpectedJoiningDate { get; init; }
    public DateTime? OfferExpiresAt { get; init; }
    public string? OfferLetterPath { get; init; }
    public string? Remarks { get; init; }
}

public sealed record StudentPlacementReceipt(long ApplicationId, long DriveId, string ApplicationStatus);

public sealed class StudentOfferResponseRequest
{
    public string OfferStatus { get; set; } = "";
}

public sealed class StudentWithdrawApplicationRequest
{
    public string? Reason { get; set; }
}
