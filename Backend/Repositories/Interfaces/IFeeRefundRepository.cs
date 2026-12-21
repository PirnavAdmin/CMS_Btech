using BTech.DTOs.Fees;

namespace BTech.Repositories.Interfaces;

public interface IFeeRefundRepository
{
    Task<RefundRequestLimitDto?> LimitAsync(long paymentId, long collegeId);
    Task<PagedResult<FeeRefundRequestDto>> ListAsync(FeeRefundRequestQuery query, long collegeId);
    Task<FeeRefundRequestDetailsDto?> GetAsync(long refundRequestId, long collegeId);
    Task<FeeRefundRequestDto> CreateAsync(FeeRefundRequestCreateRequest request, long actorId, long collegeId);
}
