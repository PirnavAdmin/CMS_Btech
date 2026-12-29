using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Fees;

public sealed class ManagementQuotaSeatQuery
{
    public long? AcademicYearId { get; set; }
    public long? DepartmentId { get; set; }
    public long? CourseId { get; set; }
    public long? BranchId { get; set; }
}

public sealed class UpdateManagementQuotaConfigRequest
{
    public long? CollegeId { get; set; }

    [Range(1, long.MaxValue)]
    public long DepartmentId { get; set; }

    public long? CourseId { get; set; }
    public long? BranchId { get; set; }
    public long? AcademicYearId { get; set; }

    [Range(0, 100000)]
    public int? IntakeCapacity { get; set; }

    [Range(0, 100)]
    public decimal? ManagementQuotaPercentage { get; set; }
}

public sealed class UpdateMultiQuotaMatrixRequest
{
    public long? CollegeId { get; set; }

    [Range(1, long.MaxValue)]
    public long DepartmentId { get; set; }

    public long? CourseId { get; set; }
    public long? BranchId { get; set; }
    public long? AcademicYearId { get; set; }

    [Required]
    public List<QuotaPercentageEntryRequest> Quotas { get; set; } = new();
}

public sealed class QuotaPercentageEntryRequest
{
    [Required]
    [MaxLength(50)]
    public string QuotaCode { get; set; } = "";

    [MaxLength(100)]
    public string? QuotaLabel { get; set; }

    [Range(0, 100)]
    public decimal QuotaPercentage { get; set; }

    public int? DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class QuotaCategoryDefinitionDto
{
    public string QuotaCode { get; set; } = "";
    public string QuotaLabel { get; set; } = "";
    public int DisplayOrder { get; set; }
    public bool IsStandard { get; set; }
}

public sealed class SeatMatrixWarningDto
{
    public string Severity { get; set; } = "warning";
    public string Code { get; set; } = "";
    public string ScopeType { get; set; } = "SUMMARY";
    public long? DepartmentId { get; set; }
    public long? CourseId { get; set; }
    public long? BranchId { get; set; }
    public string? QuotaCode { get; set; }
    public string Message { get; set; } = "";
}

public sealed class QuotaCategoryAllocationDto
{
    public string QuotaCode { get; set; } = "";
    public string QuotaLabel { get; set; } = "";
    public int DisplayOrder { get; set; }
    public bool IsStandard { get; set; }
    public bool IsUnspecified { get; set; }
    public decimal? QuotaPercentage { get; set; }
    public bool IsConfigured { get; set; }
    public int ConfiguredScopeCount { get; set; }
    public int AllocatedSeats { get; set; }
    public int FilledSeats { get; set; }
    public int AvailableSeats { get; set; }
    public int OverFilledSeats { get; set; }
    public decimal FilledPercentage { get; set; }
    public decimal RemainingPercentage { get; set; }
}

public sealed class ManagementQuotaDashboardDto
{
    public long CollegeId { get; set; }
    public long? AcademicYearId { get; set; }
    public string? AcademicYearName { get; set; }
    public string SeatRoundingMethod { get; set; } = "FLOOR";
    public string SeatRoundingDescription { get; set; } = "";
    public List<QuotaCategoryDefinitionDto> QuotaCatalog { get; set; } = new();
    public ManagementQuotaSummaryDto Summary { get; set; } = new();
    public List<DepartmentManagementQuotaDto> Departments { get; set; } = new();
    public List<SeatMatrixWarningDto> Warnings { get; set; } = new();
}

public sealed class ManagementQuotaSummaryDto
{
    public int TotalDepartments { get; set; }
    public int ConfiguredDepartments { get; set; }
    public int CompleteIntakeDepartments { get; set; }
    public int PartialIntakeDepartments { get; set; }
    public int MissingIntakeDepartments { get; set; }
    public int NoBranchDepartments { get; set; }
    public int IncompleteIntakeDepartments { get; set; }
    public int TotalBranches { get; set; }
    public int BranchesWithIntakeCount { get; set; }
    public int MissingIntakeBranchCount { get; set; }
    public bool IsIntakeComplete { get; set; }

    // Total confirmed sanctioned intake across branches where branches.intake_capacity IS NOT NULL.
    public int TotalIntake { get; set; }

    // Legacy Management-specific summary fields (preserved for compatibility).
    public decimal? ManagementQuotaPercentage { get; set; }
    public int TotalManagementSeats { get; set; }
    public int FilledManagementSeats { get; set; }
    public int AvailableManagementSeats { get; set; }
    public decimal FilledPercentage { get; set; }
    public decimal RemainingPercentage { get; set; }
    public int OverFilledSeats { get; set; }

    // Multi-quota college totals.
    public int TotalAllocatedSeats { get; set; }
    public int TotalFilledQuotaSeats { get; set; }
    public int TotalAvailableQuotaSeats { get; set; }
    public int TotalOverFilledQuotaSeats { get; set; }
    public int TotalApprovedEnrolledStudents { get; set; }
    public int UnspecifiedQuotaStudents { get; set; }
    public decimal? OverallAllocatedPercentage { get; set; }
    public decimal OverallFilledPercentage { get; set; }
    public decimal OverallRemainingPercentage { get; set; }

    public bool HasPartialIntake { get; set; }
    public bool HasUnconfiguredQuota { get; set; }
    public bool HasOverfilledQuota { get; set; }
    public bool HasUnspecifiedAdmissions { get; set; }

    public List<QuotaCategoryAllocationDto> QuotaTotals { get; set; } = new();
    public List<SeatMatrixWarningDto> Warnings { get; set; } = new();
}

public sealed class DepartmentManagementQuotaDto
{
    public long DepartmentId { get; set; }
    public string DepartmentCode { get; set; } = "";
    public string DepartmentName { get; set; } = "";
    public int BranchCount { get; set; }
    public int BranchesWithIntakeCount { get; set; }
    public int MissingIntakeBranchCount { get; set; }
    public List<string> MissingIntakeBranches { get; set; } = new();
    public string IntakeStatus { get; set; } = "NOT_CONFIGURED";
    public int TotalIntake { get; set; }
    public decimal? ManagementQuotaPercentage { get; set; }
    public decimal? ConfiguredQuotaTotalPercentage { get; set; }
    public string ConfigurationScopeType { get; set; } = "UNCONFIGURED";
    public bool IsQuotaConfigured { get; set; }
    public bool IsIntakeConfigured { get; set; }
    public bool IsIntakeComplete { get; set; }
    public bool IsIntakePartiallyConfigured { get; set; }

    // Legacy Management-specific fields.
    public int TotalManagementSeats { get; set; }
    public int FilledManagementSeats { get; set; }
    public int AvailableManagementSeats { get; set; }
    public decimal FilledPercentage { get; set; }
    public decimal RemainingPercentage { get; set; }
    public int OverFilledSeats { get; set; }

    // Multi-quota aggregates.
    public int TotalAllocatedSeats { get; set; }
    public int TotalAvailableSeats { get; set; }
    public int TotalOverFilledSeats { get; set; }
    public int TotalApprovedEnrolledStudents { get; set; }
    public int UnspecifiedQuotaStudents { get; set; }
    public List<QuotaCategoryAllocationDto> Quotas { get; set; } = new();
    public List<BranchQuotaMatrixDto> Branches { get; set; } = new();
    public List<SeatMatrixWarningDto> Warnings { get; set; } = new();
}

public sealed class BranchQuotaMatrixDto
{
    public long BranchId { get; set; }
    public long DepartmentId { get; set; }
    public long CourseId { get; set; }
    public string BranchCode { get; set; } = "";
    public string BranchName { get; set; } = "";
    public string? ShortName { get; set; }
    public string CourseCode { get; set; } = "";
    public string CourseName { get; set; } = "";
    public string? CourseType { get; set; }
    public int? IntakeCapacity { get; set; }
    public bool IsIntakeConfigured { get; set; }
    public string IntakeStatus { get; set; } = "MISSING";
    public string ResolvedConfigScope { get; set; } = "UNCONFIGURED";
    public bool IsQuotaConfigured { get; set; }
    public decimal? ConfiguredQuotaTotalPercentage { get; set; }
    public decimal? ManagementQuotaPercentage { get; set; }
    public int TotalManagementSeats { get; set; }
    public int FilledManagementSeats { get; set; }
    public int AvailableManagementSeats { get; set; }
    public decimal FilledPercentage { get; set; }
    public decimal RemainingPercentage { get; set; }
    public int OverFilledSeats { get; set; }
    public int TotalAllocatedSeats { get; set; }
    public int TotalFilledSeats { get; set; }
    public int TotalAvailableSeats { get; set; }
    public int TotalOverFilledSeats { get; set; }
    public int TotalApprovedEnrolledStudents { get; set; }
    public int UnspecifiedQuotaStudents { get; set; }
    public List<QuotaCategoryAllocationDto> Quotas { get; set; } = new();
    public List<SeatMatrixWarningDto> Warnings { get; set; } = new();
}
