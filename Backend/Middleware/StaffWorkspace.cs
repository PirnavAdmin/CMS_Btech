using System.Data;
using Dapper;

namespace BTech.Middleware;

internal static class StaffWorkspace
{
    internal const string AuthorizedItem = "StaffWorkspace.AuthorizedAction";
    internal static bool Applies(IEnumerable<string> roles) =>
        roles.Contains("NON_TEACHING") && !roles.Contains("SUPER_ADMIN") && !roles.Contains("COLLEGE_ADMIN");

    internal sealed record Access(bool Fees, bool RecordPayment, bool Create, bool Edit,
        bool Payroll, bool SalaryCreate, bool SalaryEdit, bool PayrollExport, bool CheckIn, bool CheckOut);

    private static readonly System.Text.RegularExpressions.Regex PlacementCoordinatorPattern =
        new(@"(training\s*&?\s*placement|placement\s*(coordinator|officer|head|incharge|cell)|\btpo\b)",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.Compiled);

    private static readonly System.Text.RegularExpressions.Regex HostelStaffPattern =
        new(@"(hostel\s*(?:management\s*)?(?:head|chief|warden|superintendent|manager|incharge|officer|admin|coordinator)|chief\s*warden|\bwarden\b)",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.Compiled);

    internal static bool IsAccountant(string? designation) =>
        string.Equals(designation?.Trim(), "Accountant", StringComparison.OrdinalIgnoreCase);

    internal static bool IsPlacementCoordinator(string? designation) =>
        !string.IsNullOrWhiteSpace(designation) && PlacementCoordinatorPattern.IsMatch(designation);

    internal static bool IsHostelStaff(string? designation) =>
        !string.IsNullOrWhiteSpace(designation) && HostelStaffPattern.IsMatch(designation);

    // A staff access assignment takes precedence. A malformed or inactive assignment
    // cannot fall back to an editable profile label. Legacy staff use the college roster.
    internal static async Task<string?> DesignationAsync(IDbConnection db, long userId, long? collegeId,
        long? tenantId, CancellationToken ct, IDbTransaction? transaction = null)
    {
        if (collegeId is not > 0 || collegeId != tenantId) return null;
        const string sql = """
            SELECT CASE WHEN sap.employee_profile_id IS NOT NULL THEN
                     CASE WHEN sap.status=1 THEN d.title END
                   ELSE f.designation END
            FROM users u
            JOIN employee_profiles ep ON ep.user_id=u.user_id AND ep.status=1 AND ep.deleted_at IS NULL
            LEFT JOIN staff_access_profiles sap ON sap.employee_profile_id=ep.employee_profile_id
            LEFT JOIN designations d ON d.designation_id=sap.designation_id AND d.status=1
                AND d.deleted_at IS NULL AND (d.college_id=u.college_id OR d.college_id IS NULL)
            LEFT JOIN faculty f ON sap.employee_profile_id IS NULL AND f.employee_profile_id=ep.employee_profile_id
                AND (f.user_id=u.user_id OR f.user_id IS NULL) AND f.college_id=u.college_id
                AND f.status=1 AND f.deleted_at IS NULL
            WHERE u.user_id=@userId AND u.college_id=@collegeId AND u.status=1 AND u.deleted_at IS NULL
            LIMIT 2
            """;
        var rows = (await db.QueryAsync<string?>(new CommandDefinition(sql, new { userId, collegeId },
            transaction: transaction, cancellationToken: ct))).AsList();
        return rows.Count == 1 ? rows[0]?.Trim() : null;
    }

    // An assigned finance role takes precedence over the legacy NON_TEACHING defaults.
    // Accountant operations are endpoint-specific and never set general role permissions.
    internal static async Task<Access?> AccessAsync(IDbConnection db, long userId, long? collegeId,
        string? designation, IEnumerable<string> roles, CancellationToken ct)
    {
        if (!Applies(roles) || roles.Contains("STUDENT") || !IsAccountant(designation) || collegeId is not > 0)
            return null;
        const string sql = """
            SELECT pm.module_key AS ModuleKey,
                   MAX(COALESCE(up.can_create,1) AND (r.role_code='NON_TEACHING' OR COALESCE(local_grant.can_create,global_grant.can_create,0)=1)) AS CanCreate,
                   MAX(COALESCE(up.can_edit,1) AND (r.role_code='NON_TEACHING' OR COALESCE(local_grant.can_edit,global_grant.can_edit,0)=1)) AS CanEdit,
                   MAX(COALESCE(up.can_export,1) AND (r.role_code='NON_TEACHING' OR COALESCE(local_grant.can_export,global_grant.can_export,0)=1)) AS CanExport,
                   MIN(COALESCE(legacy.can_create,1) AND COALESCE(legacy.can_view,1)) AS PaymentAllowed
            FROM users u
            JOIN user_roles ur ON u.user_id=ur.user_id AND ur.status=1 AND ur.removed_at IS NULL
            JOIN roles r ON r.role_id=ur.role_id
                AND (r.role_code IN ('ACCOUNTANT','FINANCE_OFFICER',CONCAT('COLLEGE_',@collegeId,'_ACCOUNTANT'),CONCAT('COLLEGE_',@collegeId,'_FINANCE_OFFICER'))
                    OR (r.role_code='NON_TEACHING' AND NOT EXISTS (
                        SELECT 1 FROM user_roles assigned JOIN roles finance ON finance.role_id=assigned.role_id
                        WHERE assigned.user_id=u.user_id AND assigned.status=1 AND assigned.removed_at IS NULL
                          AND finance.status=1 AND finance.deleted_at IS NULL
                          AND (finance.college_id IS NULL OR finance.college_id=u.college_id)
                          AND finance.role_code IN ('ACCOUNTANT','FINANCE_OFFICER',CONCAT('COLLEGE_',@collegeId,'_ACCOUNTANT'),CONCAT('COLLEGE_',@collegeId,'_FINANCE_OFFICER'))
                    )))
                AND r.status=1 AND r.deleted_at IS NULL AND (r.college_id IS NULL OR r.college_id=u.college_id)
            JOIN permission_modules pm ON pm.status=1 AND pm.module_key IN ('fees','faculty_payroll','faculty_attendance')
            LEFT JOIN role_permissions local_grant ON local_grant.role_id=r.role_id
                AND local_grant.module_key=pm.module_key AND local_grant.college_id=u.college_id
            LEFT JOIN role_permissions global_grant ON global_grant.role_id=r.role_id
                AND global_grant.module_key=pm.module_key AND global_grant.college_id IS NULL
            LEFT JOIN user_module_permissions up ON up.user_id=u.user_id AND up.college_id=u.college_id
                AND up.module_key=pm.module_key
            LEFT JOIN user_module_permissions legacy ON legacy.user_id=u.user_id AND legacy.college_id=u.college_id
                AND legacy.module_key='fee_payments'
            WHERE u.user_id=@userId AND u.college_id=@collegeId AND u.status=1 AND u.deleted_at IS NULL
              AND COALESCE(local_grant.can_view,global_grant.can_view,0)=1 AND COALESCE(up.can_view,1)=1
            GROUP BY pm.module_key
            """;
        var grants = (await db.QueryAsync<Grant>(new CommandDefinition(sql, new { userId, collegeId },
            cancellationToken: ct))).ToDictionary(x => x.ModuleKey, StringComparer.OrdinalIgnoreCase);
        var fees = grants.GetValueOrDefault("fees");
        var payroll = grants.GetValueOrDefault("faculty_payroll");
        var attendance = grants.GetValueOrDefault("faculty_attendance");
        return new Access(fees != null, fees is { CanCreate: true, PaymentAllowed: true },
            fees?.CanCreate == true, fees?.CanEdit == true, payroll != null,
            payroll?.CanCreate == true, payroll?.CanEdit == true, payroll?.CanExport == true,
            attendance?.CanCreate == true, attendance?.CanEdit == true);
    }

    private sealed class Grant
    {
        public string ModuleKey { get; set; } = "";
        public bool CanCreate { get; set; }
        public bool CanEdit { get; set; }
        public bool CanExport { get; set; }
        public bool PaymentAllowed { get; set; }
    }

    internal static bool Allows(Access? access, string method, string path)
    {
        if (access == null) return false;
        static bool Id(string value) => long.TryParse(value, out var id) && id > 0;
        var parts = path.TrimEnd('/').ToLowerInvariant().Split('/');
        return (method.ToUpperInvariant(), parts) switch
        {
            ("GET", ["", "api", "v1", "inventory", "supplier-invoices" or "payment-requests" or "payments"]) => access.Fees,
            ("GET", ["", "api", "v1", "inventory", "supplier-invoices" or "payment-requests", var id]) => Id(id) && access.Fees,
            ("GET", ["", "api", "v1", "inventory", "vendors" or "purchase-orders" or "goods-receipts"]) => access.Fees,
            ("GET", ["", "api", "v1", "inventory", "purchase-orders" or "goods-receipts", var id]) => Id(id) && access.Fees,
            ("POST", ["", "api", "v1", "inventory", "supplier-invoices"]) => access.Create,
            ("POST", ["", "api", "v1", "inventory", "payment-requests"]) => access.RecordPayment,
            ("GET", ["", "api", "v1", "fee-accounting", "workflows"]) => access.Fees,
            ("GET", ["", "api", "v1", "fee-accounting", "files", var file]) => Id(file) && access.Fees,
            ("POST", ["", "api", "v1", "fee-accounting", "workflows" or "files"]) => access.Create,
            ("PUT", ["", "api", "v1", "fee-accounting", "workflows"]) => access.Edit,
            ("GET", ["", "api", "v1", "fee-accounting", "periods" or "accounts" or "funds" or "budgets" or "journals" or "investments" or "observations"]) => access.Fees,
            ("GET", ["", "api", "v1", "fee-accounting", "reports", "general-ledger" or "trial-balance" or "income-expenditure" or "balance-sheet" or "cash-flow"]) => access.Fees,
            ("GET", ["", "api", "v1", "fee-accounting", "records", var historyId, "history"]) => Id(historyId) && access.Fees,
            ("GET", ["", "api", "v1", "fee-accounting", "journals", var journalId, "lines"]) => Id(journalId) && access.Fees,
            ("POST", ["", "api", "v1", "fee-accounting", "periods" or "accounts" or "funds" or "budgets" or "journals" or "investments" or "observations"]) => access.Create,
            ("PUT", ["", "api", "v1", "fee-accounting", "records", var recordId, "decision"]) => Id(recordId) && access.Edit,
            ("GET", ["", "api", "v1", "fee-finance", "request-audit" or "document-references"]) => access.Fees,
            ("GET", ["", "api", "v1", "faculty-payroll", "audit" or "staff-bank-details"]) => access.Payroll,
            ("GET", ["", "api", "v1", "fee-collection", "installment-plans"]) => access.Fees,
            ("POST", ["", "api", "v1", "fee-collection", "payments"]) => access.RecordPayment,
            ("POST", ["", "api", "v1", "fee-collection", "fines"]) => access.Create,
            ("POST", ["", "api", "v1", "fee-collection", "fines", var id, "waive"]) => Id(id) && access.Create,
            ("POST", ["", "api", "v1", "fee-refunds"]) => access.Create,
            ("POST", ["", "api", "v1", "academic-fee-plans", var id, "approve"]) => Id(id) && access.Edit,
            ("POST", ["", "api", "v1", "fee-finance", "vendors" or "expense-requests" or "staff-requests"]) => access.Create,
            ("PUT", ["", "api", "v1", "fee-finance", "vendors", var id]) => Id(id) && access.Edit,
            ("GET", ["", "api", "v1", "faculty-payroll"]) => access.Payroll,
            ("GET", ["", "api", "v1", "faculty-payroll", "employees" or "payslips"]) => access.Payroll,
            ("GET", ["", "api", "v1", "faculty-payroll", "export"]) => access.PayrollExport,
            ("GET", ["", "api", "v1", "faculty-payroll", var id]) => Id(id) && access.Payroll,
            ("POST", ["", "api", "v1", "faculty-payroll", "salary-records"]) => access.SalaryCreate,
            ("POST", ["", "api", "v1", "faculty-payroll", var id, "process" or "confirm-payment"]) => Id(id) && access.SalaryCreate,
            ("PUT", ["", "api", "v1", "faculty-payroll", var id, "salary" or "hold" or "release-hold"]) => Id(id) && access.SalaryEdit,
            ("POST", ["", "api", "v1", "faculty-attendance", "self", "check-in"]) => access.CheckIn,
            ("PUT", ["", "api", "v1", "faculty-attendance", "self", "check-out"]) => access.CheckOut,
            _ => false
        };
    }

    internal static bool Authorized(HttpContext context, string module, string action, long collegeId) =>
        context.Items[AuthorizedItem] is Authorization scope &&
        scope == new Authorization(module, action, collegeId, Services.CollegeDataScope.Actor(context));

    internal sealed record Authorization(string Module, string Action, long CollegeId, long UserId);
}
