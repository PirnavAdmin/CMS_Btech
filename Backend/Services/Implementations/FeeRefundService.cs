using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services.Implementations;

public sealed class FeeRefundService(IFeeRefundRepository repository, ILogger<FeeRefundService> logger) : IFeeRefundService
{
    public Task<RefundRequestLimitDto?> LimitAsync(long paymentId, long collegeId)
    {
        FeeRefundRules.ValidateQuery(new FeeRefundRequestQuery { PaymentId = paymentId }, collegeId);
        return repository.LimitAsync(paymentId, collegeId);
    }

    public Task<PagedResult<FeeRefundRequestDto>> ListAsync(FeeRefundRequestQuery query, long collegeId)
    {
        FeeRefundRules.ValidateQuery(query, collegeId);
        query.Status = string.IsNullOrWhiteSpace(query.Status) ? null : query.Status.Trim().ToUpperInvariant();
        query.Page = Math.Max(1, query.Page);
        query.PageSize = Math.Clamp(query.PageSize, 1, 100);
        return repository.ListAsync(query, collegeId);
    }

    public Task<FeeRefundRequestDetailsDto?> GetAsync(long refundRequestId, long collegeId)
    {
        FeeRefundRules.ValidateScope(refundRequestId, collegeId);
        return repository.GetAsync(refundRequestId, collegeId);
    }

    public async Task<FeeRefundRequestDto> CreateAsync(FeeRefundRequestCreateRequest request, long actorId, long collegeId)
    {
        FeeRefundRules.ValidateCreate(request, actorId, collegeId);
        request.Reason = request.Reason.Trim();
        try
        {
            return await repository.CreateAsync(request, actorId, collegeId);
        }
        catch (ArgumentException) { throw; }
        catch (Exception ex)
        {
            logger.LogError(ex, "Fee refund request creation failed. PaymentId={PaymentId}, CollegeId={CollegeId}, ActorId={ActorId}",
                request.PaymentId, collegeId, actorId);
            throw;
        }
    }
}

public static class FeeRefundRules
{
    public static readonly HashSet<string> SupportedStatuses = new(StringComparer.Ordinal)
        { "REQUESTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "CANCELLED" };

    public static void ValidateQuery(FeeRefundRequestQuery query, long collegeId)
    {
        ValidateCollege(collegeId);
        if (query.PaymentId is <= 0) throw new ArgumentException("PaymentId must be positive.");
        if (!string.IsNullOrWhiteSpace(query.Status) && !SupportedStatuses.Contains(query.Status.Trim().ToUpperInvariant()))
            throw new ArgumentException("Unsupported refund request status.");
    }

    public static void ValidateScope(long recordId, long collegeId)
    {
        ValidateCollege(collegeId);
        if (recordId <= 0) throw new ArgumentException("Refund request ID must be positive.");
    }

    public static void ValidateCreate(FeeRefundRequestCreateRequest request, long actorId, long collegeId)
    {
        ValidateCollege(collegeId);
        if (actorId <= 0) throw new UnauthorizedAccessException("A valid authenticated actor is required.");
        if (request.PaymentId <= 0) throw new ArgumentException("PaymentId must be positive.");
        if (request.RequestedAmount <= 0m || request.RequestedAmount > 9999999999.99m ||
            decimal.Round(request.RequestedAmount, 2) != request.RequestedAmount)
            throw new ArgumentException("RequestedAmount must be positive, fit DECIMAL(12,2), and have at most two decimal places.");
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 500)
            throw new ArgumentException("A reason of up to 500 characters is required.");
    }

    public static void EnsurePaymentCollege(long? paymentCollegeId, long requestedCollegeId)
    {
        if (paymentCollegeId != requestedCollegeId)
            throw new BTech.Services.ContractException(404, "PAYMENT_NOT_FOUND", "Original payment not found.");
    }

    public static void EnsureOpenRequestsWithinPayment(decimal originalAmount, decimal openRequestedAmount, decimal newRequestedAmount)
    {
        if (originalAmount <= 0m || openRequestedAmount < 0m || newRequestedAmount <= 0m ||
            openRequestedAmount + newRequestedAmount > originalAmount)
            throw new ArgumentException("Open refund requests cannot exceed the original payment total.");
    }

    private static void ValidateCollege(long collegeId)
    {
        if (collegeId <= 0) throw new ArgumentException("An authorized college scope is required.");
    }
}
