using System.Data;
using System.Globalization;
using BTech.Services;
using BTech.Middleware;
using BTech.DTOs.FacultyPayroll;
using ClosedXML.Excel;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
namespace BTech.Controllers.V1.FacultyManagement;
[ApiController, Authorize, Route("api/v1/faculty-payroll")]
public sealed class FacultyPayrollController : ControllerBase
{
    private readonly IConfiguration _config;
    private readonly ILogger<FacultyPayrollController> _log;
    private readonly IEmailService _emailService;
    public FacultyPayrollController(IConfiguration config,ILogger<FacultyPayrollController> log,IEmailService emailService){_config=config;_log=log;_emailService=emailService;}
    private MySqlConnection Db()=>new(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
    private bool Admin()=>new[]{"SUPER_ADMIN","COLLEGE_ADMIN","PRINCIPAL","HOD"}.Any(x=>CollegeDataScope.HasRole(HttpContext,x));
    private long? College(long? id=null)=>CollegeDataScope.Resolve(HttpContext,id);
    private bool Accountant() => HttpContext.Items[StaffWorkspace.AuthorizedItem] is StaffWorkspace.Authorization
        { Module: "faculty_payroll" } scope && scope.CollegeId == College() && scope.UserId == CollegeDataScope.Actor(HttpContext);
    private bool CanManage() => Admin() || Accountant();
    private long? Own()=>CanManage()?null:CollegeDataScope.Actor(HttpContext);
    private static DateTime Month(string? month)=>DateTime.TryParseExact(month??DateTime.UtcNow.ToString("yyyy-MM"),"yyyy-MM",CultureInfo.InvariantCulture,DateTimeStyles.None,out var d)?d.Date:throw new ArgumentException("month must be yyyy-MM.");
    private static int WorkingDaysInMonth(string monthKey)
    {
        if (!DateTime.TryParseExact(monthKey, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var start))
            return 26;
        int daysInMonth = DateTime.DaysInMonth(start.Year, start.Month);
        int working = 0;
        for (int day = 1; day <= daysInMonth; day++)
        {
            var dt = new DateTime(start.Year, start.Month, day);
            if (dt.DayOfWeek == DayOfWeek.Sunday) continue;
            int satIndex = (day - 1) / 7 + 1;
            if (dt.DayOfWeek == DayOfWeek.Saturday && (satIndex == 2 || satIndex == 4)) continue;
            working++;
        }
        return working;
    }

    private async Task<List<dynamic>> Read(string? month,string view,long? id=null,bool allowAllMonths=false, bool personal=false, long? requestedCollegeId = null)
    {
        await using var c=Db();await c.OpenAsync();
        DateTime? pMonth = id.HasValue || allowAllMonths ? null : Month(month);
        var college = personal ? CollegeDataScope.Resolve(HttpContext, requestedCollegeId, required: true) : College(requestedCollegeId);
        var owner = personal ? CollegeDataScope.Actor(HttpContext) : Own();
        var rows = (await c.QueryAsync(new CommandDefinition("sp_payroll_read",
            new { p_college = college, p_own_user = owner, p_month = pMonth, p_id = id, p_view = view },
            commandType: CommandType.StoredProcedure, cancellationToken: HttpContext.RequestAborted))).ToList();
        if (rows.Count > 0 && view is "SALARY" or "PROCESSING" or "PAYSLIPS" or "DETAIL")
        {
            var facultyIds = rows
                .Select(r => ((IDictionary<string, object>)r).TryGetValue("facultyId", out var fv) && fv != null ? Convert.ToInt64(fv) : 0L)
                .Where(fid => fid > 0).Distinct().ToArray();
            var months = rows
                .Select(r => ((IDictionary<string, object>)r).TryGetValue("payrollMonth", out var mv) ? Convert.ToString(mv) : null)
                .Where(mk => !string.IsNullOrWhiteSpace(mk)).Distinct().ToArray();
            if (facultyIds.Length > 0 && months.Length > 0)
            {
                var attRows = await c.QueryAsync(new CommandDefinition("""
                    SELECT faculty_id AS facultyId,
                           DATE_FORMAT(attendance_date, '%Y-%m') AS monthKey,
                           SUM(CASE WHEN UPPER(status) IN ('PRESENT','LATE','WORK_FROM_HOME','WFH','ON_DUTY') THEN 1
                                    WHEN UPPER(status) IN ('HALF_DAY','HALF DAY') THEN 0.5 ELSE 0 END) AS presentDays,
                           SUM(CASE WHEN UPPER(status) IN ('LEAVE','ON_LEAVE','PAID_LEAVE','CL','SL','EL') THEN 1 ELSE 0 END) AS paidLeaveDays,
                           SUM(CASE WHEN UPPER(status) IN ('ABSENT','LOP') THEN 1
                                    WHEN UPPER(status) IN ('HALF_DAY','HALF DAY') THEN 0.5 ELSE 0 END) AS lopDays
                    FROM faculty_attendance
                    WHERE faculty_id IN @FacultyIds
                      AND DATE_FORMAT(attendance_date, '%Y-%m') IN @Months
                    GROUP BY faculty_id, DATE_FORMAT(attendance_date, '%Y-%m')
                    """, new { FacultyIds = facultyIds, Months = months }, cancellationToken: HttpContext.RequestAborted));
                var lookup = attRows.ToDictionary(
                    a => (Convert.ToInt64(a.facultyId), Convert.ToString(a.monthKey) ?? ""),
                    a => a);
                foreach (var row in rows)
                {
                    if (row is not IDictionary<string, object> dict) continue;
                    var fid = dict.TryGetValue("facultyId", out var fv) && fv != null ? Convert.ToInt64(fv) : 0L;
                    var mk = dict.TryGetValue("payrollMonth", out var mv) ? Convert.ToString(mv) ?? "" : "";
                    if (fid <= 0 || string.IsNullOrWhiteSpace(mk)) continue;
                    dict["working"] = WorkingDaysInMonth(mk);
                    if (lookup.TryGetValue((fid, mk), out var att))
                    {
                        dict["present"] = Convert.ToDecimal(att.presentDays);
                        dict["paidLeave"] = Convert.ToDecimal(att.paidLeaveDays);
                        dict["lop"] = Convert.ToDecimal(att.lopDays);
                    }
                    else
                    {
                        dict["present"] = 0m;
                        dict["paidLeave"] = 0m;
                        dict["lop"] = 0m;
                    }
                }
            }
        }
        return rows;
    }
    private async Task<IActionResult> List(string? month,string view,string message,int? year=null,bool all=false)
    {
        try
        {
            var allowAll = all || year.HasValue || string.Equals(month,"all",StringComparison.OrdinalIgnoreCase);
            var rows = await Read(allowAll ? null : month, view, null, allowAll);
            if(year.HasValue)
            {
                var prefix = $"{year.Value:D4}-";
                rows = rows.Where(r => ((string?)r.payrollMonth ?? "").StartsWith(prefix, StringComparison.Ordinal)).ToList();
            }
            return Ok(new{success=true,message,data=rows});
        }
        catch(ArgumentException ex){return BadRequest(new{success=false,message=ex.Message});}
        catch(MySqlException ex){return Error(ex);}
    }
    [HttpGet] public async Task<IActionResult> Get([FromQuery]string? month,[FromQuery]string? search,[FromQuery]string? facultyType,[FromQuery]string? department,[FromQuery]string? status)
    {
        try
        {
            var rows=await Read(month,"PROCESSING");
            var data=rows.Where(r=> (string.IsNullOrWhiteSpace(search)||
                ((string)r.fullName).Contains(search,StringComparison.OrdinalIgnoreCase)||
                ((string)r.employeeId).Contains(search,StringComparison.OrdinalIgnoreCase)) &&
                (string.IsNullOrWhiteSpace(facultyType)||(string)r.type==facultyType) &&
                (string.IsNullOrWhiteSpace(department)||(string)r.department==department) &&
                (string.IsNullOrWhiteSpace(status)||(string)r.status==status)).ToList();
            return Ok(new{success=true,message="Faculty payroll retrieved successfully.",data});
        }
        catch(ArgumentException ex){return BadRequest(new{success=false,message=ex.Message});}
        catch(MySqlException ex){return Error(ex);}
    }
    [HttpGet("salary-records")] public Task<IActionResult> SalaryRecords([FromQuery]string? month,[FromQuery]int? year,[FromQuery]bool all=false)=>List(month,"SALARY","Salary records retrieved successfully.",year,all);
    [HttpGet("payslips")] public Task<IActionResult> Payslips([FromQuery]string? month,[FromQuery]int? year,[FromQuery]bool all=false)=>List(month,"PAYSLIPS","Payslips retrieved successfully.",year,all);
    [HttpGet("my-payslips/{payrollId:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> MyPayslip(long payrollId)
    {
        if (payrollId <= 0) return BadRequest(new { success = false, message = "Invalid payroll ID." });
        try
        {
            // Management rights must never broaden this personal lookup.
            var row = (await Read(null, "PAYSLIPS", payrollId, personal: true)).SingleOrDefault();
            return row is null
                ? NotFound(new { success = false, message = "Payslip not found." })
                : Ok(new { success = true, message = "Payslip retrieved successfully.", data = row });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("my-payslips/{payrollId:long}/pdf")]
    public async Task<IActionResult> MyPayslipPdf(long payrollId)
    {
        if (payrollId <= 0) return BadRequest(new { success = false, message = "Invalid payroll ID." });
        try
        {
            // Keep this download scoped to the signed-in staff member, including HOD accounts.
            var row = (await Read(null, "DETAIL", payrollId, personal: true)).FirstOrDefault();
            if (row is null) return NotFound(new { success = false, message = "Payslip not found." });
            if (!string.Equals(Convert.ToString(row.status), "PAID", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = "Payslip is available only after payment confirmation." });
            return File(BTech.Services.FacultyPayslipPdf.Create(row), "application/pdf", $"payslip-{payrollId}.pdf");
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("my-summary")]
    public async Task<IActionResult> MySummary([FromQuery]string? month,[FromQuery]int? year)
    {
        try
        {
            var actorId = CollegeDataScope.Actor(HttpContext);
            var collegeId = CollegeDataScope.Resolve(HttpContext, required: true);
            if (year is < 1 or > 9999)
                return BadRequest(new { success = false, message = "Invalid payroll year." });
            await using var c = Db(); await c.OpenAsync();
            // Non-teaching self-service only shows released slips and actual scheduled dates.
            var releasedOnly = HttpContext.Items[ModulePermissionMiddleware.ActiveRolesItem] is IEnumerable<string> roles
                && StaffWorkspace.Applies(roles);
            var allPayslips = (await c.QueryAsync("sp_payroll_read",
                new { p_college = collegeId, p_own_user = actorId, p_month = (DateTime?)null, p_id = (long?)null, p_view = releasedOnly ? "PAYSLIPS" : "SELF" },
                commandType: CommandType.StoredProcedure)).ToList();

            var nextScheduled = await c.QuerySingleOrDefaultAsync<DateTime?>(
                @"SELECT MIN(p.scheduled_payday)
                  FROM faculty_payroll p
                  JOIN faculty f ON f.faculty_id = p.faculty_id
                  WHERE f.user_id = @UserId
                    AND f.deleted_at IS NULL
                    AND (@CollegeId IS NULL OR f.college_id = @CollegeId)
                    AND p.scheduled_payday >= CURDATE()",
                new { UserId = actorId, CollegeId = collegeId });

            var latestPayslip = allPayslips.FirstOrDefault(r => string.Equals((string?)r.status, "Paid", StringComparison.OrdinalIgnoreCase));
            var latestAny = allPayslips.FirstOrDefault();
            if (!releasedOnly && !nextScheduled.HasValue && latestPayslip is not null && DateTime.TryParse((string?)latestPayslip.scheduledPayday, CultureInfo.InvariantCulture, DateTimeStyles.None, out var lastPayday))
            {
                var nextMonth = lastPayday.AddMonths(1);
                nextScheduled = new DateTime(nextMonth.Year, nextMonth.Month, Math.Min(lastPayday.Day, DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month)));
            }

            var currentMonthKey = DateTime.UtcNow.ToString("yyyy-MM", CultureInfo.InvariantCulture);
            var currentMonthPayslip = allPayslips.FirstOrDefault(r => string.Equals((string?)r.payrollMonth, currentMonthKey, StringComparison.Ordinal));

            IEnumerable<dynamic> filtered = allPayslips;
            if (!string.IsNullOrWhiteSpace(month) && !string.Equals(month, "all", StringComparison.OrdinalIgnoreCase))
            {
                var m = Month(month).ToString("yyyy-MM", CultureInfo.InvariantCulture);
                filtered = filtered.Where(r => string.Equals((string?)r.payrollMonth, m, StringComparison.Ordinal));
            }
            else if (year.HasValue)
            {
                var prefix = $"{year.Value:D4}-";
                filtered = filtered.Where(r => ((string?)r.payrollMonth ?? "").StartsWith(prefix, StringComparison.Ordinal));
            }

            return Ok(new
            {
                success = true,
                message = "My payroll summary retrieved successfully.",
                data = new
                {
                    currentMonthSalary = currentMonthPayslip,
                    lastPaidSalary = latestPayslip,
                    paymentStatus = (string?)(currentMonthPayslip?.status ?? latestPayslip?.status ?? latestAny?.status),
                    nextExpectedSalaryDate = nextScheduled?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    payslips = filtered.ToList()
                }
            });
        }
        catch (ArgumentException ex) { return BadRequest(new { success = false, message = ex.Message }); }
        catch (MySqlException ex) { return Error(ex); }
    }
    // Minimal active roster for salary entry without granting access to HR profiles.
    [HttpGet("employees")]
    public async Task<IActionResult> Employees(CancellationToken ct)
    {
        if (!CanManage()) return Forbid();
        var college = CollegeDataScope.Resolve(HttpContext, required: true);
        await using var db = Db();
        var data = await db.QueryAsync(new CommandDefinition("""
            SELECT f.faculty_id AS facultyId, f.faculty_code AS employeeId,
                   f.faculty_name AS fullName, d.department_name AS department,
                   f.designation, f.employment_type AS employmentType,
                   CASE WHEN f.status=1 THEN 'Active' ELSE 'Inactive' END AS employmentStatus
            FROM faculty f
            LEFT JOIN departments d ON d.department_id=f.department_id AND d.college_id=f.college_id
                AND d.deleted_at IS NULL
            WHERE f.college_id=@college AND f.status=1 AND f.deleted_at IS NULL
            ORDER BY f.faculty_name,f.faculty_id
            """, new { college }, cancellationToken: ct));
        return Ok(new { success=true, data });
    }
    [HttpGet("{payrollId:long}")]
    public async Task<IActionResult> GetById(long payrollId)
    {
        if(payrollId<=0)return BadRequest(new{success=false,message="Invalid payroll ID."});
        try{var row=(await Read(null,"DETAIL",payrollId)).FirstOrDefault();return row is null?NotFound(new{success=false,message="Payroll record not found."}):Ok(new{success=true,message="Payroll record retrieved successfully.",data=row});}
        catch(MySqlException ex){return Error(ex);}
    }

    [HttpGet("{payrollId:long}/payslip/pdf")]
    public async Task<IActionResult> PayslipPdf(long payrollId)
    {
        if (payrollId <= 0) return BadRequest(new { success = false, message = "Invalid payroll ID." });
        try
        {
            var row = (await Read(null, "DETAIL", payrollId)).FirstOrDefault();
            if (row is null) return NotFound(new { success = false, message = "Payroll record not found." });
            if (!string.Equals(Convert.ToString(row.status), "PAID", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = "Payslip is available only after payment confirmation." });
            return File(BTech.Services.FacultyPayslipPdf.Create(row), "application/pdf", $"payslip-{payrollId}.pdf");
        }
        catch (MySqlException ex) { return Error(ex); }
    }
    [HttpPost("salary-records")] public Task<IActionResult> CreateSalary([FromBody]PayrollSalaryRequest request)=>Save(null,request);
    [HttpPut("{payrollId:long}/salary")] public Task<IActionResult> UpdateSalary(long payrollId,[FromBody]PayrollSalaryRequest request)=>Save(payrollId,request);
    private async Task<IActionResult> Save(long? id,PayrollSalaryRequest request)
    {
        if(!CanManage())return Forbid();
        try
        {
            var m=Month(request.PayrollMonth);
            if(id is <= 0 || (id.HasValue && request.RevisionNo is not > 0) ||
                decimal.Round(request.GrossSalary,2)!=request.GrossSalary || decimal.Round(request.Deductions,2)!=request.Deductions ||
                request.FacultyId<=0||request.PayDate.Date<m||request.Deductions>request.GrossSalary||request.GrossSalary<0||request.Deductions<0 ||
                new[] { request.BasicSalary, request.Hra, request.Da, request.ConveyanceAllowance, request.MedicalAllowance, request.OtherAllowances,
                        request.Pf, request.ProfessionalTax, request.Tds, request.Esi, request.OtherDeductions }.Any(v => v is < 0))
                return BadRequest(new{success=false,message="Valid faculty, payday and non-negative amounts are required."});
            var college=College(request.CollegeId);if(college is null)return BadRequest(new{success=false,message="Select a college."});
            await using var c=Db();await c.OpenAsync();
            var payrollId=await c.QuerySingleAsync<long>("sp_payroll_save",new{p_id=id,p_college=college,p_faculty=request.FacultyId,p_month=m,p_gross=request.GrossSalary,p_deductions=request.Deductions,p_payday=request.PayDate.Date,p_revision=request.RevisionNo,p_actor=CollegeDataScope.Actor(HttpContext)},commandType:CommandType.StoredProcedure);
            if (request.StructureId.HasValue || request.BasicSalary.HasValue || request.Hra.HasValue || request.Da.HasValue ||
                request.ConveyanceAllowance.HasValue || request.MedicalAllowance.HasValue || request.OtherAllowances.HasValue ||
                request.Pf.HasValue || request.ProfessionalTax.HasValue || request.Tds.HasValue || request.Esi.HasValue ||
                request.OtherDeductions.HasValue)
            {
                await c.ExecuteAsync(
                    @"UPDATE faculty_payroll
                      SET structure_id = @StructureId,
                          basic_salary = @BasicSalary,
                          hra = @Hra,
                          da = @Da,
                          conveyance_allowance = @ConveyanceAllowance,
                          medical_allowance = @MedicalAllowance,
                          other_allowances = @OtherAllowances,
                          pf = @Pf,
                          professional_tax = @ProfessionalTax,
                          tds = @Tds,
                          esi = @Esi,
                          other_deductions = @OtherDeductions
                      WHERE payroll_id = @PayrollId",
                    new
                    {
                        PayrollId = payrollId,
                        request.StructureId,
                        request.BasicSalary,
                        request.Hra,
                        request.Da,
                        request.ConveyanceAllowance,
                        request.MedicalAllowance,
                        request.OtherAllowances,
                        request.Pf,
                        request.ProfessionalTax,
                        request.Tds,
                        request.Esi,
                        request.OtherDeductions
                    });
            }
            var row=(await Read(null,"DETAIL",payrollId)).First();
            return StatusCode(id.HasValue?200:201,new{success=true,message=id.HasValue?"Salary updated successfully.":"Salary created successfully.",data=row});
        }
        catch(ArgumentException ex){return BadRequest(new{success=false,message=ex.Message});}
        catch(MySqlException ex){return Error(ex);}
    }
    [HttpPost("{payrollId:long}/process")] public Task<IActionResult> Process(long payrollId,[FromBody]PayrollRevisionRequest request,[FromQuery]long? collegeId=null)=>Change(payrollId,"PROCESS",request.RevisionNo,null,null,collegeId);
    [HttpPost("{payrollId:long}/confirm-payment")] public Task<IActionResult> Pay(long payrollId,[FromBody]PayrollPaymentRequest request,[FromQuery]long? collegeId=null)=>Change(payrollId,"PAY",request.RevisionNo,null,request.PaymentReference,collegeId);
    [HttpPut("{payrollId:long}/release-hold")] public Task<IActionResult> ReleaseHold(long payrollId,[FromBody]PayrollRevisionRequest request,[FromQuery]long? collegeId=null)=>Change(payrollId,"RELEASE_HOLD",request.RevisionNo,null,null,collegeId);
    [HttpPut("{payrollId:long}/hold")]
    public async Task<IActionResult> Hold(long payrollId,[FromBody]FacultyPayrollHoldRequest request,[FromQuery]long? collegeId=null)
    {
        if(!CanManage())return Forbid();
        if(string.IsNullOrWhiteSpace(request.Reason))return BadRequest(new{success=false,message="Hold reason required."});
        if(request.RevisionNo.HasValue)
            return await Change(payrollId,"HOLD",request.RevisionNo.Value,request.Reason.Trim(),null,collegeId);
        if (Accountant())
            return BadRequest(new { success = false, message = "Payroll revision required. Refresh the register." });
        try{var row=(await Read(null,"DETAIL",payrollId,requestedCollegeId:collegeId)).FirstOrDefault();return row is null?NotFound(new{success=false,message="Payroll not found."}):await Change(payrollId,"HOLD",Convert.ToInt32(row.revisionNo),request.Reason.Trim(),null,collegeId);}
        catch(MySqlException ex){return Error(ex);}
    }
    private async Task<IActionResult> Change(long id,string action,int revision,string? reason,string? reference,long? requestedCollegeId=null)
    {
        if(!CanManage())return Forbid();
        if(id<=0||revision<=0||action=="PAY"&&string.IsNullOrWhiteSpace(reference))return BadRequest(new{success=false,message="Valid payroll ID, revision and payment reference required."});
        try
        {
            var college=College(requestedCollegeId);if(college is null)return BadRequest(new{success=false,message="Select a college."});
            await using var c=Db();await c.OpenAsync();
            await c.QuerySingleAsync("sp_payroll_transition",new{p_id=id,p_college=college,p_actor=CollegeDataScope.Actor(HttpContext),p_action=action,p_reason=reason,p_reference=reference?.Trim(),p_revision=revision},commandType:CommandType.StoredProcedure);
            var row=(await Read(null,"DETAIL",id)).First();
            if (action == "PAY")
            {
                await ApplyAdvanceRecoveryAsync(c, college.Value, Convert.ToInt64(row.facultyId ?? row.FacultyId ?? 0));
                await SendPayslipEmailAsync(row);
                await PublishPayslipNotificationAsync(row, college.Value, CollegeDataScope.Actor(HttpContext));
            }
            _log.LogInformation("Payroll {Action} id={PayrollId} college={CollegeId} correlation={CorrelationId}",action,id,college,HttpContext.TraceIdentifier);
            return Ok(new{success=true,message="Payroll status updated successfully.",data=row});
        }
        catch(MySqlException ex){return Error(ex);}
    }

    private async Task ApplyAdvanceRecoveryAsync(MySqlConnection c, long collegeId, long facultyId)
    {
        if (facultyId <= 0) return;
        await c.ExecuteAsync(
            @"UPDATE payroll_salary_advances
              SET balance_amount = GREATEST(0, balance_amount - LEAST(monthly_deduction, balance_amount))
              WHERE college_id = @CollegeId AND faculty_id = @FacultyId AND status = 'Approved' AND balance_amount > 0",
            new { CollegeId = collegeId, FacultyId = facultyId });
    }

    private async Task PublishPayslipNotificationAsync(dynamic row, long college, long? actor)
    {
        var facultyId = Convert.ToInt64(row.facultyId ?? row.FacultyId ?? 0);
        if (facultyId <= 0) return;
        await using var c = Db(); await c.OpenAsync();
        await c.ExecuteAsync(@"INSERT INTO faculty_module_notifications
            (college_id,faculty_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
            VALUES(@CollegeId,@FacultyId,'payslips','Payslip published',
            'Your payslip is now available in the Faculty Payroll portal.',
            '/faculty-portal/payslips','payslip',@PayrollId,@Actor)", new {
                CollegeId = college, FacultyId = facultyId, PayrollId = Convert.ToInt64(row.payrollId ?? row.PayrollId ?? 0), Actor = actor
            });
    }

    private async Task SendPayslipEmailAsync(dynamic row)
    {
        try
        {
            var email = Convert.ToString(row.email ?? row.facultyEmail ?? row.employeeEmail);
            if (string.IsNullOrWhiteSpace(email)) return;
            var name = Convert.ToString(row.fullName) ?? "Faculty member";
            var month = Convert.ToString(row.payrollMonth) ?? "the payroll period";
            var net = Convert.ToString(row.netSalary) ?? "-";
            await _emailService.SendEmailAsync(email, $"Faculty payslip - {month}", $"<p>Dear {System.Net.WebUtility.HtmlEncode(name)},</p><p>Your salary payment for <strong>{System.Net.WebUtility.HtmlEncode(month)}</strong> has been confirmed.</p><p><strong>Net salary:</strong> {System.Net.WebUtility.HtmlEncode(net)}</p><p>Your payslip is now available in the Faculty Payroll portal.</p>");
        }
        catch (Exception ex) { _log.LogWarning(ex, "Payslip email delivery failed. CorrelationId={CorrelationId}", HttpContext.TraceIdentifier); }
    }
    [HttpPost("{payrollId:long}/send-email")]
    public async Task<IActionResult> SendEmail(long payrollId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        if (payrollId <= 0) return BadRequest(new { success = false, message = "Invalid payroll ID." });
        try
        {
            var row = (await Read(null, "DETAIL", payrollId, requestedCollegeId: collegeId)).FirstOrDefault();
            if (row is null) return NotFound(new { success = false, message = "Payroll record not found." });
            if (!string.Equals(Convert.ToString(row.status), "PAID", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = "Payslip email can only be sent after payment confirmation." });
            var email = Convert.ToString(row.email);
            if (string.IsNullOrWhiteSpace(email))
                return BadRequest(new { success = false, message = "No email address found for this employee." });
            await SendPayslipEmailAsync(row);
            return Ok(new { success = true, message = $"Payslip email sent to {email}." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    public sealed class BulkPayrollActionRequest
    {
        public long? CollegeId { get; set; }
        public List<long> PayrollIds { get; set; } = new();
        public string? PaymentReference { get; set; }
    }

    [HttpPost("confirm-payment-bulk")]
    public async Task<IActionResult> ConfirmPaymentBulk([FromBody] BulkPayrollActionRequest request, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var ids = (request?.PayrollIds ?? new List<long>()).Where(id => id > 0).Distinct().ToList();
        if (ids.Count == 0) return BadRequest(new { success = false, message = "Select at least one payroll record." });
        var college = College(collegeId ?? request?.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        var actor = CollegeDataScope.Actor(HttpContext);
        var baseRef = string.IsNullOrWhiteSpace(request?.PaymentReference) ? $"BULK-{DateTime.UtcNow:yyyyMMddHHmm}" : request!.PaymentReference!.Trim();
        int confirmed = 0, skipped = 0;
        try
        {
            await using var c = Db(); await c.OpenAsync();
            foreach (var id in ids)
            {
                var row = (await Read(null, "DETAIL", id, requestedCollegeId: college)).FirstOrDefault();
                if (row is null || !string.Equals(Convert.ToString(row.status), "PROCESSED", StringComparison.OrdinalIgnoreCase))
                {
                    skipped++;
                    continue;
                }
                int rev = Convert.ToInt32(row.revisionNo);
                await c.QuerySingleAsync("sp_payroll_transition", new { p_id = id, p_college = college, p_actor = actor, p_action = "PAY", p_reason = (string?)null, p_reference = $"{baseRef}-{id}", p_revision = rev }, commandType: CommandType.StoredProcedure);
                var updated = (await Read(null, "DETAIL", id, requestedCollegeId: college)).First();
                await ApplyAdvanceRecoveryAsync(c, college.Value, Convert.ToInt64(updated.facultyId ?? updated.FacultyId ?? 0));
                await SendPayslipEmailAsync(updated);
                await PublishPayslipNotificationAsync(updated, college.Value, actor);
                confirmed++;
            }
            return Ok(new { success = true, message = $"Confirmed payment for {confirmed} record(s)." + (skipped > 0 ? $" Skipped {skipped} non-processed record(s)." : ""), data = new { confirmedCount = confirmed, skippedCount = skipped } });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("send-email-bulk")]
    public async Task<IActionResult> SendEmailBulk([FromBody] BulkPayrollActionRequest request, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var ids = (request?.PayrollIds ?? new List<long>()).Where(id => id > 0).Distinct().ToList();
        if (ids.Count == 0) return BadRequest(new { success = false, message = "Select at least one payslip." });
        var college = College(collegeId ?? request?.CollegeId);
        int sent = 0, skipped = 0;
        try
        {
            foreach (var id in ids)
            {
                var row = (await Read(null, "DETAIL", id, requestedCollegeId: college)).FirstOrDefault();
                if (row is null || !string.Equals(Convert.ToString(row.status), "PAID", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(Convert.ToString(row.email)))
                {
                    skipped++;
                    continue;
                }
                await SendPayslipEmailAsync(row);
                sent++;
            }
            return Ok(new { success = true, message = $"Sent payslip email to {sent} employee(s)." + (skipped > 0 ? $" Skipped {skipped} record(s)." : ""), data = new { sentCount = sent, skippedCount = skipped } });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("salary-structures")]
    public async Task<IActionResult> GetSalaryStructures([FromQuery] bool includeInactive = false)
    {
        try
        {
            var college = College();
            if (college is null) return BadRequest(new { success = false, message = "Select a college." });
            await using var c = Db(); await c.OpenAsync();
            var rows = await c.QueryAsync(
                @"SELECT s.structure_id AS structureId, s.college_id AS collegeId, s.structure_name AS structureName,
                         s.staff_type AS staffType, s.department, s.designation,
                         s.basic_pay AS basicPay, s.hra, s.da,
                         s.conveyance_allowance AS conveyanceAllowance,
                         s.medical_allowance AS medicalAllowance,
                         s.other_allowance AS otherAllowance,
                         s.pf, s.professional_tax AS professionalTax, s.tds, s.esi,
                         s.other_deductions AS otherDeductions,
                         s.gross_salary AS grossSalary, s.total_deductions AS totalDeductions,
                         s.net_salary AS netSalary, s.is_active AS isActive,
                         (SELECT COUNT(*) FROM payroll_salary_assignments a
                          WHERE a.college_id = s.college_id AND a.structure_id = s.structure_id AND a.status = 'Active') AS assignedCount
                  FROM payroll_salary_structures s
                  WHERE s.college_id = @CollegeId AND s.deleted_at IS NULL
                    AND (@IncludeInactive = 1 OR s.is_active = 1)
                  ORDER BY s.structure_id DESC",
                new { CollegeId = college, IncludeInactive = includeInactive ? 1 : 0 });
            return Ok(new { success = true, message = "Salary structures retrieved successfully.", data = rows });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("salary-structures")]
    public async Task<IActionResult> CreateSalaryStructure([FromBody] SalaryStructureRequest request)
    {
        if (!CanManage()) return Forbid();
        var college = College(request.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        var gross = request.BasicPay + request.Hra + request.Da + request.ConveyanceAllowance + request.MedicalAllowance + request.OtherAllowance;
        var deductions = request.Pf + request.ProfessionalTax + request.Tds + request.Esi + request.OtherDeductions;
        if (deductions > gross) return BadRequest(new { success = false, message = "Total deductions cannot exceed gross salary." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var id = await c.QuerySingleAsync<long>(
                @"INSERT INTO payroll_salary_structures
                  (college_id, structure_name, staff_type, department, designation,
                   basic_pay, hra, da, conveyance_allowance, medical_allowance, other_allowance,
                   pf, professional_tax, tds, esi, other_deductions,
                   gross_salary, total_deductions, net_salary, is_active, created_by)
                  VALUES
                  (@CollegeId, @StructureName, @StaffType, @Department, @Designation,
                   @BasicPay, @Hra, @Da, @ConveyanceAllowance, @MedicalAllowance, @OtherAllowance,
                   @Pf, @ProfessionalTax, @Tds, @Esi, @OtherDeductions,
                   @Gross, @Deductions, @Net, @IsActive, @Actor);
                  SELECT LAST_INSERT_ID();",
                new
                {
                    CollegeId = college,
                    StructureName = request.StructureName.Trim(),
                    StaffType = string.IsNullOrWhiteSpace(request.StaffType) ? "Teaching" : request.StaffType.Trim(),
                    Department = request.Department?.Trim(),
                    Designation = request.Designation?.Trim(),
                    request.BasicPay, request.Hra, request.Da, request.ConveyanceAllowance, request.MedicalAllowance, request.OtherAllowance,
                    request.Pf, request.ProfessionalTax, request.Tds, request.Esi, request.OtherDeductions,
                    Gross = gross, Deductions = deductions, Net = gross - deductions,
                    IsActive = request.IsActive ? 1 : 0,
                    Actor = CollegeDataScope.Actor(HttpContext)
                });
            return StatusCode(201, new { success = true, message = "Salary structure created successfully.", data = new { structureId = id } });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPut("salary-structures/{structureId:long}")]
    public async Task<IActionResult> UpdateSalaryStructure(long structureId, [FromBody] SalaryStructureRequest request)
    {
        if (!CanManage()) return Forbid();
        var college = College(request.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        var gross = request.BasicPay + request.Hra + request.Da + request.ConveyanceAllowance + request.MedicalAllowance + request.OtherAllowance;
        var deductions = request.Pf + request.ProfessionalTax + request.Tds + request.Esi + request.OtherDeductions;
        if (deductions > gross) return BadRequest(new { success = false, message = "Total deductions cannot exceed gross salary." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var affected = await c.ExecuteAsync(
                @"UPDATE payroll_salary_structures
                  SET structure_name = @StructureName, staff_type = @StaffType, department = @Department, designation = @Designation,
                      basic_pay = @BasicPay, hra = @Hra, da = @Da, conveyance_allowance = @ConveyanceAllowance,
                      medical_allowance = @MedicalAllowance, other_allowance = @OtherAllowance,
                      pf = @Pf, professional_tax = @ProfessionalTax, tds = @Tds, esi = @Esi, other_deductions = @OtherDeductions,
                      gross_salary = @Gross, total_deductions = @Deductions, net_salary = @Net, is_active = @IsActive
                  WHERE structure_id = @StructureId AND college_id = @CollegeId AND deleted_at IS NULL",
                new
                {
                    StructureId = structureId, CollegeId = college,
                    StructureName = request.StructureName.Trim(),
                    StaffType = string.IsNullOrWhiteSpace(request.StaffType) ? "Teaching" : request.StaffType.Trim(),
                    Department = request.Department?.Trim(),
                    Designation = request.Designation?.Trim(),
                    request.BasicPay, request.Hra, request.Da, request.ConveyanceAllowance, request.MedicalAllowance, request.OtherAllowance,
                    request.Pf, request.ProfessionalTax, request.Tds, request.Esi, request.OtherDeductions,
                    Gross = gross, Deductions = deductions, Net = gross - deductions,
                    IsActive = request.IsActive ? 1 : 0
                });
            if (affected == 0) return NotFound(new { success = false, message = "Salary structure not found." });
            return Ok(new { success = true, message = "Salary structure updated successfully." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpDelete("salary-structures/{structureId:long}")]
    public async Task<IActionResult> DeleteSalaryStructure(long structureId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var affected = await c.ExecuteAsync(
                @"UPDATE payroll_salary_structures SET deleted_at = UTC_TIMESTAMP(), is_active = 0
                  WHERE structure_id = @StructureId AND college_id = @CollegeId AND deleted_at IS NULL",
                new { StructureId = structureId, CollegeId = college });
            if (affected == 0) return NotFound(new { success = false, message = "Salary structure not found." });
            return Ok(new { success = true, message = "Salary structure deleted successfully." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("salary-assignments")]
    public async Task<IActionResult> GetSalaryAssignments()
    {
        try
        {
            var college = College();
            if (college is null) return BadRequest(new { success = false, message = "Select a college." });
            await using var c = Db(); await c.OpenAsync();
            var rows = await c.QueryAsync(
                @"SELECT a.assignment_id AS assignmentId, f.college_id AS collegeId, f.faculty_id AS facultyId,
                         f.faculty_code AS employeeId, f.faculty_name AS fullName, f.designation, f.official_email AS email,
                         d.department_name AS department,
                         CASE WHEN UPPER(COALESCE(f.employment_type,'')) LIKE '%NON%' THEN 'Non-Teaching' ELSE 'Teaching' END AS type,
                         a.structure_id AS structureId, s.structure_name AS structureName,
                         COALESCE(a.basic_pay, 0) AS basicPay, COALESCE(a.hra, 0) AS hra, COALESCE(a.da, 0) AS da,
                         COALESCE(a.conveyance_allowance, 0) AS conveyanceAllowance,
                         COALESCE(a.medical_allowance, 0) AS medicalAllowance,
                         COALESCE(a.other_allowance, 0) AS otherAllowance,
                         COALESCE(a.pf, 0) AS pf, COALESCE(a.professional_tax, 0) AS professionalTax,
                         COALESCE(a.tds, 0) AS tds, COALESCE(a.esi, 0) AS esi,
                         COALESCE(a.other_deductions, 0) AS otherDeductions,
                         a.gross_salary AS grossSalary, a.total_deductions AS totalDeductions, a.net_salary AS netSalary,
                         a.bank_name AS bankName, a.bank_account_no AS bankAccountNo, a.ifsc_code AS ifscCode,
                         a.pan_number AS panNumber, a.uan_number AS uanNumber,
                         COALESCE(a.status, 'Unassigned') AS status
                  FROM faculty f
                  JOIN departments d ON d.department_id = f.department_id
                  LEFT JOIN payroll_salary_assignments a ON a.college_id = f.college_id AND a.faculty_id = f.faculty_id
                  LEFT JOIN payroll_salary_structures s ON s.structure_id = a.structure_id
                  WHERE f.college_id = @CollegeId AND f.deleted_at IS NULL AND f.status = 1
                  ORDER BY CASE WHEN a.assignment_id IS NULL THEN 1 ELSE 0 END, f.faculty_name ASC",
                new { CollegeId = college });
            return Ok(new { success = true, message = "Salary assignments retrieved successfully.", data = rows });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("salary-assignments")]
    public Task<IActionResult> SaveSalaryAssignment([FromBody] SalaryAssignmentRequest request) => UpsertSalaryAssignment(null, request);

    [HttpPut("salary-assignments/{assignmentId:long}")]
    public Task<IActionResult> UpdateSalaryAssignment(long assignmentId, [FromBody] SalaryAssignmentRequest request) => UpsertSalaryAssignment(assignmentId, request);

    private async Task<IActionResult> UpsertSalaryAssignment(long? assignmentId, SalaryAssignmentRequest request)
    {
        if (!CanManage()) return Forbid();
        var college = College(request.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        var gross = request.BasicPay + request.Hra + request.Da + request.ConveyanceAllowance + request.MedicalAllowance + request.OtherAllowance;
        var deductions = request.Pf + request.ProfessionalTax + request.Tds + request.Esi + request.OtherDeductions;
        if (deductions > gross) return BadRequest(new { success = false, message = "Total deductions cannot exceed gross salary." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var validFaculty = await c.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM faculty WHERE faculty_id = @FacultyId AND college_id = @CollegeId AND deleted_at IS NULL",
                new { request.FacultyId, CollegeId = college });
            if (validFaculty == 0) return BadRequest(new { success = false, message = "Selected employee does not belong to this college." });
            if (request.StructureId.HasValue)
            {
                var validStruct = await c.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM payroll_salary_structures WHERE structure_id = @StructureId AND college_id = @CollegeId AND deleted_at IS NULL",
                    new { request.StructureId, CollegeId = college });
                if (validStruct == 0) return BadRequest(new { success = false, message = "Selected salary structure does not belong to this college." });
            }
            var id = await c.QuerySingleAsync<long>(
                @"INSERT INTO payroll_salary_assignments
                  (college_id, faculty_id, structure_id,
                   basic_pay, hra, da, conveyance_allowance, medical_allowance, other_allowance,
                   pf, professional_tax, tds, esi, other_deductions,
                   gross_salary, total_deductions, net_salary,
                   bank_name, bank_account_no, ifsc_code, pan_number, uan_number, status, created_by)
                  VALUES
                  (@CollegeId, @FacultyId, @StructureId,
                   @BasicPay, @Hra, @Da, @ConveyanceAllowance, @MedicalAllowance, @OtherAllowance,
                   @Pf, @ProfessionalTax, @Tds, @Esi, @OtherDeductions,
                   @Gross, @Deductions, @Net,
                   @BankName, @BankAccountNo, @IfscCode, @PanNumber, @UanNumber, @Status, @Actor)
                  ON DUPLICATE KEY UPDATE
                   structure_id = VALUES(structure_id),
                   basic_pay = VALUES(basic_pay), hra = VALUES(hra), da = VALUES(da),
                   conveyance_allowance = VALUES(conveyance_allowance), medical_allowance = VALUES(medical_allowance),
                   other_allowance = VALUES(other_allowance),
                   pf = VALUES(pf), professional_tax = VALUES(professional_tax), tds = VALUES(tds),
                   esi = VALUES(esi), other_deductions = VALUES(other_deductions),
                   gross_salary = VALUES(gross_salary), total_deductions = VALUES(total_deductions), net_salary = VALUES(net_salary),
                   bank_name = VALUES(bank_name), bank_account_no = VALUES(bank_account_no), ifsc_code = VALUES(ifsc_code),
                   pan_number = VALUES(pan_number), uan_number = VALUES(uan_number), status = VALUES(status);
                  SELECT assignment_id FROM payroll_salary_assignments WHERE college_id = @CollegeId AND faculty_id = @FacultyId LIMIT 1;",
                new
                {
                    AssignmentId = assignmentId, CollegeId = college, request.FacultyId, request.StructureId,
                    request.BasicPay, request.Hra, request.Da, request.ConveyanceAllowance, request.MedicalAllowance, request.OtherAllowance,
                    request.Pf, request.ProfessionalTax, request.Tds, request.Esi, request.OtherDeductions,
                    Gross = gross, Deductions = deductions, Net = gross - deductions,
                    BankName = request.BankName?.Trim(), BankAccountNo = request.BankAccountNo?.Trim(),
                    IfscCode = request.IfscCode?.Trim().ToUpperInvariant(), PanNumber = request.PanNumber?.Trim().ToUpperInvariant(),
                    UanNumber = request.UanNumber?.Trim(),
                    Status = string.Equals(request.Status, "Inactive", StringComparison.OrdinalIgnoreCase) ? "Inactive" : "Active",
                    Actor = CollegeDataScope.Actor(HttpContext)
                });
            return Ok(new { success = true, message = "Salary assignment saved successfully.", data = new { assignmentId = id } });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("salary-assignments/{assignmentId:long}/status")]
    public async Task<IActionResult> UpdateSalaryAssignmentStatus(long assignmentId, [FromBody] FacultySalaryAssignmentStatusRequest request, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        var status = string.Equals(request.Status, "Inactive", StringComparison.OrdinalIgnoreCase) ? "Inactive" : "Active";
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var affected = await c.ExecuteAsync(
                "UPDATE payroll_salary_assignments SET status = @Status WHERE assignment_id = @AssignmentId AND college_id = @CollegeId",
                new { Status = status, AssignmentId = assignmentId, CollegeId = college });
            if (affected == 0) return NotFound(new { success = false, message = "Salary assignment not found." });
            return Ok(new { success = true, message = $"Salary assignment marked {status}." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("payslips/generate-bulk")]
    public async Task<IActionResult> GenerateBulkPayslips([FromBody] BulkGeneratePayslipsRequest request)
    {
        if (!CanManage()) return Forbid();
        try
        {
            var monthDate = Month(request.PayrollMonth);
            var college = College(request.CollegeId);
            if (college is null) return BadRequest(new { success = false, message = "Select a college." });
            var payDate = (request.PayDate ?? new DateTime(monthDate.Year, monthDate.Month, DateTime.DaysInMonth(monthDate.Year, monthDate.Month))).Date;
            if (payDate < monthDate) return BadRequest(new { success = false, message = "Pay date must be on or after the start of the payroll month." });
            var actor = CollegeDataScope.Actor(HttpContext);

            await using var c = Db(); await c.OpenAsync();
            var assignments = (await c.QueryAsync(
                @"SELECT a.*
                  FROM payroll_salary_assignments a
                  JOIN faculty f ON f.faculty_id = a.faculty_id AND f.college_id = a.college_id
                  WHERE a.college_id = @CollegeId AND a.status = 'Active' AND f.deleted_at IS NULL AND f.status = 1",
                new { CollegeId = college })).ToList();

            if (request.FacultyIds is { Count: > 0 })
            {
                var filter = request.FacultyIds.ToHashSet();
                assignments = assignments.Where(a => filter.Contains(Convert.ToInt64(a.faculty_id))).ToList();
            }

            if (assignments.Count == 0)
                return BadRequest(new { success = false, message = "No active salary assignments found to generate payroll." });

            var existingFacultyIds = (await c.QueryAsync<long>(
                @"SELECT p.faculty_id FROM faculty_payroll p
                  JOIN faculty f ON f.faculty_id = p.faculty_id
                  WHERE f.college_id = @CollegeId AND p.payroll_month = @Month",
                new { CollegeId = college, Month = monthDate })).ToHashSet();

            var monthKey = monthDate.ToString("yyyy-MM", CultureInfo.InvariantCulture);
            var bonusByFaculty = (await c.QueryAsync(
                @"SELECT faculty_id AS facultyId, COALESCE(SUM(amount), 0) AS totalBonus
                  FROM payroll_bonuses
                  WHERE college_id = @CollegeId AND payroll_month = @MonthKey AND status = 'Approved'
                  GROUP BY faculty_id",
                new { CollegeId = college, MonthKey = monthKey }))
                .ToDictionary(b => Convert.ToInt64(b.facultyId), b => Convert.ToDecimal(b.totalBonus));

            var advanceByFaculty = (await c.QueryAsync(
                @"SELECT faculty_id AS facultyId, COALESCE(SUM(LEAST(monthly_deduction, balance_amount)), 0) AS totalEmi
                  FROM payroll_salary_advances
                  WHERE college_id = @CollegeId AND status = 'Approved' AND balance_amount > 0
                  GROUP BY faculty_id",
                new { CollegeId = college }))
                .ToDictionary(a => Convert.ToInt64(a.facultyId), a => Convert.ToDecimal(a.totalEmi));

            var created = 0;
            var skipped = 0;
            foreach (var a in assignments)
            {
                long facultyId = Convert.ToInt64(a.faculty_id);
                if (existingFacultyIds.Contains(facultyId)) { skipped++; continue; }

                decimal bonus = bonusByFaculty.GetValueOrDefault(facultyId);
                decimal gross = Convert.ToDecimal(a.gross_salary) + bonus;
                decimal baseDeductions = Convert.ToDecimal(a.total_deductions);
                decimal rawEmi = advanceByFaculty.GetValueOrDefault(facultyId);
                decimal advanceEmi = Math.Min(rawEmi, Math.Max(0m, gross - baseDeductions));
                decimal deductions = baseDeductions + advanceEmi;
                var payrollId = await c.QuerySingleAsync<long>(
                    "sp_payroll_save",
                    new { p_id = (long?)null, p_college = college, p_faculty = facultyId, p_month = monthDate, p_gross = gross, p_deductions = deductions, p_payday = payDate, p_revision = (int?)null, p_actor = actor },
                    commandType: CommandType.StoredProcedure);

                await c.ExecuteAsync(
                    @"UPDATE faculty_payroll
                      SET structure_id = @StructureId, basic_salary = @BasicSalary, hra = @Hra, da = @Da,
                          conveyance_allowance = @Conveyance, medical_allowance = @Medical, other_allowances = @OtherAllowance,
                          pf = @Pf, professional_tax = @Pt, tds = @Tds, esi = @Esi, other_deductions = @OtherDed
                      WHERE payroll_id = @PayrollId",
                    new
                    {
                        PayrollId = payrollId,
                        StructureId = (long?)a.structure_id,
                        BasicSalary = Convert.ToDecimal(a.basic_pay),
                        Hra = Convert.ToDecimal(a.hra),
                        Da = Convert.ToDecimal(a.da),
                        Conveyance = Convert.ToDecimal(a.conveyance_allowance),
                        Medical = Convert.ToDecimal(a.medical_allowance),
                        OtherAllowance = Convert.ToDecimal(a.other_allowance) + bonus,
                        Pf = Convert.ToDecimal(a.pf),
                        Pt = Convert.ToDecimal(a.professional_tax),
                        Tds = Convert.ToDecimal(a.tds),
                        Esi = Convert.ToDecimal(a.esi),
                        OtherDed = Convert.ToDecimal(a.other_deductions) + advanceEmi
                    });
                created++;
            }

            return Ok(new
            {
                success = true,
                message = $"Generated {created} payroll record(s)" + (skipped > 0 ? $" ({skipped} already existed for {request.PayrollMonth})." : "."),
                data = new { created, skipped }
            });
        }
        catch (ArgumentException ex) { return BadRequest(new { success = false, message = ex.Message }); }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("revisions")]
    public async Task<IActionResult> GetRevisions()
    {
        try
        {
            var college = College();
            if (college is null) return BadRequest(new { success = false, message = "Select a college." });
            await using var c = Db(); await c.OpenAsync();
            var rows = await c.QueryAsync(
                @"SELECT r.revision_id AS revisionId, r.college_id AS collegeId, r.faculty_id AS facultyId,
                         f.faculty_code AS employeeId, f.faculty_name AS fullName, d.department_name AS department,
                         r.previous_gross AS previousGross, r.new_gross AS newGross,
                         (r.new_gross - r.previous_gross) AS incrementAmount,
                         ROUND(CASE WHEN r.previous_gross > 0 THEN ((r.new_gross - r.previous_gross) / r.previous_gross) * 100 ELSE 0 END, 2) AS incrementPercent,
                         DATE_FORMAT(r.effective_from, '%Y-%m-%d') AS effectiveFrom,
                         r.reason, r.status, r.approved_at AS approvedAt, r.created_at AS createdAt
                  FROM payroll_salary_revisions r
                  JOIN faculty f ON f.faculty_id = r.faculty_id
                  JOIN departments d ON d.department_id = f.department_id
                  WHERE r.college_id = @CollegeId AND f.deleted_at IS NULL
                  ORDER BY r.revision_id DESC",
                new { CollegeId = college });
            return Ok(new { success = true, message = "Salary revisions retrieved successfully.", data = rows });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("revisions")]
    public async Task<IActionResult> CreateRevision([FromBody] FacultySalaryRevisionRequest request)
    {
        if (!CanManage()) return Forbid();
        var college = College(request.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        if (request.NewGross == request.PreviousGross)
            return BadRequest(new { success = false, message = "New gross salary must differ from previous gross salary." });
        var diff = request.NewGross - request.PreviousGross;
        var pct = request.PreviousGross > 0 ? Math.Round((diff / request.PreviousGross) * 100m, 2) : 0m;
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var id = await c.QuerySingleAsync<long>(
                @"INSERT INTO payroll_salary_revisions
                  (college_id, faculty_id, previous_gross, new_gross, increment_amount, increment_percent, effective_from, reason, status, created_by)
                  VALUES
                  (@CollegeId, @FacultyId, @PreviousGross, @NewGross, @Diff, @Pct, @EffectiveFrom, @Reason, 'Pending', @Actor);
                  SELECT LAST_INSERT_ID();",
                new { CollegeId = college, request.FacultyId, request.PreviousGross, request.NewGross, Diff = diff, Pct = pct, EffectiveFrom = request.EffectiveFrom.Date, Reason = request.Reason?.Trim() ?? "", Actor = CollegeDataScope.Actor(HttpContext) });
            return StatusCode(201, new { success = true, message = "Salary revision created.", data = new { revisionId = id } });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("revisions/{revisionId:long}/approve")]
    public async Task<IActionResult> ApproveRevision(long revisionId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            await using var tx = await c.BeginTransactionAsync();
            var rev = await c.QuerySingleOrDefaultAsync(
                "SELECT * FROM payroll_salary_revisions WHERE revision_id = @Id AND college_id = @CollegeId FOR UPDATE",
                new { Id = revisionId, CollegeId = college }, transaction: tx);
            if (rev is null) return NotFound(new { success = false, message = "Salary revision not found." });
            var curStatus = Convert.ToString(rev.status) ?? "";
            if (!string.Equals(curStatus, "Pending", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = $"Salary revision is already {curStatus}." });

            long facultyId = Convert.ToInt64(rev.faculty_id);
            var assignment = await c.QuerySingleOrDefaultAsync(
                "SELECT assignment_id, basic_pay, gross_salary, total_deductions FROM payroll_salary_assignments WHERE college_id = @CollegeId AND faculty_id = @FacultyId FOR UPDATE",
                new { CollegeId = college, FacultyId = facultyId }, transaction: tx);
            if (assignment is null)
                return BadRequest(new { success = false, message = "Assign a salary structure to this employee before approving a revision." });

            decimal delta = Convert.ToDecimal(rev.new_gross) - Convert.ToDecimal(rev.previous_gross);
            decimal newGross = Convert.ToDecimal(assignment.gross_salary) + delta;
            decimal totalDeductions = Convert.ToDecimal(assignment.total_deductions);
            if (newGross < totalDeductions)
                return BadRequest(new { success = false, message = "Revised gross salary cannot be less than current deductions." });

            await c.ExecuteAsync(
                "UPDATE payroll_salary_revisions SET status = 'Approved', approved_by = @Actor, approved_at = UTC_TIMESTAMP() WHERE revision_id = @Id AND college_id = @CollegeId",
                new { Actor = CollegeDataScope.Actor(HttpContext), Id = revisionId, CollegeId = college }, transaction: tx);

            await c.ExecuteAsync(
                @"UPDATE payroll_salary_assignments
                  SET basic_pay = GREATEST(0, basic_pay + @Delta),
                      gross_salary = @NewGross,
                      net_salary = @NewGross - total_deductions
                  WHERE assignment_id = @AssignmentId",
                new { Delta = delta, NewGross = newGross, AssignmentId = Convert.ToInt64(assignment.assignment_id) }, transaction: tx);

            await tx.CommitAsync();
            return Ok(new { success = true, message = "Salary revision approved and assignment updated." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("revisions/{revisionId:long}/reject")]
    public async Task<IActionResult> RejectRevision(long revisionId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var existing = await c.QuerySingleOrDefaultAsync<string?>(
                "SELECT status FROM payroll_salary_revisions WHERE revision_id = @Id AND college_id = @CollegeId",
                new { Id = revisionId, CollegeId = college });
            if (existing is null) return NotFound(new { success = false, message = "Salary revision not found." });
            if (!string.Equals(existing, "Pending", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = $"Salary revision is already {existing}." });

            await c.ExecuteAsync(
                "UPDATE payroll_salary_revisions SET status = 'Rejected', approved_by = @Actor, approved_at = UTC_TIMESTAMP() WHERE revision_id = @Id AND college_id = @CollegeId AND status = 'Pending'",
                new { Actor = CollegeDataScope.Actor(HttpContext), Id = revisionId, CollegeId = college });
            return Ok(new { success = true, message = "Salary revision rejected." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("bonuses")]
    public async Task<IActionResult> GetBonuses([FromQuery] string? month)
    {
        try
        {
            var college = College();
            if (college is null) return BadRequest(new { success = false, message = "Select a college." });
            await using var c = Db(); await c.OpenAsync();
            var rows = await c.QueryAsync(
                @"SELECT b.bonus_id AS bonusId, b.college_id AS collegeId, b.faculty_id AS facultyId,
                         f.faculty_code AS employeeId, f.faculty_name AS fullName, d.department_name AS department,
                         b.bonus_type AS bonusType, b.amount, b.payroll_month AS payrollMonth,
                         b.reason, b.status, b.approved_at AS approvedAt, b.created_at AS createdAt
                  FROM payroll_bonuses b
                  JOIN faculty f ON f.faculty_id = b.faculty_id
                  JOIN departments d ON d.department_id = f.department_id
                  WHERE b.college_id = @CollegeId AND f.deleted_at IS NULL
                    AND (@Month IS NULL OR @Month = '' OR b.payroll_month = @Month)
                  ORDER BY b.bonus_id DESC",
                new { CollegeId = college, Month = month });
            return Ok(new { success = true, message = "Bonuses retrieved successfully.", data = rows });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("bonuses")]
    public async Task<IActionResult> CreateBonus([FromBody] FacultyBonusRequest request)
    {
        if (!CanManage()) return Forbid();
        var college = College(request.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            Month(request.PayrollMonth);
            await using var c = Db(); await c.OpenAsync();
            var id = await c.QuerySingleAsync<long>(
                @"INSERT INTO payroll_bonuses
                  (college_id, faculty_id, bonus_type, amount, payroll_month, reason, status, created_by)
                  VALUES
                  (@CollegeId, @FacultyId, @BonusType, @Amount, @PayrollMonth, @Reason, 'Pending', @Actor);
                  SELECT LAST_INSERT_ID();",
                new { CollegeId = college, request.FacultyId, BonusType = request.BonusType.Trim(), request.Amount, request.PayrollMonth, Reason = request.Reason?.Trim() ?? "", Actor = CollegeDataScope.Actor(HttpContext) });
            return StatusCode(201, new { success = true, message = "Bonus created.", data = new { bonusId = id } });
        }
        catch (ArgumentException ex) { return BadRequest(new { success = false, message = ex.Message }); }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("bonuses/{bonusId:long}/approve")]
    public async Task<IActionResult> ApproveBonus(long bonusId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var existing = await c.QuerySingleOrDefaultAsync<string?>(
                "SELECT status FROM payroll_bonuses WHERE bonus_id = @Id AND college_id = @CollegeId",
                new { Id = bonusId, CollegeId = college });
            if (existing is null) return NotFound(new { success = false, message = "Bonus not found." });
            if (!string.Equals(existing, "Pending", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = $"Bonus is already {existing}." });

            await c.ExecuteAsync(
                "UPDATE payroll_bonuses SET status = 'Approved', approved_by = @Actor, approved_at = UTC_TIMESTAMP() WHERE bonus_id = @Id AND college_id = @CollegeId AND status = 'Pending'",
                new { Actor = CollegeDataScope.Actor(HttpContext), Id = bonusId, CollegeId = college });
            return Ok(new { success = true, message = "Bonus approved." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("bonuses/{bonusId:long}/reject")]
    public async Task<IActionResult> RejectBonus(long bonusId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var existing = await c.QuerySingleOrDefaultAsync<string?>(
                "SELECT status FROM payroll_bonuses WHERE bonus_id = @Id AND college_id = @CollegeId",
                new { Id = bonusId, CollegeId = college });
            if (existing is null) return NotFound(new { success = false, message = "Bonus not found." });
            if (!string.Equals(existing, "Pending", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = $"Bonus is already {existing}." });

            await c.ExecuteAsync(
                "UPDATE payroll_bonuses SET status = 'Rejected', approved_by = @Actor, approved_at = UTC_TIMESTAMP() WHERE bonus_id = @Id AND college_id = @CollegeId AND status = 'Pending'",
                new { Actor = CollegeDataScope.Actor(HttpContext), Id = bonusId, CollegeId = college });
            return Ok(new { success = true, message = "Bonus rejected." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("advances")]
    public async Task<IActionResult> GetAdvances()
    {
        try
        {
            var college = College();
            if (college is null) return BadRequest(new { success = false, message = "Select a college." });
            await using var c = Db(); await c.OpenAsync();
            var rows = await c.QueryAsync(
                @"SELECT a.advance_id AS advanceId, a.college_id AS collegeId, a.faculty_id AS facultyId,
                         f.faculty_code AS employeeId, f.faculty_name AS fullName, d.department_name AS department,
                         a.advance_type AS advanceType, a.amount, a.installments,
                         a.monthly_deduction AS monthlyDeduction, a.balance_amount AS balanceAmount,
                         a.reason, a.status, a.approved_at AS approvedAt, a.created_at AS createdAt
                  FROM payroll_salary_advances a
                  JOIN faculty f ON f.faculty_id = a.faculty_id
                  JOIN departments d ON d.department_id = f.department_id
                  WHERE a.college_id = @CollegeId AND f.deleted_at IS NULL
                  ORDER BY a.advance_id DESC",
                new { CollegeId = college });
            return Ok(new { success = true, message = "Salary advances retrieved successfully.", data = rows });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPost("advances")]
    public async Task<IActionResult> CreateAdvance([FromBody] FacultySalaryAdvanceRequest request)
    {
        if (!CanManage()) return Forbid();
        var college = College(request.CollegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        var monthly = Math.Round(request.Amount / request.Installments, 2);
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var id = await c.QuerySingleAsync<long>(
                @"INSERT INTO payroll_salary_advances
                  (college_id, faculty_id, advance_type, amount, installments, monthly_deduction, balance_amount, reason, status, created_by)
                  VALUES
                  (@CollegeId, @FacultyId, @AdvanceType, @Amount, @Installments, @Monthly, @Amount, @Reason, 'Pending', @Actor);
                  SELECT LAST_INSERT_ID();",
                new { CollegeId = college, request.FacultyId, AdvanceType = request.AdvanceType.Trim(), request.Amount, request.Installments, Monthly = monthly, Reason = request.Reason?.Trim(), Actor = CollegeDataScope.Actor(HttpContext) });
            return StatusCode(201, new { success = true, message = "Salary advance request created.", data = new { advanceId = id } });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("advances/{advanceId:long}/approve")]
    public async Task<IActionResult> ApproveAdvance(long advanceId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var existing = await c.QuerySingleOrDefaultAsync<string?>(
                "SELECT status FROM payroll_salary_advances WHERE advance_id = @Id AND college_id = @CollegeId",
                new { Id = advanceId, CollegeId = college });
            if (existing is null) return NotFound(new { success = false, message = "Salary advance not found." });
            if (!string.Equals(existing, "Pending", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = $"Salary advance is already {existing}." });

            await c.ExecuteAsync(
                "UPDATE payroll_salary_advances SET status = 'Approved', approved_by = @Actor, approved_at = UTC_TIMESTAMP() WHERE advance_id = @Id AND college_id = @CollegeId AND status = 'Pending'",
                new { Actor = CollegeDataScope.Actor(HttpContext), Id = advanceId, CollegeId = college });
            return Ok(new { success = true, message = "Salary advance approved." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpPatch("advances/{advanceId:long}/reject")]
    public async Task<IActionResult> RejectAdvance(long advanceId, [FromQuery] long? collegeId = null)
    {
        if (!CanManage()) return Forbid();
        var college = College(collegeId);
        if (college is null) return BadRequest(new { success = false, message = "Select a college." });
        try
        {
            await using var c = Db(); await c.OpenAsync();
            var existing = await c.QuerySingleOrDefaultAsync<string?>(
                "SELECT status FROM payroll_salary_advances WHERE advance_id = @Id AND college_id = @CollegeId",
                new { Id = advanceId, CollegeId = college });
            if (existing is null) return NotFound(new { success = false, message = "Salary advance not found." });
            if (!string.Equals(existing, "Pending", StringComparison.OrdinalIgnoreCase))
                return Conflict(new { success = false, message = $"Salary advance is already {existing}." });

            await c.ExecuteAsync(
                "UPDATE payroll_salary_advances SET status = 'Rejected', approved_by = @Actor, approved_at = UTC_TIMESTAMP() WHERE advance_id = @Id AND college_id = @CollegeId AND status = 'Pending'",
                new { Actor = CollegeDataScope.Actor(HttpContext), Id = advanceId, CollegeId = college });
            return Ok(new { success = true, message = "Salary advance rejected." });
        }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary([FromQuery] string? month)
    {
        try
        {
            static decimal Dec(object? v) => v is null or DBNull ? 0m : Convert.ToDecimal(v);
            var rows = await Read(month, "PROCESSING");
            decimal totalGross = rows.Sum(r => Dec(r.grossSalary));
            decimal totalDeductions = rows.Sum(r => Dec(r.deductions));
            decimal totalNet = rows.Sum(r => Dec(r.netSalary));
            var byStatus = rows.GroupBy(r => Convert.ToString(r.status) ?? "Unknown")
                .Select(g => new { status = g.Key, count = g.Count(), net = g.Sum(x => Dec(x.netSalary)) }).ToList();
            var byDepartment = rows.GroupBy(r => Convert.ToString(r.department) ?? "General")
                .Select(g => new
                {
                    department = g.Key,
                    count = g.Count(),
                    gross = g.Sum(x => Dec(x.grossSalary)),
                    deductions = g.Sum(x => Dec(x.deductions)),
                    net = g.Sum(x => Dec(x.netSalary))
                }).OrderByDescending(x => x.net).ToList();

            return Ok(new
            {
                success = true,
                message = "Payroll summary retrieved successfully.",
                data = new { totalCount = rows.Count, totalGross, totalDeductions, totalNet, byStatus, byDepartment }
            });
        }
        catch (ArgumentException ex) { return BadRequest(new { success = false, message = ex.Message }); }
        catch (MySqlException ex) { return Error(ex); }
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery]string? month)
    {
        try
        {
            var rows=await Read(month,"PAYSLIPS");using var wb=new XLWorkbook();var ws=wb.Worksheets.Add("Released Payslips");
            var heads=new[]{"Employee","Month","Payday","Paid at UTC","Gross","Deductions","Net"};
            for(int i=0;i<heads.Length;i++)ws.Cell(1,i+1).Value=heads[i];int n=2;
            foreach(var x in rows){ws.Cell(n,1).Value=(string)x.employeeId;ws.Cell(n,2).Value=(string)x.payrollMonth;ws.Cell(n,3).Value=(string)x.payDate;ws.Cell(n,4).Value=(string)x.paidAt;ws.Cell(n,5).Value=Convert.ToDecimal(x.grossSalary);ws.Cell(n,6).Value=Convert.ToDecimal(x.deductions);ws.Cell(n,7).Value=Convert.ToDecimal(x.netSalary);n++;}
            ws.Range(1,1,1,heads.Length).Style.Font.Bold=true;using var stream=new MemoryStream();wb.SaveAs(stream);
            return File(stream.ToArray(),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",$"faculty-payslips-{Month(month):yyyy-MM}.xlsx");
        }
        catch(ArgumentException ex){return BadRequest(new{success=false,message=ex.Message});}
        catch(MySqlException ex){return Error(ex);}
    }
    private IActionResult Error(MySqlException ex)
    {
        _log.LogError(ex,"Payroll database error {Code} correlation={CorrelationId}",ex.Number,HttpContext.TraceIdentifier);
        var conflict=ex.Number==1062||ex.SqlState=="45000";
        var schemaMissing = ex.Number is 1146 or 1054 or 1305;
        var invalidRef = ex.Number == 1452;
        var msg = ex.Number == 1062 ? "Duplicate salary or payment reference."
            : ex.SqlState == "45000" ? ex.Message
            : schemaMissing ? "Payroll database schema is out of date. Run the latest payroll tenant migrations."
            : invalidRef ? "Referenced faculty member or salary structure does not exist."
            : "Payroll database operation failed.";
        return StatusCode(conflict?409:invalidRef?400:500,new{success=false,message=msg,correlationId=HttpContext.TraceIdentifier});
    }
}
