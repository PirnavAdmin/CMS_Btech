using System.Data;
using BTech.Data;
using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using Dapper;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class FeeCollectionRepository : IFeeCollectionRepository
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<FeeCollectionRepository> _logger;
    public FeeCollectionRepository(ApplicationDbContext context,ILogger<FeeCollectionRepository> logger){_context=context;_logger=logger;}

    private async Task<T> Db<T>(Func<IDbConnection,Task<T>> action)
    {
        var cn=_context.Database.GetDbConnection();
        var close=cn.State!=ConnectionState.Open;
        if(close) await cn.OpenAsync();
        try{return await action(cn);}
        catch(MySqlException ex) when(ex.SqlState=="45000")
        { _logger.LogWarning("Fee database validation rejected operation. Reason={Reason}", ex.Message); throw new ArgumentException(ex.Message,ex); }
        catch(MySqlException ex) when(ex.Number==1062)
        { _logger.LogWarning("Duplicate fee payment reference or receipt rejected. Code={Code}", ex.Number); throw new InvalidOperationException("Payment reference or receipt already exists. Check payment history before retrying.",ex); }
        catch(Exception ex)
        { _logger.LogError(ex,"Fee database operation failed."); throw; }
        finally{if(close) await cn.CloseAsync();}
    }

    public Task<FeeDashboardDto> GetDashboardAsync(FeeDashboardQuery q,long? c,bool s)=>Db(async cn=>{
        using var m=await cn.QueryMultipleAsync("sp_fc_dashboard",new{
            p_college_id=c,p_super_admin=s?1:0,p_academic_year_id=q.AcademicYearId,p_course_id=q.CourseId,
            p_branch_id=q.BranchId,p_semester_id=q.SemesterId,p_from_date=q.FromDate,p_to_date=q.ToDate
        },commandType:CommandType.StoredProcedure);
        var d=await m.ReadFirstAsync<FeeDashboardDto>();
        d.CollectionTrend=(await m.ReadAsync<FeeCollectionTrendDto>()).AsList();
        d.ByCategory=(await m.ReadAsync<FeeCategoryCollectionDto>()).AsList();
        d.ByPaymentMode=(await m.ReadAsync<PaymentModeSummaryDto>()).AsList();
        return d;
    });

    public Task<PagedResult<FeePendingItemDto>> GetPendingAsync(FeePendingQuery q,long? c,bool s)=>Db(async cn=>{
        var p=new DynamicParameters(new{
            p_college_id=c,p_super_admin=s?1:0,p_student_id=q.StudentId,p_academic_year_id=q.AcademicYearId,
            p_course_id=q.CourseId,p_branch_id=q.BranchId,p_semester_id=q.SemesterId,p_overdue_only=q.OverdueOnly?1:0,
            p_search=q.Search,p_due_from=q.DueFrom,p_due_to=q.DueTo,p_offset=(q.Page-1)*q.PageSize,p_limit=q.PageSize
        });
        using var m=await cn.QueryMultipleAsync("sp_fc_pending",p,commandType:CommandType.StoredProcedure);
        var items=(await m.ReadAsync<FeePendingItemDto>()).AsList(); var total=await m.ReadFirstAsync<long>();
        return new PagedResult<FeePendingItemDto>{Items=items,Page=q.Page,PageSize=q.PageSize,TotalCount=total};
    });

    public Task<FeePaymentDto> CreatePaymentAsync(FeePaymentCreateRequest r,long actor,long? c,bool s)=>Db(async cn=>{
        await ValidateStudentFundedBalanceAsync(cn, r, c, s);
        using var m=await cn.QueryMultipleAsync("sp_fc_payment_create_validated",new{
            p_student_fee_id=r.StudentFeeId,p_fee_amount=r.FeeAmount,p_fine_amount=r.FineAmount,p_fine_id=r.FineId,
            p_payment_mode=r.PaymentMode,p_transaction_reference=r.TransactionReference,p_remarks=r.Remarks,
            p_payment_date=r.PaymentDate,p_actor_id=actor,p_college_id=c,p_super_admin=s?1:0
        },commandType:CommandType.StoredProcedure);
        return await m.ReadFirstAsync<FeePaymentDto>();
    });

    private static async Task ValidateStudentFundedBalanceAsync(IDbConnection cn, FeePaymentCreateRequest r, long? collegeId, bool superAdmin)
    {
        var target = await cn.QuerySingleOrDefaultAsync<(long StudentId, long CollegeId, long? AdmissionId)>("""
            SELECT s.student_id AS StudentId, s.college_id AS CollegeId, s.admission_id AS AdmissionId
            FROM student_fees sf
            JOIN fee_assignments fa ON fa.fee_assignment_id = sf.fee_assignment_id
            JOIN students s ON s.student_id = fa.student_id
            WHERE sf.student_fee_id = @studentFeeId
              AND sf.status = 'ACTIVE'
              AND fa.status = 'ACTIVE'
              AND (@superAdmin = 1 OR @collegeId IS NULL OR s.college_id = @collegeId)
            LIMIT 1
            """, new { studentFeeId = r.StudentFeeId, collegeId, superAdmin = superAdmin ? 1 : 0 });

        if (target.StudentId <= 0) return;

        var hasReimbTable = await cn.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM information_schema.tables
            WHERE table_schema = DATABASE() AND table_name = 'student_fee_reimbursements'
            """);
        if (hasReimbTable == 0) return;

        var approvedReimb = await cn.QueryFirstOrDefaultAsync<decimal?>("""
            SELECT approved_reimbursement_amount
            FROM student_fee_reimbursements
            WHERE college_id = @collegeId
              AND is_active = 1
              AND UPPER(verification_status) IN ('VERIFIED', 'APPROVED')
              AND (student_id = @studentId OR (@admissionId IS NOT NULL AND admission_id = @admissionId))
            ORDER BY reimbursement_id DESC
            LIMIT 1
            """, new { collegeId = target.CollegeId, studentId = target.StudentId, admissionId = target.AdmissionId });

        if (!approvedReimb.HasValue || approvedReimb.Value <= 0m) return;

        var assignedTotal = await cn.ExecuteScalarAsync<decimal>("""
            SELECT COALESCE(SUM(assigned_amount - concession_amount), 0)
            FROM fee_assignments
            WHERE student_id = @studentId AND status = 'ACTIVE'
            """, new { studentId = target.StudentId });

        var studentPaidTotal = await cn.ExecuteScalarAsync<decimal>("""
            SELECT COALESCE(SUM(fp.fee_amount), 0)
            FROM fee_payments fp
            JOIN student_fees sf ON sf.student_fee_id = fp.student_fee_id
            JOIN fee_assignments fa ON fa.fee_assignment_id = sf.fee_assignment_id
            WHERE fa.student_id = @studentId AND fa.status = 'ACTIVE'
            """, new { studentId = target.StudentId });

        var effectiveReimb = Math.Min(assignedTotal, approvedReimb.Value);
        var studentFundedRemaining = Math.Max(0m, assignedTotal - effectiveReimb - studentPaidTotal);
        if (r.FeeAmount > studentFundedRemaining)
            throw new ArgumentException($"Fee payment exceeds the student-funded outstanding balance of {studentFundedRemaining:0.00}.");
    }

    public Task<PagedResult<FeeHistoryItemDto>> GetHistoryAsync(FeeHistoryQuery q,long? c,bool s)=>Db(async cn=>{
        using var m=await cn.QueryMultipleAsync("sp_fc_history",new{
            p_college_id=c,p_super_admin=s?1:0,p_student_id=q.StudentId,p_payment_id=q.PaymentId,p_search=q.Search,
            p_payment_mode=q.PaymentMode,p_from_date=q.FromDate,p_to_date=q.ToDate,p_offset=(q.Page-1)*q.PageSize,p_limit=q.PageSize
        },commandType:CommandType.StoredProcedure);
        var items=(await m.ReadAsync<FeeHistoryItemDto>()).AsList(); var total=await m.ReadFirstAsync<long>();
        return new PagedResult<FeeHistoryItemDto>{Items=items,Page=q.Page,PageSize=q.PageSize,TotalCount=total};
    });

    public Task<PagedResult<FeeFineDto>> GetFinesAsync(FeeFineQuery q,long? c,bool s)=>Db(async cn=>{
        using var m=await cn.QueryMultipleAsync("sp_fc_fines",new{
            p_college_id=c,p_super_admin=s?1:0,p_student_id=q.StudentId,p_student_fee_id=q.StudentFeeId,p_status=q.Status,
            p_pending_only=q.PendingOnly?1:0,p_offset=(q.Page-1)*q.PageSize,p_limit=q.PageSize
        },commandType:CommandType.StoredProcedure);
        var items=(await m.ReadAsync<FeeFineDto>()).AsList(); var total=await m.ReadFirstAsync<long>();
        return new PagedResult<FeeFineDto>{Items=items,Page=q.Page,PageSize=q.PageSize,TotalCount=total};
    });

    public Task<FeeFineDto> CreateFineAsync(FineCreateRequest r,long actor,long? c,bool s)=>Db(async cn=>{
        return await cn.QueryFirstAsync<FeeFineDto>("sp_fc_fine_create_validated",new{
            p_student_fee_id=r.StudentFeeId,p_fine_type=r.FineType,p_reason=r.Reason,p_amount=r.Amount,
            p_assessed_on=r.AssessedOn,p_actor_id=actor,p_college_id=c,p_super_admin=s?1:0
        },commandType:CommandType.StoredProcedure);
    });

    public Task<FeeFineDto> WaiveFineAsync(long id,FineWaiveRequest r,long actor,long? c,bool s)=>Db(async cn=>{
        return await cn.QueryFirstAsync<FeeFineDto>("sp_fc_fine_waive_validated",new{
            p_fine_id=id,p_waived_amount=r.WaivedAmount,p_reason=r.Reason,p_actor_id=actor,p_college_id=c,p_super_admin=s?1:0
        },commandType:CommandType.StoredProcedure);
    });

    public Task<FeeReceiptDto?> GetReceiptAsync(long id,long? c,bool s)=>Db(cn=>cn.QueryFirstOrDefaultAsync<FeeReceiptDto>("sp_fc_receipt_get_validated",new{p_receipt_id=id,p_payment_id=(long?)null,p_college_id=c,p_super_admin=s?1:0},commandType:CommandType.StoredProcedure));
    public Task<FeeReceiptDto?> GetReceiptByPaymentAsync(long id,long? c,bool s)=>Db(cn=>cn.QueryFirstOrDefaultAsync<FeeReceiptDto>("sp_fc_receipt_get_validated",new{p_receipt_id=(long?)null,p_payment_id=id,p_college_id=c,p_super_admin=s?1:0},commandType:CommandType.StoredProcedure));
}
