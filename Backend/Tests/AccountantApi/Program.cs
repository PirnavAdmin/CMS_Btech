using Microsoft.AspNetCore.DataProtection;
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
    "user_access_profiles user_access_audits user_access_invitations login_audits refresh_tokens college_user_mappings college_settings user_academic_year_access semesters academic_fee_plans academic_fee_plan_audit academicyears faculty_subject_allocations faculty_leave_types faculty_leave_policies faculty_leave_policy_entitlements faculty_leave_requests").Split(' '))
{
    var ddl = Regex.Match(sql, $"(?ms)^CREATE TABLE (?:IF NOT EXISTS )?`{table}` .*?^\\) ENGINE=[^;]+;");
    if (!ddl.Success) throw new Exception(table);
    await db.ExecuteAsync(ddl.Value);
}
foreach (var name in new[]{"College_GetById","cms_college_admin_assignment","student_get_all","get_employee_profile","afp_validate_scope","fc_dashboard","fc_pending","fc_fines","fc_history","fc_payment_create_validated","fc_receipt_get_validated","fc_fine_create_validated",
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
await db.ExecuteAsync(File.ReadAllText("Fixture.sql"));
if(await db.ExecuteScalarAsync<int>("SELECT @@foreign_key_checks")!=1)
    throw new Exception("Fixture foreign keys disabled");

// Payment confirmation on main also publishes a faculty notification.
await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText("../../Database/Migrations/20261218_TeachingFacultyModuleNotifications.sql"));
await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText("../../Database/Migrations/20261218_PayrollRevisionsBonusesAdvances.sql"));

// Replay the exact deployment batches to catch non-repeatable DDL.
for (var pass = 0; pass < 2; pass++)
    foreach (var script in Directory.GetFiles("../../Database/Migrations/AccountantLedger","*.sql").Order())
        await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText(script));

var payrollSchema = File.ReadAllText("../../Database/Migrations/20261218_PayrollStructuresAndBreakdowns.sql");
var assignmentStart = payrollSchema.IndexOf("CREATE TABLE IF NOT EXISTS payroll_salary_assignments", StringComparison.Ordinal);
await db.ExecuteAsync(payrollSchema[assignmentStart..payrollSchema.IndexOf(';',assignmentStart)]);
await SqlScriptExecutor.ExecuteScriptAsync(db,File.ReadAllText("../../Database/AccountantScreenGaps_REVIEW.sql"));

var builder = WebApplication.CreateBuilder();
builder.Logging.ClearProviders().AddConsole().SetMinimumLevel(LogLevel.Error)
    .AddFilter("BTech.Controllers.V1.FacultyManagement.FacultyPayrollController",LogLevel.Critical);
var services = builder.Services;
services.AddDataProtection().PersistKeysToFileSystem(
    Directory.CreateDirectory(Path.Combine(Directory.GetParent(actual)!.FullName, "test-keys")));
var attendanceClock = new AttendanceClock();
services.AddSingleton<TimeProvider>(attendanceClock);
services.AddControllers(options => options.Filters.Add<BTech.Filters.ForeignRecordScopeFilter>()).AddApplicationPart(typeof(FeeCollectionController).Assembly);
// Ephemeral credentials for this test process only.
var secret=Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
builder.Configuration["Jwt:Key"]=secret;
builder.Configuration["Jwt:Issuer"]="accountant-tests";
builder.Configuration["Jwt:Audience"]="accountant-api";
builder.Configuration["CampusWorkspace:Enabled"]="false";
services.AddDbContext<UserRoleManagement.API.Data.AppDbContext>(o=>o.UseMySql(cs.ConnectionString,new MySqlServerVersion(new Version(8,0,46))));
services.AddScoped<ILoginAuditRepository,BTech.Repositories.LoginAuditRepository>();
services.AddScoped<IRefreshTokenRepository,BTech.Repositories.RefreshTokenRepository>();
services.AddScoped<IJwtService,BTech.Services.JwtService>();
services.AddScoped<IAuthService,BTech.Services.AuthService>();
services.AddScoped<BTech.UserAccess.UserAccessService>();
services.AddScoped<BTech.Services.Invitations.AccountInvitationService>();
services.AddScoped<IAccountSetupService,AccountSetupService>();
// Login must never provision a tenant, issue an invitation or send an email.
void Unused<T>() where T:class => services.AddSingleton(DispatchProxy.Create<T,FailClosed>());
Unused<IChangePasswordService>();
Unused<IOtpVerificationRepository>();
Unused<BTech.Services.IEmailService>();
Unused<ISubscriptionSeatService>();
Unused<ITenantProvisioningService>();
Unused<BTech.Services.Invitations.IAccountInvitationStore>();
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
    options.OperationFilter<BTech.CampusManagement.CampusWorkspaceOperationFilter>();
    options.SchemaFilter<FinanceFileSchemaFilter>();
    options.OperationFilter<BTech.Documentation.AccountantOperationFilter>();
    options.SwaggerDoc("workspace",new Microsoft.OpenApi.Models.OpenApiInfo { Title="Accountant API", Version="v1" });
    options.SwaggerDoc("accounting",new Microsoft.OpenApi.Models.OpenApiInfo { Title="Accounting", Version="v1" });
    options.DocInclusionPredicate((doc,api) => doc=="workspace"
        ? api.RelativePath!=null && ContractAudit.InScope(api.HttpMethod!,api.RelativePath)
        : api.RelativePath?.StartsWith("api/v1/fee-accounting/")==true);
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
services.AddScoped<ICollegeRepository,CollegeRepository>();
services.AddScoped<ICollegeService,CollegeService>();
services.AddScoped<BTech.Repositories.Implementations.AccountingRepository>();
services.AddScoped<BTech.Services.Fees.AccountingService>();
services.AddScoped<FeePlanAccess>();
services.AddScoped<AcademicFeePlanService>();
services.AddScoped<IStudentRepository,StudentRepository>();
services.AddScoped<IStudentService,StudentService>();
services.AddScoped<IUserRepository,BTech.Repositories.UserRepository>();
services.AddScoped<IUserRoleRepository,BTech.Repositories.UserRoleRepository>();
services.AddScoped<IEmployeeProfileRepository,BTech.Repositories.EmployeeProfileRepository>();
services.AddScoped<IProfileChangeAuditRepository,ProfileChangeAuditRepository>();
services.AddScoped<IProfileChangeAuditService,ProfileChangeAuditService>();
services.AddScoped<IStudentPersonalInformationRepository,StudentPersonalInformationRepository>();
services.AddScoped<IStudentPersonalInformationService,StudentPersonalInformationService>();
services.AddScoped<IProfileService,BTech.Services.ProfileService>();
services.AddScoped<IFinanceVendorRepository,FinanceVendorRepository>();
services.AddScoped<FinanceVendorService>();
services.AddScoped<IFeeConcessionRepository,FeeConcessionRepository>();
services.AddScoped<FeeConcessionService>();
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
app.UseMiddleware<BTech.CampusManagement.CampusWorkspaceMiddleware>();
app.UseAuthorization();
#pragma warning disable ASP0014
app.UseEndpoints(routes=>routes.MapControllers());
#pragma warning restore ASP0014
var pipeline=((IApplicationBuilder)app).Build();
int passed=0;
var checkedRoutes=new HashSet<string>();
var evidence=new List<object>();
var descriptions=app.Services.GetRequiredService<Microsoft.AspNetCore.Mvc.ApiExplorer.IApiDescriptionGroupCollectionProvider>()
    .ApiDescriptionGroups.Items.SelectMany(g=>g.Items).Where(d=>d.RelativePath!=null &&
        ContractAudit.InScope(d.HttpMethod!,d.RelativePath!)).ToArray();
var options=new JsonSerializerOptions{WriteIndented=true};
File.WriteAllText("bin/routes.json",JsonSerializer.Serialize(descriptions.Select(d=>new {
    key=d.HttpMethod+" /"+d.RelativePath,action=d.ActionDescriptor.RouteValues["controller"]+"."+d.ActionDescriptor.RouteValues["action"],
    parameters=d.ParameterDescriptions.Select(p=>new {p.Name,type=(Nullable.GetUnderlyingType(p.Type)??p.Type).Name,source=p.Source.Id,p.IsRequired})
}),options));
long actor = 90;
string? issuedToken=null;
bool campus=false;
bool invalidSignature=false;
async Task<JsonElement> Api(string method,string path,int status,object? body=null,int college=118)
{
    await using var scope=app.Services.CreateAsyncScope();
    var ctx=new DefaultHttpContext { RequestServices=scope.ServiceProvider };
    var request=ctx.Request;
    if (actor!=0)
    {
        var token = new JwtSecurityToken("accountant-tests","accountant-api",
            new Claim[] { new(ClaimTypes.NameIdentifier,actor.ToString()),new(ClaimTypes.Role,actor==990 ? "COLLEGE_ADMIN" : "NON_TEACHING"),
                new("collegeId","118") }, expires:DateTime.UtcNow.AddMinutes(5),
            signingCredentials:new SigningCredentials(key,SecurityAlgorithms.HmacSha256));
        var encoded=new JwtSecurityTokenHandler().WriteToken(token);
        if(invalidSignature) encoded=encoded[..(encoded.LastIndexOf('.')+1)]+Base64UrlEncoder.Encode(new byte[32]);
        request.Headers.Authorization = "Bearer "+encoded;
    }
    if(!invalidSignature && issuedToken!=null && actor==90) request.Headers.Authorization="Bearer "+issuedToken;
    if(campus) request.Headers["X-Campus-Id"]="1";
    request.Method=method;
    var parts=path.Split('?',2);
    request.Path=parts[0]=="auth/me/access" ? "/api/auth/me/access" : "/api/v1/"+parts[0];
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
    var template=(ctx.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText ?? throw new Exception(path);
    var route=method+" /"+Regex.Replace(template,":(?:long|int)\\}", "}");
    var binary=path.StartsWith("faculty-payroll/export?") && status==200;
    var payload=status<300 && !binary ? JsonSerializer.Deserialize<JsonElement>(json) : default;
    var dataShape=payload.ValueKind==JsonValueKind.Object && payload.TryGetProperty("data",out var value)
        ? value.ValueKind==JsonValueKind.Object ? string.Join(",",value.EnumerateObject().Select(field=>field.Name)) : value.ValueKind.ToString()
        : binary ? "XLSX" : "None";
    // Keep even ephemeral login passwords out of the exported request evidence.
    if(path=="auth/login" && body!=null)
    {
        var sampleBody=System.Text.Json.Nodes.JsonNode.Parse(JsonSerializer.Serialize(body));
        if(sampleBody is System.Text.Json.Nodes.JsonObject loginBody)
        {
            loginBody["password"]="<your password>";
            body=loginBody;
        }
    }
    evidence.Add(new {route,status,actor,college,path,body,dataShape});
    if(status<300 && checkedRoutes.Add(route))
    {
        // A scalar cannot bind to any of the workspace body DTOs.
        if(body!=null) await Api(method,path,400,"invalid body");
        if(actor!=0)
        {
            var saved=actor;
            try { actor=0; await Api(method,path,401,body); }
            finally { actor=saved; }
            await Api(method,path,403,body,119);
            invalidSignature=true;
            try { await Api(method,path,401,body); }
            finally { invalidSignature=false; }
        }
    }
    if(status>=400) return default;
    if(path.StartsWith("faculty-payroll/export?"))
    {
        using var archive=new System.IO.Compression.ZipArchive(new MemoryStream(buffer.ToArray()));
        if(archive.GetEntry("xl/workbook.xml")==null) throw new Exception("Invalid workbook");
        return default;
    }
    var result=payload;
    if(!result.GetProperty("success").GetBoolean()) throw new Exception(json);
    return result.TryGetProperty("data", out var data) ? data : default;
}

var swagger = app.Services.GetRequiredService<Swashbuckle.AspNetCore.Swagger.ISwaggerProvider>().GetSwagger("accounting");
if (swagger.Paths.Values.Sum(path => path.Operations.Count)!=27)
    throw new Exception("Unexpected accounting Swagger operations.");
var uploadSchema=swagger.Paths["/api/v1/fee-accounting/files"].Operations[Microsoft.OpenApi.Models.OperationType.Post]
    .RequestBody.Content["application/json"].Schema;
var fileSchema=swagger.Components.Schemas[uploadSchema.Reference.Id];
if(fileSchema.Properties["content"] is not {Type:"string",Format:"byte"} ||
   fileSchema.Example is not Microsoft.OpenApi.Any.OpenApiObject sample ||
   sample["content"] is not Microsoft.OpenApi.Any.OpenApiString pdf ||
   !Convert.FromBase64String(pdf.Value).AsSpan().StartsWith("%PDF-"u8))
    throw new Exception("Expected a Base64 PDF upload example.");
var workspace=app.Services.GetRequiredService<Swashbuckle.AspNetCore.Swagger.ISwaggerProvider>().GetSwagger("workspace");
var openApi=Microsoft.OpenApi.Extensions.OpenApiSerializableExtensions.SerializeAsJson(workspace,Microsoft.OpenApi.OpenApiSpecVersion.OpenApi3_0);
File.WriteAllText("bin/workspace.json",openApi);
var login=new {loginId="E90",password=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),collegeId=118};
await db.ExecuteAsync("UPDATE users SET password_hash=@hash WHERE user_id=90",new {hash=BCrypt.Net.BCrypt.HashPassword(login.password)});
actor=0;
await Api("POST","auth/login",401,login with {password="invalid"});
var session=await Api("POST","auth/login",200,login);
issuedToken=session.GetProperty("accessToken").GetString() ?? throw new Exception("Missing login JWT");
actor=90;
await Api("GET","fee-collection/dashboard",200);
campus=true;
await Api("GET","fee-collection/dashboard",409);
campus=false;
issuedToken=null;
foreach(var path in new[]{"auth/me/access","profile","students?collegeId=118&pageNumber=1&pageSize=100"})
{
    await Api("GET",path,200);
}
await AccountingCases.Run(Api,db,id => actor=id,pdf.Value);
await Cases.Run(Api,db);
await AttendanceCases.Run(Api,db,attendanceClock);
foreach(var missing in new[]{"fee-collection/receipts/999999","fee-collection/payments/999999/receipt",
    "fee-finance/vendors/999999","fee-finance/expense-requests/999999","fee-finance/expense-requests/999999/history",
    "fee-finance/staff-requests/999999","fee-finance/staff-requests/999999/history","fee-refunds/999999",
    "fee-accounting/journals/999999/lines","faculty-payroll/999999","fee-students/999999/ledger"})
    await Api("GET",missing,404);
// Read the accountant's persisted journals as a separate, view-only College Admin.
await db.ExecuteAsync("""
    INSERT INTO users(user_id,college_id,employee_user_id,full_name,password_hash,status)
        VALUES(990,118,'E990','Admin fixture','disabled',1);
    INSERT INTO roles(role_id,role_code,role_name,status) VALUES(990,'COLLEGE_ADMIN','Admin',1);
    INSERT INTO user_roles(user_id,role_id,status) VALUES(990,990,1);
    INSERT INTO college_settings(college_setting_id,college_id,college_name,college_code) VALUES(990,118,'A','A');
    INSERT INTO college_user_mappings(user_id,college_setting_id) VALUES(990,990);
    """);
actor=990;
const string journalPath="fee-accounting/journals?page=1&pageSize=25";
await Api("GET",journalPath,403);
await db.ExecuteAsync("INSERT INTO role_permissions(role_id,college_id,module_key,can_view) VALUES(990,118,'fees',1)");
await Api("GET",journalPath,403);
await db.ExecuteAsync("INSERT INTO acct_access(college_id,user_id,can_submit,can_review) VALUES(118,990,0,0)");
var adminJournal=await Api("GET",journalPath,200);
var persisted = (await db.QueryAsync<(long Id,string Code,string State)>(
    "SELECT id,code,state FROM acct_records WHERE college_id=118 AND kind='journals' ORDER BY id DESC")).ToList();
var visible = adminJournal.GetProperty("items").EnumerateArray()
    .Select(row => (row.GetProperty("id").GetInt64(),row.GetProperty("code").GetString()!,row.GetProperty("state").GetString()!));
if (persisted.Count == 0 || adminJournal.GetProperty("totalCount").GetInt64() != persisted.Count ||
    !visible.SequenceEqual(persisted.Take(25)))
    throw new Exception("Admin journal IDs, codes, states or count differ from tenant records");
var posted = persisted.Where(j => j.State == "POSTED").ToList();
if (posted.Count == 0) throw new Exception("No posted journals to reconcile");
foreach (var journal in posted)
{
    var lines = await Api("GET",$"fee-accounting/journals/{journal.Id}/lines",200);
    var amounts = lines.EnumerateArray().Select(line =>
        (line.GetProperty("debit").GetDecimal(),line.GetProperty("credit").GetDecimal())).ToList();
    var stored = await db.QueryAsync<(decimal Debit,decimal Credit)>(
        "SELECT debit,credit FROM acct_lines WHERE college_id=118 AND journal_id=@Id ORDER BY line_no",new {journal.Id});
    if (amounts.Count < 2 || !amounts.SequenceEqual(stored) || amounts.Sum(a=>a.Item1) != amounts.Sum(a=>a.Item2))
        throw new Exception($"Admin journal {journal.Id} has incorrect posting details");
}
await Api("GET",journalPath,403,null,119);
await Api("GET","fee-finance/request-audit?page=1&pageSize=25",200);
await Api("GET","fee-accounting/workflows",200);
await Api("GET","faculty-payroll/staff-bank-details",403);
File.WriteAllText("bin/requests.json",JsonSerializer.Serialize(evidence,options));
ContractAudit.Verify(openApi,JsonSerializer.SerializeToElement(evidence));
Console.WriteLine($"{passed} API requests passed with MySQL {db.ServerVersion}");

if (Environment.GetEnvironmentVariable("CMS_BROWSER_TEST") == "1")
{
    var folder = Path.Combine(Path.GetTempPath(), "cms-accept");
    Directory.CreateDirectory(folder);
    var sessionFile = Path.Combine(folder, "session.json");
    await db.ExecuteAsync("UPDATE users SET password_hash=@hash,must_change_password=0,profile_completed=1 WHERE user_id IN (90,91,92,990)",new {hash=BCrypt.Net.BCrypt.HashPassword(login.password)});
    await db.ExecuteAsync("""
        UPDATE colleges SET timezone='+05:30' WHERE college_id IN (118,119);
        INSERT INTO user_roles(user_id,role_id,status) VALUES(91,990,1);
        INSERT INTO college_settings(college_setting_id,college_id,college_name,college_code) VALUES(991,119,'B','B');
        INSERT INTO college_user_mappings(user_id,college_setting_id) VALUES(91,991);
        INSERT INTO employee_profiles(user_id,status,house_number) VALUES(91,1,'T-13');
        INSERT INTO role_permissions(role_id,college_id,module_key,can_view) VALUES(990,119,'fees',1);
        INSERT INTO acct_access VALUES(119,91,0,0);
        UPDATE users SET email=concat('accept',user_id,'@example.test'),mobile=concat('900000',lpad(user_id,4,'0')) WHERE user_id IN (90,91,92,990);
        UPDATE employee_profiles SET house_number='T-12' WHERE user_id IN (90,92);
        INSERT INTO employee_profiles(user_id,status,house_number) VALUES(990,1,'T-14');
        INSERT INTO role_permissions(role_id,college_id,module_key,can_view) VALUES(990,118,'faculty_payroll',1);
        """);
    // Use a weekday for browser punches after the automated Sunday denial probe.
    attendanceClock.Now = new DateTimeOffset(2026,2,5,5,0,0,TimeSpan.Zero);
    app.Urls.Clear();
    app.Urls.Add("http://127.0.0.1:51691");
    await app.StartAsync();
    try
    {
        await File.WriteAllTextAsync(sessionFile,JsonSerializer.Serialize(new {login.password,pipe=args[0]}));
        for(int i=0;i<1800 && File.Exists(sessionFile);i++) await Task.Delay(1000);
    }
    finally
    {
        File.Delete(sessionFile);
        await app.StopAsync();
    }
}

public class FixtureCatalog : DispatchProxy
{
    protected override object? Invoke(MethodInfo? method, object?[]? args) =>
        method?.Name=="IsSuperAdminIdentifierAsync" ? Task.FromResult(false)
            : method?.Name=="LookupUserTenantsAsync" && (string)args![0]! == "E91"
            ? Task.FromResult<IReadOnlyList<UserTenantDirectoryEntry>>(new[]{new UserTenantDirectoryEntry(2,119,"B","api_fixture",91,null,"E91",null,"COLLEGE_ADMIN",true,"ACTIVE")})
            : method?.Name=="LookupUserTenantsAsync" && (string)args![0]! == "E92"
            ? Task.FromResult<IReadOnlyList<UserTenantDirectoryEntry>>(new[]{new UserTenantDirectoryEntry(1,118,"A","api_fixture",92,null,"E92",null,"NON_TEACHING",true,"ACTIVE")})
            : method?.Name=="GetTenantByCollegeIdAsync" && (long)args![0]! == 119
            ? Task.FromResult(new TenantInfo{CollegeId=119,DatabaseName="api_fixture"})
            : method?.Name=="LookupUserTenantsAsync" && (string)args![0]! == "E990"
            ? Task.FromResult<IReadOnlyList<UserTenantDirectoryEntry>>(new[]{new UserTenantDirectoryEntry(1,118,"A","api_fixture",990,null,"E990",null,"COLLEGE_ADMIN",true,"ACTIVE")})
            : method?.Name=="LookupUserTenantsAsync" && (string)args![0]! == "E90"
            ? Task.FromResult<IReadOnlyList<UserTenantDirectoryEntry>>(new[]{new UserTenantDirectoryEntry(1,118,"A","api_fixture",90,null,"E90",null,"NON_TEACHING",true,"ACTIVE")})
            : method?.Name=="GetTenantByCollegeIdAsync" && (long)args![0]! == 118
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
    public string GetMasterOrTenantConnectionString()=>cs;
    public Task<MySqlConnection> OpenConnectionForCollegeAsync(long id,CancellationToken ct)=>throw new NotSupportedException();
    public Task<MySqlConnection> OpenMasterOrTenantAsync(CancellationToken ct)=>throw new NotSupportedException();
}

public class FailClosed : DispatchProxy
{
    protected override object? Invoke(MethodInfo? method,object?[]? args) => throw new NotSupportedException(method?.Name);
}
