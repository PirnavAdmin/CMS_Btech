using System.ComponentModel.DataAnnotations;
using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1")]
public sealed class AccountantReportsController(ITenantConnectionFactory connections) : ControllerBase
{
    public sealed class Query
    {
        [Range(1, int.MaxValue)] public int Page { get; set; } = 1;
        [Range(1, 100)] public int PageSize { get; set; } = 25;
    }

    [HttpGet("fee-collection/installment-plans")]
    public Task<IActionResult> InstallmentPlans(
        [FromQuery, Range(1, long.MaxValue)] long academicYearId,
        CancellationToken ct, [FromQuery, Range(0, long.MaxValue)] long afterId = 0,
        [FromQuery, Range(1, 200)] int limit = 50) =>
        Screen("fees", "sp_acct_installment_plans", afterId, limit, ct, academicYearId);

    [HttpGet("faculty-payroll/staff-bank-details")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Task<IActionResult> StaffBankDetails(
        CancellationToken ct, [FromQuery, Range(0, long.MaxValue)] long afterId = 0,
        [FromQuery, Range(1, 200)] int limit = 50) =>
        Screen("faculty_payroll", "sp_acct_staff_bank_details", afterId, limit, ct);

    private async Task<IActionResult> Screen(string module, string procedure, long afterId,
        int limit, CancellationToken ct, long? year = null)
    {
        var college = CollegeDataScope.Resolve(HttpContext, required:true);
        if (college is not > 0 || !StaffWorkspace.Authorized(HttpContext, module, "view", college.Value))
            return StatusCode(403, new { success=false, message="Accountant report access is required." });

        var args = new DynamicParameters(new { p_college=college.Value, p_after=afterId, p_limit=limit });
        if (year.HasValue) args.Add("p_year", year.Value);
        await using var db = await connections.OpenConnectionAsync(ct);
        var rows = await db.QueryAsync(new CommandDefinition(procedure, args,
            commandType:System.Data.CommandType.StoredProcedure, cancellationToken:ct));
        return Ok(new { success=true, data=rows });
    }

    [HttpGet("fee-finance/request-audit")]
    public Task<IActionResult> Requests([FromQuery] Query query, CancellationToken ct) =>
        Report("fees", query, """
            SELECT 'Refund' AS source, h.refund_request_history_id AS eventId, r.refund_request_code AS recordCode,
                   h.created_at AS recordedAt, h.created_by AS actorId, h.action AS eventType,
                   h.from_status AS previousStatus, h.to_status AS currentStatus
            FROM fee_refund_request_history h JOIN fee_refund_requests r USING (college_id,refund_request_id)
            WHERE h.college_id=@college
            UNION ALL
            SELECT 'Expense', h.history_id, r.request_code, h.created_at, h.created_by, h.action, h.from_status, h.to_status
            FROM expense_request_history h JOIN expense_requests r USING (college_id,expense_request_id)
            WHERE h.college_id=@college
            UNION ALL
            SELECT r.request_type, h.history_id, r.request_code, h.created_at, h.created_by, h.action, h.from_status, h.to_status
            FROM staff_finance_request_history h JOIN staff_finance_requests r USING (college_id,request_id)
            WHERE h.college_id=@college
            """, ct);

    [HttpGet("fee-finance/document-references")]
    public Task<IActionResult> Documents([FromQuery] Query query, CancellationToken ct) =>
        Report("fees", query, """
            SELECT 'Expense' AS source, d.document_metadata_id AS eventId, r.request_code AS recordCode,
                   d.created_at AS recordedAt, d.created_by AS actorId, d.label, d.document_type AS documentType,
                   d.reference_code AS referenceCode
            FROM expense_request_document_metadata d JOIN expense_requests r USING (college_id,expense_request_id)
            WHERE d.college_id=@college
            UNION ALL
            SELECT r.request_type, d.document_metadata_id, r.request_code, d.created_at, d.created_by,
                   d.label, d.document_type, d.reference_code
            FROM staff_finance_request_document_metadata d JOIN staff_finance_requests r USING (college_id,request_id)
            WHERE d.college_id=@college
            """, ct);

    [HttpGet("faculty-payroll/audit")]
    public Task<IActionResult> Payroll([FromQuery] Query query, CancellationToken ct) =>
        Report("faculty_payroll", query, """
            SELECT 'Payroll' AS source, a.audit_id AS eventId, a.payroll_id AS recordCode,
                   a.changed_at AS recordedAt, a.actor_user_id AS actorId, a.revision_no AS revisionNo,
                   a.old_status AS previousStatus, a.new_status AS currentStatus
            FROM faculty_payroll_audit a JOIN faculty_payroll p ON p.payroll_id=a.payroll_id
            JOIN faculty f ON f.faculty_id=p.faculty_id WHERE f.college_id=@college
            """, ct);

    // Only the fixed projections above are interpolated. Count and page share a snapshot.
    private async Task<IActionResult> Report(string module, Query query, string projection, CancellationToken ct)
    {
        var college = CollegeDataScope.Resolve(HttpContext, required:true);
        if (college is not > 0 || !StaffWorkspace.Authorized(HttpContext,module,"view",college.Value))
            return StatusCode(403,new { success=false, message="Accountant report access is required." });
        await using var db = await connections.OpenConnectionAsync(ct);
        await using var tx = await db.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead,ct);
        var args = new { college, offset=(long)(query.Page-1)*query.PageSize, limit=query.PageSize };
        var total = await db.ExecuteScalarAsync<long>(new CommandDefinition(
            $"SELECT COUNT(*) FROM ({projection}) records", args, tx, cancellationToken:ct));
        var rows = await db.QueryAsync(new CommandDefinition(
            $"SELECT * FROM ({projection}) records ORDER BY recordedAt DESC,source,eventId DESC LIMIT @limit OFFSET @offset",
            args, tx, cancellationToken:ct));
        await tx.CommitAsync(ct);
        return Ok(new { success=true, data=new PagedResult<dynamic> {
            Items=rows.AsList(), TotalCount=total, Page=query.Page, PageSize=query.PageSize
        }});
    }
}
