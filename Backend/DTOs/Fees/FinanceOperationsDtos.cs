using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Fees;

public sealed class FinanceVendorQuery
{
    public string? Search { get; set; }
    public string? Status { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public class FinanceVendorWriteRequest
{
    [Required, StringLength(40)] public string VendorCode { get; set; } = "";
    [Required, StringLength(200)] public string VendorName { get; set; } = "";
    [StringLength(150)] public string? ContactName { get; set; }
    [EmailAddress, StringLength(254)] public string? Email { get; set; }
    [StringLength(40)] public string? Phone { get; set; }
    [StringLength(500)] public string? Address { get; set; }
    [Required, RegularExpression("^(ACTIVE|INACTIVE)$")] public string Status { get; set; } = "ACTIVE";
}

public sealed class FinanceVendorDto : FinanceVendorWriteRequest
{
    public long VendorId { get; set; }
    public long CollegeId { get; set; }
    public long CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public long? UpdatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public sealed class FinanceVendorPageDto
{
    public IReadOnlyList<FinanceVendorDto> Items { get; set; } = Array.Empty<FinanceVendorDto>();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public long TotalCount { get; set; }
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling((double)TotalCount / PageSize);
}

public sealed class ExpenseRequestQuery
{
    public string? Search { get; set; }
    public string? Status { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public class ExpenseDocumentMetadataRequest
{
    [Required, StringLength(150)] public string Label { get; set; } = "";
    [StringLength(80)] public string? DocumentType { get; set; }
    [StringLength(200)] public string? ReferenceCode { get; set; }
}

public sealed class ExpenseRequestCreateRequest
{
    [Required, StringLength(100)] public string Category { get; set; } = "";
    [Required, StringLength(1000)] public string Description { get; set; } = "";
    [Range(typeof(decimal), "0.01", "9999999999.99")] public decimal Amount { get; set; }
    public long? VendorId { get; set; }
    public List<ExpenseDocumentMetadataRequest> SupportingDocuments { get; set; } = new();
}

public sealed class ExpenseDocumentMetadataDto : ExpenseDocumentMetadataRequest
{
    public long DocumentMetadataId { get; set; }
    public DateTime CreatedAt { get; set; }
}

public sealed class ExpenseRequestHistoryDto
{
    public long HistoryId { get; set; }
    public string? FromStatus { get; set; }
    public string ToStatus { get; set; } = "";
    public string Action { get; set; } = "";
    public string? Note { get; set; }
    public long CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
}

public sealed class ExpenseRequestDto
{
    public long ExpenseRequestId { get; set; }
    public long CollegeId { get; set; }
    public string RequestCode { get; set; } = "";
    public string Category { get; set; } = "";
    public string Description { get; set; } = "";
    public decimal Amount { get; set; }
    public long? VendorId { get; set; }
    public string? VendorCode { get; set; }
    public string? VendorName { get; set; }
    public string Status { get; set; } = "";
    public long CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public IReadOnlyList<ExpenseDocumentMetadataDto> SupportingDocuments { get; set; } = Array.Empty<ExpenseDocumentMetadataDto>();
    public IReadOnlyList<ExpenseRequestHistoryDto> History { get; set; } = Array.Empty<ExpenseRequestHistoryDto>();
}

public sealed class ExpenseRequestPageDto
{
    public IReadOnlyList<ExpenseRequestDto> Items { get; set; } = Array.Empty<ExpenseRequestDto>();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public long TotalCount { get; set; }
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling((double)TotalCount / PageSize);
}

public sealed class StaffFinanceRequestQuery
{
    public string? Search { get; set; }
    public string? RequestType { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public sealed class StaffFinanceRequestCreateRequest
{
    [Required, RegularExpression("^(CLAIM|ADVANCE)$")] public string RequestType { get; set; } = "CLAIM";
    [Required, StringLength(100)] public string Category { get; set; } = "";
    [Required, StringLength(1000)] public string Description { get; set; } = "";
    [Range(typeof(decimal), "0.01", "9999999999.99")] public decimal Amount { get; set; }
    public List<ExpenseDocumentMetadataRequest> SupportingDocuments { get; set; } = new();
}

public sealed class StaffFinanceRequestHistoryDto
{
    public long HistoryId { get; set; }
    public string? FromStatus { get; set; }
    public string ToStatus { get; set; } = "";
    public string Action { get; set; } = "";
    public long CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
}

public sealed class StaffFinanceRequestDto
{
    public long RequestId { get; set; }
    public long CollegeId { get; set; }
    public long EmployeeProfileId { get; set; }
    public long RequesterUserId { get; set; }
    public string RequesterName { get; set; } = "";
    public string RequesterEmployeeId { get; set; } = "";
    public string RequestType { get; set; } = "";
    public string RequestCode { get; set; } = "";
    public string Category { get; set; } = "";
    public string Description { get; set; } = "";
    public decimal Amount { get; set; }
    public string Status { get; set; } = "";
    public long CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public IReadOnlyList<ExpenseDocumentMetadataDto> SupportingDocuments { get; set; } = Array.Empty<ExpenseDocumentMetadataDto>();
    public IReadOnlyList<StaffFinanceRequestHistoryDto> History { get; set; } = Array.Empty<StaffFinanceRequestHistoryDto>();
}

public sealed class StaffFinanceRequestPageDto
{
    public IReadOnlyList<StaffFinanceRequestDto> Items { get; set; } = Array.Empty<StaffFinanceRequestDto>();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public long TotalCount { get; set; }
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling((double)TotalCount / PageSize);
}
