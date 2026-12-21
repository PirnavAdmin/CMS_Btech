using System.Reflection;
using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.Services;
using BTech.Services.Implementations;

var checks = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}
void Reject(Action action, Type exceptionType, string name)
{
    try { action(); }
    catch (Exception ex) when (exceptionType.IsInstanceOfType(ex)) { Check(true, name); return; }
    throw new Exception("FAIL: expected rejection: " + name);
}

var valid = new FeeRefundRequestCreateRequest { PaymentId = 10, RequestedAmount = 12.34m, Reason = "Payment duplicated" };
FeeRefundRules.ValidateCreate(valid, actorId: 7, collegeId: 3);
Check(true, "Valid refund request data accepted");
Reject(() => FeeRefundRules.ValidateCreate(valid, 0, 3), typeof(UnauthorizedAccessException), "Missing actor rejected");

foreach (var invalidAmount in new[] { 0m, -1m, 1.001m, 10000000000m })
{
    var request = new FeeRefundRequestCreateRequest { PaymentId = 10, RequestedAmount = invalidAmount, Reason = "Reason" };
    Reject(() => FeeRefundRules.ValidateCreate(request, 7, 3), typeof(ArgumentException), $"Invalid amount {invalidAmount} rejected");
}
Reject(() => FeeRefundRules.ValidateCreate(new() { PaymentId = 0, RequestedAmount = 1, Reason = "Reason" }, 7, 3), typeof(ArgumentException), "Invalid payment ID rejected");
Reject(() => FeeRefundRules.ValidateCreate(new() { PaymentId = 10, RequestedAmount = 1, Reason = "  " }, 7, 3), typeof(ArgumentException), "Blank reason rejected");
Reject(() => FeeRefundRules.ValidateQuery(new() { Status = "COMPLETED" }, 3), typeof(ArgumentException), "Unsupported status filter rejected");
Reject(() => FeeRefundRules.ValidateScope(1, 0), typeof(ArgumentException), "Missing college scope rejected");

FeeRefundRules.EnsurePaymentCollege(3, 3);
Check(true, "Same-college payment passes ownership check");
Reject(() => FeeRefundRules.EnsurePaymentCollege(4, 3), typeof(ContractException), "Cross-college payment is hidden as not found");
FeeRefundRules.EnsureOpenRequestsWithinPayment(100m, 40m, 60m);
Check(true, "Partial requests cannot exceed the original payment total");
Reject(() => FeeRefundRules.EnsureOpenRequestsWithinPayment(100m, 80m, 20.01m), typeof(ArgumentException), "Cumulative open requests above original payment rejected");

var moduleResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveModule", BindingFlags.NonPublic | BindingFlags.Static)!;
var actionResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveAction", BindingFlags.NonPublic | BindingFlags.Static)!;
var route = "/api/v1/fee-refunds";
Check((string?)moduleResolver.Invoke(null, new object[] { route }) == "fees", "Refund routes use the existing fees module permission");
Check((string?)actionResolver.Invoke(null, new object[] { "GET", route }) == "view", "Refund reads require fees.view");
Check((string?)actionResolver.Invoke(null, new object[] { "POST", route }) == "create", "Refund request creation requires fees.create");
Check((string?)moduleResolver.Invoke(null, new object[] { "/api/v1/fee-refunds/1" }) == "fees", "Refund detail route remains under fees permissions");

var policy = typeof(ModulePermissionMiddleware).Assembly.GetType("BTech.Middleware.StaffWorkspace", true)!;
var flags = BindingFlags.Static | BindingFlags.NonPublic;
var allows = policy.GetMethod("Allows", flags)!;
var accessType = policy.GetNestedType("Access", BindingFlags.NonPublic)!;
var rights = Activator.CreateInstance(accessType, Enumerable.Repeat<object>(true, 10).ToArray());
bool Allowed(string method, string path, object? access) =>
    (bool)allows.Invoke(null, new[] { access, method, "/api/v1/" + path })!;
foreach (var (verb, path) in new[] {
    ("POST","fee-collection/payments"), ("POST","fee-collection/fines"), ("POST","fee-collection/fines/1/waive"),
    ("POST","fee-refunds"), ("POST","fee-finance/vendors"), ("PUT","fee-finance/vendors/2"),
    ("POST","academic-fee-plans/1/approve"),
    ("POST","fee-finance/expense-requests"), ("POST","fee-finance/staff-requests"),
    ("GET","faculty-payroll"), ("GET","faculty-payroll/employees"), ("GET","faculty-payroll/1"),
    ("GET","faculty-payroll/payslips"), ("GET","faculty-payroll/export"),
    ("POST","faculty-payroll/salary-records"), ("PUT","faculty-payroll/1/salary"),
    ("POST","faculty-payroll/1/process"), ("POST","faculty-payroll/1/confirm-payment"),
    ("PUT","faculty-payroll/1/hold"), ("PUT","faculty-payroll/1/release-hold"),
    ("POST","faculty-attendance/self/check-in"), ("PUT","faculty-attendance/self/check-out") })
{
    Check(Allowed(verb,path,rights) && !Allowed(verb,path,null), verb+" "+path+" requires workspace authorization");
    var module = moduleResolver.Invoke(null, new object[] { "/api/v1/"+path });
    Check((string?)module == (path.StartsWith("faculty-payroll") ? "faculty_payroll" :
        path.StartsWith("faculty-attendance") ? "faculty_attendance" : "fees"), "Mapped module "+path);
}
foreach (var path in new[] { "faculty-payroll/1/release-hold", "faculty-payroll/0/process", "faculty-payroll/1/approve",
    "fee-collection/payments/1", "fee-refunds/1/approve", "academic-fee-plans/1/publish", "academic-fee-plans/1/archive",
    "roles", "admin/users", "faculty-attendance", "faculty-leave/requests/1/approve" })
    Check(!Allowed("POST",path,rights), "Excluded: "+path);
var resolve = policy.GetMethod("AccessAsync",flags)!;
foreach (var designation in new[] { "HR","Receptionist","Lab Assistant","Accounts","" })
{
    var task = (Task)resolve.Invoke(null, new object?[] { null,90L,118L,designation,
        new[] { "NON_TEACHING","ACCOUNTANT_FEE_COLLECTOR" },CancellationToken.None })!;
    await task;
    Check(task.GetType().GetProperty("Result")!.GetValue(task)==null, "No finance access: "+designation);
}
var lookup = policy.GetMethod("DesignationAsync",flags)!;
foreach (long? tenant in new long?[] {119L, null})
    Check(await (Task<string?>)lookup.Invoke(null,new object?[]{ null,90L,118L,tenant,CancellationToken.None })! == null,
        "Unresolved or cross-college assignment denied");
Console.WriteLine($"{checks} refund and workspace authorization checks passed.");
