using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Fees;

public sealed class RefundRequestLimitDto
{
    public long PaymentId { get; set; }
    public decimal OriginalPaymentAmount { get; set; }
    public decimal OpenRequestedAmount { get; set; }
    public decimal RemainingRequestAmount => Math.Max(0m, OriginalPaymentAmount - OpenRequestedAmount);
}

public sealed class FeeRefundRequestQuery
{
    public string? Status { get; set; }
    public long? PaymentId { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public sealed class FeeRefundRequestCreateRequest
{
    [Range(1, long.MaxValue)] public long PaymentId { get; set; }
    [Range(typeof(decimal), "0.01", "9999999999.99")] public decimal RequestedAmount { get; set; }
    [Required, StringLength(500)] public string Reason { get; set; } = "";
}

public class FeeRefundRequestDto
{
    public long RefundRequestId { get; set; }
    public string RefundRequestCode { get; set; } = "";
    public long CollegeId { get; set; }
    public long PaymentId { get; set; }
    public string PaymentCode { get; set; } = "";
    public long StudentId { get; set; }
    public string StudentCode { get; set; } = "";
    public string StudentName { get; set; } = "";
    public decimal OriginalPaymentAmount { get; set; }
    public decimal RequestedAmount { get; set; }
    public string Reason { get; set; } = "";
    public string Status { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public long CreatedBy { get; set; }
}

public sealed class FeeRefundRequestHistoryDto
{
    public long RefundRequestHistoryId { get; set; }
    public string? FromStatus { get; set; }
    public string ToStatus { get; set; } = "";
    public string Action { get; set; } = "";
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
    public long CreatedBy { get; set; }
}

public sealed class FeeRefundRequestDetailsDto : FeeRefundRequestDto
{
    public IReadOnlyList<FeeRefundRequestHistoryDto> History { get; set; } = Array.Empty<FeeRefundRequestHistoryDto>();
}
