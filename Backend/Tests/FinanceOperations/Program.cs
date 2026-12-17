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

FinanceVendorRules.ValidateQuery(new() { Page = 1, PageSize = 50, Search = " North ", Status = " active " });
Check(true, "Vendor list filters accept normalized status/search and pagination");
Reject(() => FinanceVendorRules.ValidateQuery(new() { Status = "DELETED" }), "Unsupported vendor lifecycle state is rejected");
Reject(() => FinanceVendorRules.ValidateQuery(new() { PageSize = 101 }), "Vendor page size is bounded");
var vendor = new FinanceVendorWriteRequest { VendorCode = " v-001 ", VendorName = " Example Supplier ", Email = "ap@example.test", Status = "active" };
FinanceVendorRules.ValidateWrite(vendor);
Check(vendor.VendorCode == "V-001" && vendor.VendorName == "Example Supplier" && vendor.Status == "ACTIVE", "Vendor fields are trimmed and code/status normalized");
Reject(() => FinanceVendorRules.ValidateWrite(new() { VendorCode = " ", VendorName = "Name", Status = "ACTIVE" }), "Blank vendor code is rejected");
Reject(() => FinanceVendorRules.ValidateWrite(new() { VendorCode = "A", VendorName = "Name", Status = "PENDING" }), "Unknown vendor lifecycle state is rejected");
Reject(() => FinanceVendorRules.ValidateWrite(new() { VendorCode = "A", VendorName = "Name", Status = "ACTIVE", Email = "not-an-email" }), "Invalid vendor email is rejected");

ExpenseRequestRules.ValidateQuery(new() { Status = " requested ", Search = " office ", Page = 1, PageSize = 25 });
Check(true, "Expense request query normalizes the only supported workflow state");
Reject(() => ExpenseRequestRules.ValidateQuery(new() { Status = "APPROVED" }), "Unsupported approval state cannot be queried");
var expense = new ExpenseRequestCreateRequest
{
    Category = "Office Supplies", Description = "Printer paper", Amount = 125.50m,
    SupportingDocuments = new() { new() { Label = "Invoice ref", DocumentType = "Invoice", ReferenceCode = "INV-1" } }
};
ExpenseRequestRules.ValidateCreate(expense);
Check(true, "Valid request-only expense and metadata are accepted");
foreach (var amount in new[] { 0m, -1m, 1.001m, 10000000000m })
    Reject(() => ExpenseRequestRules.ValidateCreate(new() { Category = "Other", Description = "Request", Amount = amount }), $"Invalid expense amount {amount} is rejected");
Reject(() => ExpenseRequestRules.ValidateCreate(new() { Category = " ", Description = "Request", Amount = 1m }), "Blank expense category is rejected");
Reject(() => ExpenseRequestRules.ValidateCreate(new() { Category = "Other", Description = " ", Amount = 1m }), "Blank expense description is rejected");
Reject(() => ExpenseRequestRules.ValidateCreate(new() { Category = "Other", Description = "Request", Amount = 1m, VendorId = 0 }), "Invalid vendor ID is rejected");
Reject(() => ExpenseRequestRules.ValidateCreate(new() { Category = "Other", Description = "Request", Amount = 1m, SupportingDocuments = new() { new() } }), "Metadata without a label is rejected");

Check(FinanceAccountantRules.ResolveCollegeScope(118L) == 118, "Authenticated college context resolves for finance services");
Reject(() => FinanceAccountantRules.ResolveCollegeScope(null), "Missing authenticated college scope is denied");
Reject(() => FinanceAccountantRules.ResolveCollegeScope("118"), "String-supplied college scope is denied");

var moduleResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveModule", BindingFlags.NonPublic | BindingFlags.Static)!;
var actionResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveAction", BindingFlags.NonPublic | BindingFlags.Static)!;
foreach (var route in new[] { "/api/v1/fee-finance/vendors", "/api/v1/fee-finance/expense-requests", "/api/v1/fee-finance/expense-requests/1/history" })
    Check((string?)moduleResolver.Invoke(null, new object[] { route }) == "fees", $"{route} maps to existing fees permission");
Check((string?)actionResolver.Invoke(null, new object[] { "GET", "/api/v1/fee-finance/vendors" }) == "view", "Vendor reads require fees.view");
Check((string?)actionResolver.Invoke(null, new object[] { "POST", "/api/v1/fee-finance/vendors" }) == "create", "Vendor creation requires fees.create");
Check((string?)actionResolver.Invoke(null, new object[] { "PUT", "/api/v1/fee-finance/vendors/1" }) == "edit", "Vendor updates require fees.edit");
Check((string?)actionResolver.Invoke(null, new object[] { "POST", "/api/v1/fee-finance/expense-requests" }) == "create", "Expense requests require fees.create");

Check(FinanceVendorRepository.CollegeScopedFromSql.Contains("v.college_id=@collegeId", StringComparison.Ordinal), "Vendor list persistence is college-scoped");
Check(ExpenseRequestRepository.CollegeScopedFromSql.Contains("e.college_id=@collegeId", StringComparison.Ordinal), "Expense list persistence is college-scoped");
Check(ExpenseRequestRepository.ActiveVendorCheckSql.Contains("vendor_id=@vendorId AND college_id=@collegeId AND status='ACTIVE'", StringComparison.Ordinal), "Expense vendor reference is locked and must be active in the same college");
Check(ExpenseRequestRepository.CreateRequestSql.Contains("'REQUESTED'", StringComparison.Ordinal)
    && ExpenseRequestRepository.CreateHistorySql.Contains("'CREATED'", StringComparison.Ordinal), "Request creation and initial history persist as one REQUESTED event");
Check(ExpenseRequestRepository.CreateDocumentMetadataSql.Contains("expense_request_document_metadata", StringComparison.Ordinal), "Supporting document records persist as typed relational metadata");

var staffQuery = new StaffFinanceRequestQuery { RequestType = " advance ", Search = " Faculty ", Page = 2, PageSize = 50 };
StaffFinanceRequestRules.ValidateQuery(staffQuery);
Check(staffQuery.RequestType == "ADVANCE" && staffQuery.Search == "Faculty", "Staff request filters normalize type and search");
Reject(() => StaffFinanceRequestRules.ValidateQuery(new() { RequestType = "REIMBURSED" }), "Unsupported staff request type is rejected");
Reject(() => StaffFinanceRequestRules.ValidateQuery(new() { PageSize = 101 }), "Staff request page size is bounded");
var staffRequest = new StaffFinanceRequestCreateRequest
{
    RequestType = "claim", Category = "Travel", Description = "Travel expense request", Amount = 125.50m,
    SupportingDocuments = new() { new() { Label = "Receipt reference", DocumentType = "Receipt", ReferenceCode = "R-101" } }
};
StaffFinanceRequestRules.ValidateCreate(staffRequest);
Check(staffRequest.RequestType == "CLAIM" && staffRequest.Category == "Travel", "Staff request type and category normalize");
Reject(() => StaffFinanceRequestRules.ValidateCreate(new() { RequestType = "LOAN", Category = "Other", Description = "Request", Amount = 10 }), "Unknown staff request type is rejected");
Reject(() => StaffFinanceRequestRules.ValidateCreate(new() { RequestType = "ADVANCE", Category = "Other", Description = "Request", Amount = 0 }), "Zero staff request amount is rejected");
Reject(() => StaffFinanceRequestRules.ValidateCreate(new() { RequestType = "CLAIM", Category = " ", Description = "Request", Amount = 10 }), "Blank staff request category is rejected");
Reject(() => StaffFinanceRequestRules.ValidateCreate(new() { RequestType = "CLAIM", Category = "Other", Description = " ", Amount = 10 }), "Blank staff request description is rejected");
Reject(() => StaffFinanceRequestRules.ValidateCreate(new() { RequestType = "CLAIM", Category = "Other", Description = "Request", Amount = 10, SupportingDocuments = new() { new() } }), "Evidence metadata without a label is rejected");

foreach (var route in new[] { "/api/v1/fee-finance/staff-requests", "/api/v1/fee-finance/staff-requests/1/history" })
    Check((string?)moduleResolver.Invoke(null, new object[] { route }) == "fees", $"{route} maps to the existing fees module");
Check((string?)actionResolver.Invoke(null, new object[] { "GET", "/api/v1/fee-finance/staff-requests" }) == "view", "Staff request reads require fees.view");
Check((string?)actionResolver.Invoke(null, new object[] { "POST", "/api/v1/fee-finance/staff-requests" }) == "create", "Staff request creation requires fees.create");
Check(StaffFinanceRequestRepository.EmployeeProfileSql.Contains("u.college_id=@collegeId", StringComparison.Ordinal)
    && StaffFinanceRequestRepository.EmployeeProfileSql.Contains("ep.status=1 AND ep.deleted_at IS NULL", StringComparison.Ordinal), "Employee ownership resolves only active profiles in authenticated college");
Check(StaffFinanceRequestRepository.CollegeScopedFromSql.Contains("r.college_id=@collegeId", StringComparison.Ordinal)
    && StaffFinanceRequestRepository.CollegeScopedFromSql.Contains("u.college_id=r.college_id", StringComparison.Ordinal), "Staff request reads enforce college scope through staff identity");
Check(StaffFinanceRequestRepository.CreateRequestSql.Contains("ep.employee_profile_id=@employeeProfileId", StringComparison.Ordinal)
    && StaffFinanceRequestRepository.CreateRequestSql.Contains("u.college_id=@collegeId", StringComparison.Ordinal), "Staff request persistence validates employee ownership and college");
Check(StaffFinanceRequestRepository.CreateRequestSql.Contains("'REQUESTED'", StringComparison.Ordinal)
    && StaffFinanceRequestRepository.CreateHistorySql.Contains("'CREATED'", StringComparison.Ordinal), "Request creation stores only initial request state and audit history");
Check(StaffFinanceRequestRepository.CreateDocumentMetadataSql.Contains("staff_finance_request_document_metadata", StringComparison.Ordinal), "Staff evidence persists as typed metadata, not uploaded files");

Console.WriteLine($"{checks} finance request, validation, permission, persistence and college isolation checks passed.");
