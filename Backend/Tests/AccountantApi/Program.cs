using System.Reflection;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using BTech.Controllers.V1;
using BTech.Data;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories.Implementations;
using BTech.Repositories.Interfaces;
using BTech.Services.Implementations;
using BTech.Services.Interfaces;
using BTech.Services.Fees;
using Dapper;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

if (args.Length != 2 || !Regex.IsMatch(args[0], "^cms_test_[a-f0-9]{32}$") ||
    !Path.GetFullPath(args[1]).StartsWith(Path.Combine(Path.GetTempPath(), "accountant-api-")))
    throw new Exception("Use run.py with a private instance");
var cs = new MySqlConnectionStringBuilder {
    Server=".", ConnectionProtocol=MySqlConnectionProtocol.NamedPipe, PipeName=args[0],
    UserID="root", SslMode=MySqlSslMode.None, ConnectionTimeout=2, Pooling=false
};
await using var db = new MySqlConnection(cs.ConnectionString);
for (int i=0; ; i++)
{
    try { await db.OpenAsync(); break; }
    catch (Exception) when (i<10) { await Task.Delay(300); }
}
var actual = await db.QuerySingleAsync<string>("SELECT @@datadir");
if (!Path.TrimEndingDirectorySeparator(Path.GetFullPath(actual)).Equals(Path.GetFullPath(args[1]),StringComparison.OrdinalIgnoreCase))
    throw new Exception("Unexpected MySQL data directory");
await db.ExecuteAsync("CREATE DATABASE api_fixture CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE api_fixture; SET FOREIGN_KEY_CHECKS=0");
cs.Database="api_fixture";
var sql = File.ReadAllText("../../Database/Templates/cms_btech_clean_template.sql").Replace("\r","");
foreach (var table in ("colleges departments courses branches users roles user_roles permission_modules role_permissions user_module_permissions "+
    "employee_profiles designations staff_access_profiles faculty students fee_categories fee_structures fee_assignments "+
    "fee_refund_requests fee_refund_request_history finance_vendors expense_requests expense_request_history expense_request_document_metadata "+
    "staff_finance_requests staff_finance_request_history staff_finance_request_document_metadata "+
    "student_fees fee_fines fee_payments fee_receipts faculty_payroll faculty_payroll_audit faculty_attendance "+
    "academicyears faculty_subject_allocations faculty_leave_types faculty_leave_policies faculty_leave_policy_entitlements faculty_leave_requests").Split(' '))
{
    var ddl = Regex.Match(sql, $"(?ms)^CREATE TABLE (?:IF NOT EXISTS )?`{table}` .*?^\\) ENGINE=[^;]+;");
    if (!ddl.Success) throw new Exception(table);
    await db.ExecuteAsync(ddl.Value);
}
foreach (var name in new[]{"fc_dashboard","fc_pending","fc_fines","fc_history","fc_payment_create_validated","fc_receipt_get_validated","fc_fine_create_validated",
    "fc_fine_waive_validated","payroll_read","payroll_save","payroll_transition"})
{
    var start = sql.IndexOf($"CREATE PROCEDURE `sp_{name}`",StringComparison.Ordinal);
    await db.ExecuteAsync(sql[start..sql.IndexOf(";;\nDELIMITER ;",start,StringComparison.Ordinal)]);
}
foreach (var name in new[]{"fn_flp_employee_type","fn_flp_academic_year_key"})
{
    var start = sql.IndexOf($"CREATE FUNCTION `{name}`",StringComparison.Ordinal);
    await db.ExecuteAsync(sql[start..sql.IndexOf(";;\nDELIMITER ;",start,StringComparison.Ordinal)]);
}
await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText("../../Database/Migrations/20261218_PayrollStructuresAndBreakdowns.sql"));
await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText("../../Database/Migrations/20261218_TeachingFacultyModuleNotifications.sql"));
await db.ExecuteAsync(File.ReadAllText("Fixture.sql"));

// Replay the exact deployment batches to catch non-repeatable DDL.
for (var pass = 0; pass < 2; pass++)
    foreach (var script in Directory.GetFiles("../../Database/Migrations/AccountantLedger","*.sql").Order())
        await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText(script));

var builder = WebApplication.CreateBuilder();
builder.Logging.ClearProviders().AddConsole().SetMinimumLevel(LogLevel.Error)
    .AddFilter("BTech.Controllers.V1.FacultyManagement.FacultyPayrollController",LogLevel.Critical);
var services = builder.Services;
var attendanceClock = new AttendanceClock();
services.AddSingleton<TimeProvider>(attendanceClock);
services.AddControllers(options => options.Filters.Add<BTech.Filters.ForeignRecordScopeFilter>()).AddApplicationPart(typeof(FeeCollectionController).Assembly);
// Ephemeral credentials for this test process only.
var key = new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(32));
services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey=true, IssuerSigningKey=key,
        ValidateIssuer=true, ValidIssuer="accountant-tests",
        ValidateAudience=true, ValidAudience="accountant-api",
        ValidateLifetime=true, ClockSkew=TimeSpan.Zero
    };
});
services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("accounting",new Microsoft.OpenApi.Models.OpenApiInfo { Title="Accounting", Version="v1" });
    options.DocInclusionPredicate((_,api) => api.RelativePath?.StartsWith("api/v1/fee-accounting/")==true);
});
services.Configure<MultiTenancySettings>(o=>o.Enabled=true);
services.AddScoped<ITenantContext,TenantContext>();
services.AddSingleton(DispatchProxy.Create<ITenantCatalogService,FixtureCatalog>());
services.AddSingleton(DispatchProxy.Create<IMasterConnectionFactory,FixtureCatalog>());
services.AddSingleton<ITenantConnectionFactory>(new Connections(cs.ConnectionString));
services.AddDbContext<ApplicationDbContext>(o=>o.UseMySql(cs.ConnectionString,new MySqlServerVersion(new Version(8,0,46))));
services.AddScoped<IFeeRefundService,FeeRefundService>();
services.AddScoped<IFeeRefundRepository,FeeRefundRepository>();
services.AddScoped<IFeeCollectionService,FeeCollectionService>();
services.AddScoped<IFeeCollectionRepository,FeeCollectionRepository>();
services.AddHttpContextAccessor();
// Fail on any unexpected attempt to send mail in this private fixture.
services.AddSingleton(DispatchProxy.Create<BTech.Services.IEmailService,FixtureCatalog>());
services.AddScoped<BTech.Repositories.Implementations.AccountingRepository>();
services.AddScoped<BTech.Services.Fees.AccountingService>();
services.AddScoped<FeePlanAccess>();
services.AddScoped<IExpenseRequestRepository,ExpenseRequestRepository>();
services.AddScoped<ExpenseRequestService>();
services.AddScoped<IStaffFinanceRequestRepository,StaffFinanceRequestRepository>();
services.AddScoped<StaffFinanceRequestService>();
await using var app=builder.Build();
app.UseMiddleware<ExceptionMiddleware>();
app.UseRouting();
app.UseAuthentication();
app.UseMiddleware<TenantResolutionMiddleware>();
app.UseMiddleware<ModulePermissionMiddleware>();
app.UseAuthorization();
#pragma warning disable ASP0014
app.UseEndpoints(routes=>routes.MapControllers());
#pragma warning restore ASP0014
var pipeline=((IApplicationBuilder)app).Build();
int passed=0;
long actor = 90;
async Task<JsonElement> Api(string method,string path,int status,object? body=null,int college=118)
{
    await using var scope=app.Services.CreateAsyncScope();
    var ctx=new DefaultHttpContext { RequestServices=scope.ServiceProvider };
    var request=ctx.Request;
    if (actor!=0)
    {
        var token = new JwtSecurityToken("accountant-tests","accountant-api",
            new Claim[] { new(ClaimTypes.NameIdentifier,actor.ToString()),new(ClaimTypes.Role,"NON_TEACHING"),
                new("collegeId","118") }, expires:DateTime.UtcNow.AddMinutes(5),
            signingCredentials:new SigningCredentials(key,SecurityAlgorithms.HmacSha256));
        request.Headers.Authorization = "Bearer "+new JwtSecurityTokenHandler().WriteToken(token);
    }
    request.Method=method;
    var parts=path.Split('?',2);
    request.Path="/api/v1/"+parts[0];
    if(parts.Length==2) request.QueryString=new QueryString("?"+parts[1]);
    request.Headers["X-College-Id"]=college.ToString();
    if(body!=null)
    {
        request.ContentType="application/json";
        request.Body=new MemoryStream(JsonSerializer.SerializeToUtf8Bytes(body));
        request.ContentLength=request.Body.Length;
    }
    using var buffer=new MemoryStream();
    ctx.Response.Body=buffer;
    request.Host = new HostString("localhost");
    request.Scheme = "https";
    var accessor = scope.ServiceProvider.GetRequiredService<IHttpContextAccessor>();
    accessor.HttpContext = ctx;
    try { await pipeline(ctx); }
    finally { accessor.HttpContext = null; }
    var json=Encoding.UTF8.GetString(buffer.ToArray());
    if(ctx.Response.StatusCode!=status)
        throw new Exception($"{method} {path} expected {status}, got {ctx.Response.StatusCode}: {json}");
    passed++;
    if(status>=400) return default;
    var result=JsonSerializer.Deserialize<JsonElement>(json);
    if(!result.GetProperty("success").GetBoolean()) throw new Exception(json);
    return result.TryGetProperty("data", out var data) ? data : default;
}

var swagger = app.Services.GetRequiredService<Swashbuckle.AspNetCore.Swagger.ISwaggerProvider>().GetSwagger("accounting");
if (swagger.Paths.Values.Sum(path => path.Operations.Count)!=27)
    throw new Exception("Unexpected accounting Swagger operations.");
await AccountingCases.Run(Api,db,id => actor=id);
await Cases.Run(Api,db);
await AttendanceCases.Run(Api,db,attendanceClock);
Console.WriteLine($"{passed} API requests passed with MySQL {db.ServerVersion}");

public class FixtureCatalog : DispatchProxy
{
    protected override object? Invoke(MethodInfo? method, object?[]? args) =>
        method?.Name=="GetTenantByCollegeIdAsync" && (long)args![0]! == 118
            ? Task.FromResult(new TenantInfo{CollegeId=118,DatabaseName="api_fixture"})
            : throw new InvalidOperationException(method?.Name);
}
sealed class Connections(string cs) : ITenantConnectionFactory
{
    public string GetConnectionString()=>cs;
    public MySqlConnection CreateConnection()=>new(cs);
    public async Task<MySqlConnection> OpenConnectionAsync(CancellationToken ct=default)
    {
        var connection=CreateConnection();
        await connection.OpenAsync(ct);
        return connection;
    }
    public string GetConnectionStringForCollege(long id)=>throw new NotSupportedException();
    public string GetMasterOrTenantConnectionString()=>throw new NotSupportedException();
    public Task<MySqlConnection> OpenConnectionForCollegeAsync(long id,CancellationToken ct)=>throw new NotSupportedException();
    public Task<MySqlConnection> OpenMasterOrTenantAsync(CancellationToken ct)=>throw new NotSupportedException();
}
