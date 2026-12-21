using System.Data;
using BTech.Data;
using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using BTech.Services.Implementations;
using Dapper;
using Microsoft.EntityFrameworkCore;

namespace BTech.Repositories.Implementations;

public sealed class FeeRefundRepository(ApplicationDbContext context) : IFeeRefundRepository
{
    private sealed class PaymentScope
    {
        public long PaymentId { get; set; }
        public long? CollegeId { get; set; }
        public decimal TotalAmount { get; set; }
    }

    private async Task<T> WithConnection<T>(Func<IDbConnection, Task<T>> action)
    {
        var connection = context.Database.GetDbConnection();
        var close = connection.State != ConnectionState.Open;
        if (close) await connection.OpenAsync();
        try { return await action(connection); }
        finally { if (close) await connection.CloseAsync(); }
    }

    public Task<RefundRequestLimitDto?> LimitAsync(long paymentId, long collegeId) =>
        WithConnection(connection => connection.QuerySingleOrDefaultAsync<RefundRequestLimitDto>(
            "sp_fee_refund_request_limit", new { p_college_id = collegeId, p_payment_id = paymentId },
            commandType: CommandType.StoredProcedure));

    public Task<PagedResult<FeeRefundRequestDto>> ListAsync(FeeRefundRequestQuery query, long collegeId) => WithConnection(async connection =>
    {
        const string where = "r.college_id=@collegeId AND (@status IS NULL OR r.status=@status) AND (@paymentId IS NULL OR r.payment_id=@paymentId)";
        var args = new { collegeId, status = query.Status, paymentId = query.PaymentId, offset = (query.Page - 1) * query.PageSize, limit = query.PageSize };
        var total = await connection.ExecuteScalarAsync<long>($"""
            SELECT COUNT(*)
            FROM fee_refund_requests r
            JOIN fee_payments p ON p.payment_id=r.payment_id
            JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
            JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
            JOIN students s ON s.student_id=fa.student_id AND s.college_id=r.college_id
            WHERE {where};
            """, args);
        var items = (await connection.QueryAsync<FeeRefundRequestDto>($"""
            SELECT r.refund_request_id RefundRequestId, r.refund_request_code RefundRequestCode,
                   r.college_id CollegeId, r.payment_id PaymentId, p.payment_code PaymentCode,
                   s.student_id StudentId, s.student_code StudentCode, s.full_name StudentName,
                   p.total_amount OriginalPaymentAmount, r.requested_amount RequestedAmount,
                   r.reason Reason, r.status Status, r.created_at CreatedAt, r.created_by CreatedBy
            FROM fee_refund_requests r
            JOIN fee_payments p ON p.payment_id=r.payment_id
            JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
            JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
            JOIN students s ON s.student_id=fa.student_id AND s.college_id=r.college_id
            WHERE {where}
            ORDER BY r.created_at DESC, r.refund_request_id DESC
            LIMIT @limit OFFSET @offset;
            """, args)).AsList();
        return new PagedResult<FeeRefundRequestDto> { Items = items, Page = query.Page, PageSize = query.PageSize, TotalCount = total };
    });

    public Task<FeeRefundRequestDetailsDto?> GetAsync(long refundRequestId, long collegeId) => WithConnection(async connection =>
    {
        const string sql = """
            SELECT r.refund_request_id RefundRequestId, r.refund_request_code RefundRequestCode,
                   r.college_id CollegeId, r.payment_id PaymentId, p.payment_code PaymentCode,
                   s.student_id StudentId, s.student_code StudentCode, s.full_name StudentName,
                   p.total_amount OriginalPaymentAmount, r.requested_amount RequestedAmount,
                   r.reason Reason, r.status Status, r.created_at CreatedAt, r.created_by CreatedBy
            FROM fee_refund_requests r
            JOIN fee_payments p ON p.payment_id=r.payment_id
            JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
            JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
            JOIN students s ON s.student_id=fa.student_id AND s.college_id=r.college_id
            WHERE r.refund_request_id=@refundRequestId AND r.college_id=@collegeId
            LIMIT 1;
            """;
        var result = await connection.QuerySingleOrDefaultAsync<FeeRefundRequestDetailsDto>(sql, new { refundRequestId, collegeId });
        if (result is null) return null;
        result.History = (await connection.QueryAsync<FeeRefundRequestHistoryDto>("""
            SELECT refund_request_history_id RefundRequestHistoryId, from_status FromStatus,
                   to_status ToStatus, action Action, note Note, created_at CreatedAt, created_by CreatedBy
            FROM fee_refund_request_history
            WHERE college_id=@collegeId AND refund_request_id=@refundRequestId
            ORDER BY refund_request_history_id;
            """, new { refundRequestId, collegeId })).AsList();
        return result;
    });

    public Task<FeeRefundRequestDto> CreateAsync(FeeRefundRequestCreateRequest request, long actorId, long collegeId) => WithConnection(async connection =>
    {
        using var transaction = connection.BeginTransaction();
        try
        {
            var payment = await connection.QuerySingleOrDefaultAsync<PaymentScope>("""
                SELECT p.payment_id PaymentId, s.college_id CollegeId, p.total_amount TotalAmount
                FROM fee_payments p
                JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
                JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
                JOIN students s ON s.student_id=fa.student_id
                WHERE p.payment_id=@paymentId
                FOR UPDATE;
                """, new { paymentId = request.PaymentId }, transaction);
            if (payment is null || payment.PaymentId <= 0)
                throw new BTech.Services.ContractException(404, "PAYMENT_NOT_FOUND", "Original payment not found.");
            FeeRefundRules.EnsurePaymentCollege(payment.CollegeId, collegeId);
            var openRequestedAmount = await connection.ExecuteScalarAsync<decimal>("""
                SELECT COALESCE(SUM(requested_amount), 0)
                FROM fee_refund_requests
                WHERE college_id=@collegeId AND payment_id=@paymentId
                  AND status IN ('REQUESTED', 'UNDER_REVIEW', 'APPROVED');
                """, new { collegeId, paymentId = request.PaymentId }, transaction);
            FeeRefundRules.EnsureOpenRequestsWithinPayment(payment.TotalAmount, openRequestedAmount, request.RequestedAmount);

            const string insert = """
                INSERT INTO fee_refund_requests
                    (college_id, refund_request_code, payment_id, requested_amount, reason, status, created_by, updated_by)
                VALUES
                    (@collegeId, CONCAT('FRQ-', REPLACE(UUID(), '-', '')), @paymentId, @requestedAmount, @reason, 'REQUESTED', @actorId, @actorId);
                """;
            await connection.ExecuteAsync(insert, new
            {
                collegeId, paymentId = request.PaymentId, requestedAmount = request.RequestedAmount,
                reason = request.Reason, actorId
            }, transaction);
            var refundRequestId = await connection.ExecuteScalarAsync<long>("SELECT LAST_INSERT_ID();", transaction: transaction);
            await connection.ExecuteAsync("""
                INSERT INTO fee_refund_request_history
                    (college_id, refund_request_id, from_status, to_status, action, note, created_by)
                VALUES (@collegeId, @refundRequestId, NULL, 'REQUESTED', 'REQUEST_CREATED', @reason, @actorId);
                """, new { collegeId, refundRequestId, reason = request.Reason, actorId }, transaction);
            var result = await connection.QuerySingleAsync<FeeRefundRequestDto>("""
                SELECT r.refund_request_id RefundRequestId, r.refund_request_code RefundRequestCode,
                       r.college_id CollegeId, r.payment_id PaymentId, p.payment_code PaymentCode,
                       s.student_id StudentId, s.student_code StudentCode, s.full_name StudentName,
                       p.total_amount OriginalPaymentAmount, r.requested_amount RequestedAmount,
                       r.reason Reason, r.status Status, r.created_at CreatedAt, r.created_by CreatedBy
                FROM fee_refund_requests r
                JOIN fee_payments p ON p.payment_id=r.payment_id
                JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
                JOIN fee_assignments fa ON fa.fee_assignment_id=sf.fee_assignment_id
                JOIN students s ON s.student_id=fa.student_id AND s.college_id=r.college_id
                WHERE r.refund_request_id=@refundRequestId AND r.college_id=@collegeId;
                """, new { refundRequestId, collegeId }, transaction);
            transaction.Commit();
            return result;
        }
        catch { transaction.Rollback(); throw; }
    });
}
