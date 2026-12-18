# Non-teaching Accountant API handover

Use the Swagger bearer authorization for the signed-in employee and send `X-College-Id` for the assigned tenant. Prefix every path below with `/api/v1`. Use positive integer IDs, JSON bodies, camelCase fields, ISO dates and decimal money with at most two fractional digits. GET inputs are query parameters unless embedded in the route. POST and PUT inputs are JSON except explicit query strings. The tables describe the successful payload under `data` for envelope responses. A page carries items and totalCount. Use page and pageSize, starting at 1 and keeping pageSize at most 100.

The server resolves tenant and actor, checks the live NON_TEACHING assignment and Accountant designation for workspace privileges, and applies module and user permissions. Never pass a user ID to select a personal payroll account. Handle validation (400), authentication (401), permissions or college mismatch (403), hidden or missing records (404), and conflicts (409). On a conflict reload the record before resubmitting. Preserve correlation IDs for troubleshooting. Empty lists are valid.

## My Payroll & Payslips

Use employee self-service access. The employee must be linked by faculty.user_id in the selected college. These two routes always pass the authenticated actor to sp_payroll_read with view PAYSLIPS, even for an Accountant with processing rights. The procedure joins faculty_payroll, faculty, departments and colleges. It requires Paid status, a payment timestamp and a scheduled payday reached in the college timezone. Verify MySQL timezone support if releases are missing.

| Method and path | Input | Result |
|---|---|---|
| GET /faculty-payroll/my-summary | year (1–9999), month (yyyy-MM or all). A specific month takes precedence | currentMonthSalary, lastPaidSalary, paymentStatus, nextExpectedSalaryDate, payslips[]. Only the list is filtered. No scheduled date yields null. |
| GET /faculty-payroll/my-payslips/{payrollId} | Path ID only | 200 released payroll row. Unknown, unreleased and other employees' records return 404. |

In StaffPayroll.jsx keep getMySummary({ year }). For View Payslip use the new personal detail path instead of the management getById helper. The returned row includes payrollId, facultyId, collegeId, employeeId, fullName, designation, department, payrollMonth, grossSalary, deductions, netSalary, status, scheduledPayday, paidAt, paymentReference and revisionNo. Generate the PDF locally from released data. Disable sample fallback for production. Keep AccountantPayroll.jsx on the administrative routes below. The separate My staff account panel uses GET /faculty-payroll/salary-records?month=yyyy-MM with payroll view access. This read uses the employee scope for the Accountant.

## Dashboard, Student Accounts, Cash Book and fee MIS

Require fees view. Create and edit below refer to the Accountant workspace action grants. Payments additionally require payment permission. The fee controller uses FeeCollectionService and FeeCollectionRepository. DTO definitions are in DTOs/Fees/FeeCollectionDtos.cs.

| Method and path | Query or body | Result | Dependency |
|---|---|---|---|
| GET /fee-collection/dashboard | FeeDashboardQuery (academicYearId, courseId, branchId, semesterId, fromDate, toDate) | FeeDashboardDto totals, trends, categories, modes | sp_fc_dashboard |
| GET /fee-collection/pending | FeePendingQuery (studentId, academic filters, overdueOnly, search, dueFrom, dueTo, page, pageSize) | FeePendingItemDto page | sp_fc_pending |
| POST /fee-collection/payments | FeePaymentCreateRequest, create + payment | FeePaymentDto with paymentId and receiptId | sp_fc_payment_create_validated |
| GET /fee-collection/history | FeeHistoryQuery (studentId, paymentId, search, paymentMode, fromDate, toDate, page, pageSize) | FeeHistoryItemDto page | sp_fc_history |
| GET /fee-collection/receipts/{receiptId} or GET /fee-collection/payments/{paymentId}/receipt | Path ID | FeeReceiptDto for display or print | sp_fc_receipt_get_validated |
| GET /fee-collection/fines | FeeFineQuery (studentId, studentFeeId, status, pendingOnly, page, pageSize) | FeeFineDto page | sp_fc_fines |
| POST /fee-collection/fines | FineCreateRequest (studentFeeId, fineType LATE_PAYMENT or OTHER, reason, amount, assessedOn), create | FeeFineDto | sp_fc_fine_create_validated |
| POST /fee-collection/fines/{fineId}/waive | FineWaiveRequest (waivedAmount, reason), create | Updated FeeFineDto | sp_fc_fine_waive_validated |
| GET /fee-students/{studentId}/ledger | Path ID | Assignment rows with feeBalance, fineBalance and balance | students, fee_assignments, student_fees, fee_payments, fee_fines |
| GET /students | collegeId, pageNumber, pageSize. Separate student directory permission | Student list | students |
| GET /academic-fee-plans | collegeId, status, page, pageSize | Plans with instalments | fee_structures and plan schedule |
| POST /academic-fee-plans/{feeStructureId}/approve?collegeId={collegeId} | FeePlanTransitionRequest (expectedRevision), edit | Approved plan | fee_structures, academic_fee_plan_audit |
| GET /fee-assignments/concessions | FeeConcessionQuery | Scholarship/concession page | fee_assignments |
| GET /fee-refunds and GET /fee-refunds/{refundRequestId} | FeeRefundRequestQuery for list | Request page or detail | fee_refund_requests and history |
| POST /fee-refunds | FeeRefundRequestCreateRequest (paymentId, requestedAmount, reason), create | Created request | fee_payments, fee_refund_requests and history |

For payments send studentFeeId, feeAmount, fineAmount, fineId when paying a fine, paymentMode, transactionReference, remarks and paymentDate. CASH permits an omitted reference. UPI, CARD, BANK_TRANSFER and CHEQUE require a reference. After success fetch the receipt by receiptId. Check history before retrying an uncertain submission. Combine ledger rows with pending and history filtered by studentId. The directory can be restricted independently. Cash Book currently lists fee receipts from history only. Dashboard and MIS reuse the same totals.

## Expenses & Payables

Prefix paths in this table with `/api/v1/fee-finance`. GET requires fees view, POST create and PUT edit. Read request history separately when needed. Supporting documents are metadata references. Expense and staff request submissions do not move cash.

| Method and path | Input | Result | Dependency |
|---|---|---|---|
| GET /vendors and GET /vendors/{vendorId} | FinanceVendorQuery for list | Vendor page or detail | finance_vendors |
| POST /vendors and PUT /vendors/{vendorId} | FinanceVendorWriteRequest | Saved vendor | finance_vendors |
| GET /expense-requests and GET /expense-requests/{requestId} | ExpenseRequestQuery for list | Payables page or detail | expense_requests, finance_vendors |
| POST /expense-requests | ExpenseRequestCreateRequest | Submitted expense | expense_requests, expense_request_history, expense_request_document_metadata |
| GET /expense-requests/{requestId}/history | Path ID | Events | expense_request_history |
| GET /staff-requests and GET /staff-requests/{requestId} | StaffFinanceRequestQuery for list | Claims/advances page or detail | staff_finance_requests, employee_profiles |
| POST /staff-requests | StaffFinanceRequestCreateRequest (requestType CLAIM or ADVANCE, category, description, amount, supportingDocuments) | Submitted request | staff_finance_requests, staff_finance_request_history, staff_finance_request_document_metadata |
| GET /staff-requests/{requestId}/history | Path ID | Events | staff_finance_request_history |

## Administrative payroll register

Prefix paths here with `/api/v1/faculty-payroll`. Require the faculty_payroll action shown. Use the latest revisionNo for every transition. The register may include other employees in the authorized college. Keep management=true exclusive to register payslips.

| Method and path | Input | Result | Grant and database |
|---|---|---|---|
| GET / | month, search, facultyType, department, status | Processing rows | view, sp_payroll_read |
| GET /employees | None | Active employee picker | view, faculty |
| GET /{payrollId} | Path ID | Management detail including drafts | view, sp_payroll_read |
| POST /salary-records | PayrollSalaryRequest (collegeId, facultyId, payrollMonth, grossSalary, deductions, payDate) | Draft | create, sp_payroll_save |
| PUT /{payrollId}/salary | PayrollSalaryRequest including revisionNo | Updated draft | edit, sp_payroll_save |
| POST /{payrollId}/process | PayrollRevisionRequest | Processed row | create, sp_payroll_transition |
| POST /{payrollId}/confirm-payment | PayrollPaymentRequest (revisionNo, paymentReference) | Paid row | create, sp_payroll_transition |
| PUT /{payrollId}/hold | FacultyPayrollHoldRequest (reason, revisionNo) | Held row | edit, sp_payroll_transition |
| PUT /{payrollId}/release-hold | PayrollRevisionRequest | Restored row | edit, sp_payroll_transition |
| GET /payslips | management=true, month, year, all | Released rows | view, sp_payroll_read |
| GET /export | month | XLSX released payslips | export, sp_payroll_read |

## Reports & Audit

Use AccountantReportsController.Query (page default 1, pageSize default 25, maximum 100). Each returns a page sorted by event time, source and ID. Receipt references use fee history above.

| Method and path | Grant | Data and source |
|---|---|---|
| GET /fee-finance/request-audit | fees view | Refund, expense and staff request transitions from their history tables |
| GET /fee-finance/document-references | fees view | Expense and staff request document metadata |
| GET /faculty-payroll/audit | faculty_payroll view | Payroll events from faculty_payroll_audit |

## Attendance & Leave

Use the employee's own faculty profile. Attendance actions use faculty_attendance permissions. Leave uses faculty_leaves permissions and self-service ownership. No staff approval authority is implied.

| Method and path | Input | Result | Dependency |
|---|---|---|---|
| GET /faculty-attendance/self | month (yyyy-MM-01), view | Monthly data and today | faculty_attendance |
| POST /faculty-attendance/self/check-in | No body, create | Punch result | faculty_attendance |
| PUT /faculty-attendance/self/check-out | No body, edit | Punch result | faculty_attendance |
| GET /faculty-leave/requests | self=true, view | Own requests | faculty_leave_requests |
| GET /faculty-leave/balances | self=true, view | Own balances | Leave policies, entitlements and requests |
| GET /faculty-leave/types | status=Active, view | Leave types | faculty_leave_types |
| POST /faculty-leave/requests?self=true | FacultyLeaveRequestCreateRequest, create | Leave request | faculty_leave_requests |
| PUT /faculty-leave/self/cancel | CancelLeaveRequest (leaveRequestId), edit | Cancellation result | faculty_leave_requests |

## Gaps requiring approved data sources and business rules

* Expenses & Payables lacks a verified settlement, reimbursement or advance-repayment workflow. Budgets, general ledger, trial balance, fixed asset depreciation, grants and utilization certificates need approved accounting records.
* Cash Book & Deposits lacks opening balances, non-fee postings, bank deposits, reconciliation and fixed deposit records.
* Tax & Compliance lacks a statutory transaction register and filing calendar for GST/TDS.
* Financial Statements needs an approved chart of accounts, posted journals, opening balances, reporting periods and classification rules for income and expenditure, balance sheet and cash flow. Ignore illustrative frontend values.
* Reports & Audit lacks an observation and corrective-action workflow. Request history alone cannot establish audit findings.

## Database deployment

No new migration is required. The existing clean template contains sp_payroll_read. Review the target schema against Database/Templates/cms_btech_clean_template.sql and the three existing Database/Migrations/20261216_Create scripts (AccountantExpenseFoundation, FeeRefundRequests and StaffFinanceRequests). The test Fixture.sql belongs only in disposable test databases.

From repository root, for a separately approved schema sync, set the PowerShell variable $collegeId to the verified target ID. These commands are provided for review only. Inspect the dry-run output before approving the second command. Sync can include unrelated pending schema changes.

```powershell
dotnet run --project Backend/BTech.csproj -- --sync-tenant-schemas --college-id=$collegeId --dry-run
dotnet run --project Backend/BTech.csproj -- --sync-tenant-schemas --college-id=$collegeId
```
