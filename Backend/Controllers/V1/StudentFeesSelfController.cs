using System.Data;
using BTech.Services;
using BTech.Services.Interfaces;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/fee-collection/me")]
public sealed class StudentFeesSelfController(IConfiguration configuration, IFeeCollectionService feeCollection) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var (userId, collegeId) = ResolveScope();
        await using var connection = OpenFeeConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
        var student = await FindStudentAsync(connection, userId, collegeId, transaction, cancellationToken);
        var scope = new { student.StudentId, collegeId };

        var items = (await connection.QueryAsync<FeeItem>(new CommandDefinition("""
            WITH ledger AS (
                SELECT sf.student_fee_id AS StudentFeeId, sf.fee_code AS FeeCode, fc.category_name AS FeeHead,
                       fs.academic_year_id AS AcademicYearId, ay.academic_year_name AS AcademicYearName,
                       sf.installment_number AS InstallmentNumber, sf.due_date AS DueDate, sf.amount AS TotalAmount,
                       COALESCE((SELECT SUM(p.fee_amount) FROM fee_payments p
                                 WHERE p.student_fee_id=sf.student_fee_id),0) AS PaidAmount,
                       COALESCE((SELECT SUM(GREATEST(f.net_amount-COALESCE(
                           (SELECT SUM(p.fine_amount) FROM fee_payments p WHERE p.fine_id=f.fine_id),0),0))
                           FROM fee_fines f WHERE f.student_fee_id=sf.student_fee_id AND f.status='ACTIVE'),0) AS FinePending
                FROM fee_assignments fa
                JOIN student_fees sf ON sf.fee_assignment_id=fa.fee_assignment_id AND sf.status='ACTIVE'
                JOIN fee_structures fs ON fs.fee_structure_id=fa.fee_structure_id AND fs.college_id=@collegeId
                JOIN fee_categories fc ON fc.fee_category_id=fs.fee_category_id
                LEFT JOIN academicyears ay ON ay.academic_year_id=fs.academic_year_id AND ay.college_id=@collegeId
                WHERE fa.student_id=@StudentId AND fa.status='ACTIVE'
            )
            SELECT ledger.*, GREATEST(TotalAmount-PaidAmount,0)+FinePending AS BalanceAmount
            FROM ledger
            ORDER BY DueDate, StudentFeeId
            """, scope, transaction, cancellationToken: cancellationToken))).AsList();

        var payments = (await connection.QueryAsync<FeeHistoryItem>(new CommandDefinition("""
            SELECT p.payment_id AS PaymentId, r.receipt_id AS ReceiptId, p.payment_code AS PaymentCode,
                   p.payment_date AS PaymentDate, p.payment_mode AS PaymentMode,
                   p.transaction_reference AS TransactionReference, fc.category_name AS FeeHead,
                   fs.academic_year_id AS AcademicYearId, ay.academic_year_name AS AcademicYearName,
                   p.fee_amount AS AmountPaid,
                   p.total_amount AS TotalAmount
            FROM fee_assignments fa
            JOIN student_fees sf ON sf.fee_assignment_id=fa.fee_assignment_id
            JOIN fee_structures fs ON fs.fee_structure_id=fa.fee_structure_id AND fs.college_id=@collegeId
            JOIN fee_categories fc ON fc.fee_category_id=fs.fee_category_id
            JOIN fee_payments p ON p.student_fee_id=sf.student_fee_id
            JOIN fee_receipts r ON r.payment_id=p.payment_id
            LEFT JOIN academicyears ay ON ay.academic_year_id=fs.academic_year_id AND ay.college_id=@collegeId
            WHERE fa.student_id=@StudentId
            ORDER BY p.payment_date DESC, p.payment_id DESC
            """, scope, transaction, cancellationToken: cancellationToken))).AsList();
        await transaction.CommitAsync(cancellationToken);

        var totalFee = items.Sum(item => item.TotalAmount);
        var totalPaid = items.Sum(item => item.PaidAmount);
        Response.Headers.CacheControl = "no-store";
        return Ok(new { success = true, data = new
        {
            profile = new { student.StudentId, student.StudentCode, student.FullName, collegeId },
            totalFee, totalPaid, balanceAmount = items.Sum(item => item.BalanceAmount), items, payments
        } });
    }

    [HttpGet("receipts/{receiptId:long:min(1)}")]
    public async Task<IActionResult> GetReceipt(long receiptId, CancellationToken cancellationToken)
    {
        var (userId, collegeId) = ResolveScope();
        await using var connection = OpenFeeConnection();
        await connection.OpenAsync(cancellationToken);
        var student = await FindStudentAsync(connection, userId, collegeId, null, cancellationToken);
        Response.Headers.CacheControl = "no-store";
        var receipt = await feeCollection.GetReceiptAsync(receiptId, collegeId, false);
        if (receipt is null || receipt.StudentId != student.StudentId)
            return NotFound(new { success = false, message = "Receipt not found." });

        return Ok(new { success = true, data = new
        {
            receipt.ReceiptId, receipt.ReceiptNumber, receipt.PaymentCode, receipt.IssuedAt,
            receipt.StudentId, receipt.StudentCode, receipt.StudentName, receipt.FeeCategory,
            receipt.FeeAmount, receipt.FineAmount, receipt.TotalAmount, receipt.PaymentMode,
            receipt.TransactionReference
        } });
    }

    private (long UserId, long CollegeId) ResolveScope()
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            throw new ContractException(403, "STUDENT_REQUIRED", "An active student role is required.");

        return (CollegeDataScope.Actor(HttpContext), CollegeDataScope.Resolve(HttpContext, required: true)!.Value);
    }

    private MySqlConnection OpenFeeConnection() => new(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());

    private static async Task<StudentIdentity> FindStudentAsync(MySqlConnection connection, long userId, long collegeId,
        IDbTransaction? transaction, CancellationToken cancellationToken)
    {
        var matches = (await connection.QueryAsync<StudentIdentity>(new CommandDefinition("""
            SELECT student_id AS StudentId, student_code AS StudentCode, full_name AS FullName
            FROM students
            WHERE user_id=@userId AND college_id=@collegeId AND status=1 AND deleted_at IS NULL
            LIMIT 2
            """, new { userId, collegeId }, transaction, cancellationToken: cancellationToken))).AsList();

        if (matches.Count != 1)
            throw new ContractException(404, "STUDENT_RECORD_UNAVAILABLE", "Your account is not linked to one active student record.");

        return matches[0];
    }

    private sealed record StudentIdentity(long StudentId, string StudentCode, string FullName);

    private sealed class FeeHistoryItem
    {
        public long PaymentId { get; set; }
        public long ReceiptId { get; set; }
        public string PaymentCode { get; set; } = "";
        public DateTime PaymentDate { get; set; }
        public string PaymentMode { get; set; } = "";
        public string? TransactionReference { get; set; }
        public string FeeHead { get; set; } = "";
        public long AcademicYearId { get; set; }
        public string? AcademicYearName { get; set; }
        public decimal AmountPaid { get; set; }
        public decimal TotalAmount { get; set; }
    }

    private sealed class FeeItem
    {
        public long StudentFeeId { get; set; }
        public string FeeCode { get; set; } = "";
        public string FeeHead { get; set; } = "";
        public long AcademicYearId { get; set; }
        public string? AcademicYearName { get; set; }
        public int InstallmentNumber { get; set; }
        public DateTime DueDate { get; set; }
        public decimal TotalAmount { get; set; }
        public decimal PaidAmount { get; set; }
        public decimal FinePending { get; set; }
        public decimal BalanceAmount { get; set; }
    }
}
