using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Fees;

public sealed class FeeReimbursementUploadRowDto
{
    public int RowNumber { get; set; }
    public string StudentName { get; set; } = "";
    public string HallTicketNo { get; set; } = "";
    public string EntranceExam { get; set; } = "";
    public string AcademicYear { get; set; } = "";
    public decimal UploadedTuitionFee { get; set; }
    public decimal ApprovedReimbursementAmount { get; set; }
    public string? ReimbursementReferenceNo { get; set; }
    public string VerificationStatus { get; set; } = "PENDING";
    public long? ResolvedAcademicYearId { get; set; }
    public decimal? MatchedPlanTuitionFee { get; set; }
    public bool? TuitionMatchesApprovedPlan { get; set; }
    public string? PlanNote { get; set; }
    public bool IsValid { get; set; }
    public bool IsDuplicate { get; set; }
    public string Status { get; set; } = "VALID"; // VALID | DUPLICATE | ERROR
    public List<string> Errors { get; set; } = new();
}

public sealed class FeeReimbursementPreviewResponseDto
{
    public long CollegeId { get; set; }
    public string FileName { get; set; } = "";
    public string FileFormat { get; set; } = "";
    public int TotalRows { get; set; }
    public int ValidRows { get; set; }
    public int DuplicateRows { get; set; }
    public int ErrorRows { get; set; }
    public IReadOnlyList<FeeReimbursementUploadRowDto> Rows { get; set; } = Array.Empty<FeeReimbursementUploadRowDto>();
}

public sealed class FeeReimbursementCommitResponseDto
{
    public long CollegeId { get; set; }
    public string FileName { get; set; } = "";
    public string FileFormat { get; set; } = "";
    public int TotalRows { get; set; }
    public int SavedRows { get; set; }
    public int DuplicateRows { get; set; }
    public int ErrorRows { get; set; }
    public string Message { get; set; } = "";
}

public sealed class FeeReimbursementRecordDto
{
    public long ReimbursementId { get; set; }
    public long CollegeId { get; set; }
    public long AcademicYearId { get; set; }
    public string AcademicYearName { get; set; } = "";
    public string StudentName { get; set; } = "";
    public string HallTicketNo { get; set; } = "";
    public string EntranceExam { get; set; } = "";
    public decimal UploadedTuitionFee { get; set; }
    public decimal ApprovedReimbursementAmount { get; set; }
    public string? ReimbursementReferenceNo { get; set; }
    public string VerificationStatus { get; set; } = "PENDING";
    public long? AdmissionId { get; set; }
    public long? StudentId { get; set; }
    public long? FeeStructureId { get; set; }
    public decimal? PlanTotalFee { get; set; }
    public decimal? PlanTuitionFee { get; set; }
    public bool? TuitionFeeMatchesPlan { get; set; }
    public decimal GovernmentReceivedAmount { get; set; }
    public decimal PendingGovernmentReimbursement { get; set; }
    public string? GovernmentReceiptRef { get; set; }
    public DateTime? GovernmentReceiptDate { get; set; }
    public string? Remarks { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public sealed class FeeReimbursementFilterQuery
{
    public long? CollegeId { get; set; }
    public long? AcademicYearId { get; set; }
    public string? VerificationStatus { get; set; }
    public string? EntranceExam { get; set; }
    public string? Search { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public sealed class UpdateReimbursementStatusRequest
{
    public long? CollegeId { get; set; }
    [Required, StringLength(30)] public string VerificationStatus { get; set; } = "VERIFIED";
    [Range(0, double.MaxValue)] public decimal? ApprovedReimbursementAmount { get; set; }
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class RecordGovernmentReceiptRequest
{
    public long? CollegeId { get; set; }
    [Range(0.01, double.MaxValue)] public decimal ReceivedAmount { get; set; }
    [Required, StringLength(150)] public string ReceiptReference { get; set; } = "";
    public DateTime? ReceiptDate { get; set; }
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class FeeReimbursementLookupResultDto
{
    public bool Matched { get; set; }
    public bool MigrationPending { get; set; }
    public long CollegeId { get; set; }
    public long? AcademicYearId { get; set; }
    public string? AcademicYearName { get; set; }
    public FeeReimbursementRecordDto? Reimbursement { get; set; }
    public long? FeePlanId { get; set; }
    public string? FeePlanName { get; set; }
    public decimal PlanTotalFee { get; set; }
    public decimal PlanTuitionFee { get; set; }
    public bool TuitionFeeMatchesPlan { get; set; } = true;
    public string? PlanValidationWarning { get; set; }
    public decimal ApprovedReimbursement { get; set; }
    public decimal StudentFundedFee { get; set; }
    public decimal GovernmentReceivedAmount { get; set; }
    public decimal PendingGovernmentReimbursement { get; set; }
    public string VerificationNotice { get; set; } = "";
    public IReadOnlyList<AcademicFeeComponent> Components { get; set; } = Array.Empty<AcademicFeeComponent>();
}

public sealed class StudentFeeReimbursementSummaryDto
{
    public long StudentId { get; set; }
    public long? AdmissionId { get; set; }
    public string? StudentCode { get; set; }
    public string? AdmissionNo { get; set; }
    public string? HallTicketNo { get; set; }
    public string? EntranceExam { get; set; }
    public long? ReimbursementId { get; set; }
    public string? ReimbursementReferenceNo { get; set; }
    public string? VerificationStatus { get; set; }
    public decimal? TotalAssignedFee { get; set; }
    public decimal ApprovedReimbursement { get; set; }
    public decimal? StudentFundedFee { get; set; }
    public decimal StudentPaymentsReceived { get; set; }
    public decimal? StudentOutstandingBalance { get; set; }
    public decimal GovernmentReimbursementReceived { get; set; }
    public decimal PendingGovernmentReimbursement { get; set; }
    public string PaymentStatus { get; set; } = "Pending";
}
