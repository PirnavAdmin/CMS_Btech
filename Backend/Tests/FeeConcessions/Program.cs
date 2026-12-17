using System.Reflection;
using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.Repositories.Implementations;
using BTech.Services.Fees;

var checks = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}
void Reject(Action action, string name)
{
    try { action(); }
    catch (FeePlanException) { Check(true, name); return; }
    throw new Exception("FAIL: expected rejection: " + name);
}

var query = new FeeConcessionQuery { Page = 1, PageSize = 50, Status = " active ", Search = " Sai " };
FeeConcessionRules.ValidateQuery(query);
Check(query.Status == "ACTIVE" && query.Search == "Sai", "Concession query filters are normalized");
Reject(() => FeeConcessionRules.ValidateQuery(new() { Page = 0 }), "Invalid page is rejected");
Reject(() => FeeConcessionRules.ValidateQuery(new() { PageSize = 101 }), "Page size above the server limit is rejected");
Reject(() => FeeConcessionRules.ValidateQuery(new() { Status = "APPROVED" }), "Unsupported workflow status is rejected");
Reject(() => FeeConcessionRules.ValidateQuery(new() { Search = new string('x', 101) }), "Oversized search is rejected");

Check(FeeConcessionRules.ResolveCollegeScope(118L) == 118, "Authenticated college context resolves to the tenant college");
Reject(() => FeeConcessionRules.ResolveCollegeScope(null), "Missing college context is denied");
Reject(() => FeeConcessionRules.ResolveCollegeScope("118"), "Untrusted string college context is denied");
FeeConcessionRules.EnsureRowCollege(118, 118, 118);
Check(true, "Student and fee structure in the selected college pass scope validation");
Reject(() => FeeConcessionRules.EnsureRowCollege(119, 118, 118), "Cross-college student assignment is hidden");
Reject(() => FeeConcessionRules.EnsureRowCollege(118, 119, 118), "Cross-college fee structure assignment is hidden");

var moduleResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveModule", BindingFlags.NonPublic | BindingFlags.Static)!;
var actionResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveAction", BindingFlags.NonPublic | BindingFlags.Static)!;
const string route = "/api/v1/fee-assignments/concessions";
Check((string?)moduleResolver.Invoke(null, new object[] { route }) == "fees", "Concession route uses the existing fees module permission");
Check((string?)actionResolver.Invoke(null, new object[] { "GET", route }) == "view", "Concession listing requires fees.view");

var sql = FeeConcessionRepository.CollegeScopedFromSql;
Check(sql.Contains("s.college_id=@collegeId", StringComparison.Ordinal)
    && sql.Contains("fs.college_id=@collegeId", StringComparison.Ordinal),
    "Persistence query scopes both student and fee structure to the authenticated college");
Check(sql.Contains("fa.concession_amount > 0", StringComparison.Ordinal)
    && !sql.Contains("INSERT ", StringComparison.OrdinalIgnoreCase)
    && !sql.Contains("UPDATE ", StringComparison.OrdinalIgnoreCase)
    && !sql.Contains("DELETE ", StringComparison.OrdinalIgnoreCase),
    "Listing returns persisted concession rows and is read-only");

Console.WriteLine($"{checks} concession validation, authorization mapping, persistence, and tenant isolation checks passed.");
