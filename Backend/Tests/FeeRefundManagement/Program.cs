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

Console.WriteLine($"{checks} refund validation, scope, and permission mapping checks passed.");
