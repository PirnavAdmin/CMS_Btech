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
    public FacultyPayrollController(IConfiguration config,ILogger<FacultyPayrollController> log){_config=config;_log=log;}
    private MySqlConnection Db()=>new(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
    private bool Admin()=>new[]{"SUPER_ADMIN","COLLEGE_ADMIN","PRINCIPAL","HOD"}.Any(x=>CollegeDataScope.HasRole(HttpContext,x));
    private long? College(long? id=null)=>CollegeDataScope.Resolve(HttpContext,id);
    private bool Accountant() => HttpContext.Items[StaffWorkspace.AuthorizedItem] is StaffWorkspace.Authorization
        { Module: "faculty_payroll" } scope && scope.CollegeId == College() && scope.UserId == CollegeDataScope.Actor(HttpContext);
    private bool CanManage() => Admin() || Accountant();
    private long? Own()=>CanManage()?null:CollegeDataScope.Actor(HttpContext);
    private static DateTime Month(string? month)=>DateTime.TryParseExact(month??DateTime.UtcNow.ToString("yyyy-MM"),"yyyy-MM",CultureInfo.InvariantCulture,DateTimeStyles.None,out var d)?d.Date:throw new ArgumentException("month must be yyyy-MM.");
    private async Task<List<dynamic>> Read(string? month,string view,long? id=null,bool allowAllMonths=false, bool personal=false)
    {
        await using var c=Db();await c.OpenAsync();
        DateTime? pMonth = id.HasValue || allowAllMonths ? null : Month(month);
        var college = personal ? CollegeDataScope.Resolve(HttpContext, required: true) : College();
        var owner = personal ? CollegeDataScope.Actor(HttpContext) : Own();
        return (await c.QueryAsync(new CommandDefinition("sp_payroll_read",
            new { p_college = college, p_own_user = owner, p_month = pMonth, p_id = id, p_view = view },
            commandType: CommandType.StoredProcedure, cancellationToken: HttpContext.RequestAborted))).ToList();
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
            var allPayslips = (await c.QueryAsync("sp_payroll_read",
                new { p_college = collegeId, p_own_user = actorId, p_month = (DateTime?)null, p_id = (long?)null, p_view = "PAYSLIPS" },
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

            var latestPayslip = allPayslips.FirstOrDefault();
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
                    paymentStatus = (string?)(currentMonthPayslip?.status ?? latestPayslip?.status),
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
            SELECT faculty_id AS facultyId, faculty_code AS employeeId, faculty_name AS fullName, designation
            FROM faculty WHERE college_id=@college AND status=1 AND deleted_at IS NULL
            ORDER BY faculty_name,faculty_id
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
                request.FacultyId<=0||request.PayDate.Date<m||request.Deductions>request.GrossSalary||request.GrossSalary<0||request.Deductions<0)
                return BadRequest(new{success=false,message="Valid faculty, payday and amounts are required."});
            var college=College(request.CollegeId);if(college is null)return BadRequest(new{success=false,message="Select a college."});
            await using var c=Db();await c.OpenAsync();
            var payrollId=await c.QuerySingleAsync<long>("sp_payroll_save",new{p_id=id,p_college=college,p_faculty=request.FacultyId,p_month=m,p_gross=request.GrossSalary,p_deductions=request.Deductions,p_payday=request.PayDate.Date,p_revision=request.RevisionNo,p_actor=CollegeDataScope.Actor(HttpContext)},commandType:CommandType.StoredProcedure);
            var row=(await Read(null,"DETAIL",payrollId)).First();
            return StatusCode(id.HasValue?200:201,new{success=true,message=id.HasValue?"Salary updated successfully.":"Salary created successfully.",data=row});
        }
        catch(ArgumentException ex){return BadRequest(new{success=false,message=ex.Message});}
        catch(MySqlException ex){return Error(ex);}
    }
    [HttpPost("{payrollId:long}/process")] public Task<IActionResult> Process(long payrollId,[FromBody]PayrollRevisionRequest request)=>Change(payrollId,"PROCESS",request.RevisionNo,null,null);
    [HttpPost("{payrollId:long}/confirm-payment")] public Task<IActionResult> Pay(long payrollId,[FromBody]PayrollPaymentRequest request)=>Change(payrollId,"PAY",request.RevisionNo,null,request.PaymentReference);
    [HttpPut("{payrollId:long}/release-hold")] public Task<IActionResult> ReleaseHold(long payrollId,[FromBody]PayrollRevisionRequest request)=>Change(payrollId,"RELEASE_HOLD",request.RevisionNo,null,null);
    [HttpPut("{payrollId:long}/hold")]
    public async Task<IActionResult> Hold(long payrollId,[FromBody]FacultyPayrollHoldRequest request)
    {
        if(!CanManage())return Forbid();
        if(string.IsNullOrWhiteSpace(request.Reason))return BadRequest(new{success=false,message="Hold reason required."});
        if(request.RevisionNo.HasValue || Accountant())
            return await Change(payrollId,"HOLD",request.RevisionNo ?? 0,request.Reason.Trim(),null);
        try{var row=(await Read(null,"DETAIL",payrollId)).FirstOrDefault();return row is null?NotFound(new{success=false,message="Payroll not found."}):await Change(payrollId,"HOLD",Convert.ToInt32(row.revisionNo),request.Reason,null);}
        catch(MySqlException ex){return Error(ex);}
    }
    private async Task<IActionResult> Change(long id,string action,int revision,string? reason,string? reference)
    {
        if(!CanManage())return Forbid();
        if(id<=0||revision<=0||action=="PAY"&&string.IsNullOrWhiteSpace(reference))return BadRequest(new{success=false,message="Valid payroll ID, revision and payment reference required."});
        try
        {
            var college=College();if(college is null)return BadRequest(new{success=false,message="Select a college."});
            await using var c=Db();await c.OpenAsync();
            await c.QuerySingleAsync("sp_payroll_transition",new{p_id=id,p_college=college,p_actor=CollegeDataScope.Actor(HttpContext),p_action=action,p_reason=reason,p_reference=reference?.Trim(),p_revision=revision},commandType:CommandType.StoredProcedure);
            var row=(await Read(null,"DETAIL",id)).First();
            _log.LogInformation("Payroll {Action} id={PayrollId} college={CollegeId} correlation={CorrelationId}",action,id,college,HttpContext.TraceIdentifier);
            return Ok(new{success=true,message="Payroll status updated successfully.",data=row});
        }
        catch(MySqlException ex){return Error(ex);}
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
        return StatusCode(conflict?409:500,new{success=false,message=ex.Number==1062?"Duplicate salary or payment reference.":conflict?ex.Message:"Payroll operation failed.",correlationId=HttpContext.TraceIdentifier});
    }
}
