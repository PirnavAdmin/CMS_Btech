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
| POST /expense-requests | ExpenseRequestCreateRequest (category, description, amount, optional vendorId and supportingDocuments) | 201 ExpenseRequestDto | expense_requests, expense_request_history, expense_request_document_metadata |
| GET /expense-requests/{requestId}/history | Path ID | Events | expense_request_history |
| GET /staff-requests and GET /staff-requests/{requestId} | StaffFinanceRequestQuery for list | Claims/advances page or detail | staff_finance_requests, employee_profiles |
| POST /staff-requests | StaffFinanceRequestCreateRequest (requestType CLAIM or ADVANCE, category, description, amount, supportingDocuments) | 201 StaffFinanceRequestDto | staff_finance_requests, staff_finance_request_history, staff_finance_request_document_metadata |
| GET /staff-requests/{requestId}/history | Path ID | Events | staff_finance_request_history |

### Expense submission fix

POST /api/v1/fee-finance/expense-requests now reads the saved request, supportingDocuments and history in the same database transaction as the inserts. Previously the MySQL provider could reject that read, return HTTP 409 and roll back the submission. No request contract change is needed.

Send category (required, up to 100 characters), description (required, up to 1000), amount (0.01 through 9999999999.99), optional active vendorId in the same college and optional document metadata. On 201, use data.expenseRequestId to fetch detail. The response includes requestCode, collegeId, category, description, amount, vendor details, status, createdBy, createdAt, supportingDocuments and history. Refresh the request list and Finance Documents after success. Check the register before retrying an uncertain POST to avoid a duplicate. A successful submission records REQUESTED status only.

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

### Finance Documents integration

**Existing API.** Call `GET /api/v1/fee-finance/document-references?page=1&pageSize=25` with the same bearer token and college header as the expense register. The backend checks the active Accountant workspace grant for fees/view and the selected college. The React path is AccountantReport -> accountantApi.documents -> feeFinanceApi.documents. The client validates the page before displaying a count and renders a separate alert on load failure.

* Query DTO is AccountantReportsController.Query. page starts at 1. pageSize is 1 to 100. No body, college query parameter or employee selector.
* HTTP 200 returns success and data (PagedResult<dynamic>). data contains page, pageSize, totalCount, totalPages and items. Each item contains source (Expense, CLAIM or ADVANCE), eventId (metadata ID), recordCode (request code), recordedAt, actorId, label, documentType and referenceCode. The last two fields can be null. Use source plus eventId as the row key.
* The controller joins expense_request_document_metadata to expense_requests by college_id and expense_request_id, and staff_finance_request_document_metadata to staff_finance_requests by college_id and request_id. Both branches filter by college. Count and page share a repeatable-read transaction. No stored procedure or file download is involved.
* Creation uses the existing POST /fee-finance/expense-requests or POST /fee-finance/staff-requests contracts above. The latter requires a single active employee profile. Include supportingDocuments as an array of ExpenseDocumentMetadataRequest objects. Each needs label (1 to 150 characters), with optional documentType (up to 80) and referenceCode (up to 200). The repositories save request, history and references in one transaction. The UI drops rows with blank labels. A request can legitimately have no references.

**Interpreting zero records.** A successful first page with totalCount and totalPages both zero and an empty items array is valid. An empty later page with a positive count can mean pagination is out of range. Reset to page 1 and refresh. A 400, 401, 403, server error or malformed page must surface as an error. Fee receipts, payslips and general document uploads do not populate this register.

For an unexpected zero, inspect the network response and compare the selected college and the supportingDocuments on an existing expense or staff request detail. If saved references exist for the same college but the refreshed register is empty, capture the request code, page parameters and correlation ID for investigation without sharing credentials. This repository check does not establish the contents of any live tenant.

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

## Remaining workflow decisions

**All nine workflows are BLOCKED.** No suitable route, complete table set, stored procedure or approved calculation/workflow was found for any row below. This conclusion covers the repository at 80184863, including Database/Templates/cms_btech_clean_template.sql, migrations, controllers, DTOs, services, repositories, permission mappings and tests. A separately maintained tenant extension would need verification. The missing records below describe data requirements only. Physical table names and designs require team approval.

| Workflow | Existing evidence and missing table contents | Team lead decisions needed |
|---|---|---|
| Fixed deposits / investments | Fee history records student receipts. Missing institutional bank accounts, investment contracts, principal movements, interest accruals, maturity and redemption events. | Identify the bank or treasury source, owners, approval rights, rate and compounding conventions, tax withholding, renewal and premature closure rules. |
| Budgets & funds | Expense requests have categories and requested amounts. Missing fiscal periods, funds, cost centres, approved allocations, transfers, commitments and utilization linked to postings. | Define budget hierarchy, allocation authority, carry-forward, when amounts become committed or spent, release rules and overspend controls. |
| General ledger | Student fee ledger covers individual assignments and payments. Missing chart of accounts, opening entries, accounting periods, journal headers and debit/credit lines, source links and reversals. | Approve account codes, fiscal calendar, opening balances, recognition basis, source mappings, posting and approval separation, duplicate prevention, period locks and correction policy. |
| Trial balance | Missing authoritative opening balances and posted journal lines by account and period. No separate stored report is needed if approved source records are available. | Define included journal states, date cutoffs, opening and closing treatment, account rollups, rounding and reconciliation checks. |
| Tax & compliance | Vendor and request metadata cannot establish tax liabilities. Missing registrations, taxable invoice lines, effective-dated rules, withholding, remittances, filing obligations and acknowledgements. | Obtain approved applicability by entity, classifications, rate and threshold sources, exemptions, rounding, due dates, filing authority, evidence and amendment process. |
| Income & expenditure | Fee collections and expense requests do not cover recognized revenue and incurred costs. Missing posted nominal accounts, adjustments and statement-line mappings. | Approve basis, reporting period, income and expense recognition, accruals, depreciation, refunds, restricted funds and comparative layout. |
| Balance sheet | Missing reconciled opening positions, asset, liability and fund postings, valuation adjustments and account-to-line mappings. | Approve as-of rules, valuation, classification, accumulated surplus treatment and reconciliation to the trial balance. |
| Cash flow | Fee receipts cover one inflow source. Missing opening and closing cash equivalents, bank/cash movements, transfer links, non-cash flags and activity classifications. | Define cash equivalents, reporting method, treatment of transfers, interest, investments and financing, and reconciliation to closing cash. |
| Audit observations | Request and payroll event logs contain transitions. Missing audit engagements, findings, evidence links, owners, action history, due dates and closure reviews. | Define who raises, assigns, responds, verifies, closes and reopens findings, severity levels, visibility, escalation and evidence retention. |

Keep these UI actions unavailable until a source and rules are approved. Do not use zero balances, sample statements, request totals or payroll events as substitutes. Full cash book, bank reconciliation, grants, utilization certificates, asset accounting, expense settlement and advance repayment also remain outside existing request tracking.

## Database deployment

No migration or tenant sync is required for this handover. No production SQL was added. The existing Database/Migrations files below define the limits of the request workflows.

* 20261216_CreateAccountantExpenseFoundation.sql explicitly excludes payables, journals, approvals, settlement, payments, tax calculations and file storage.
* 20261216_CreateStaffFinanceRequests.sql covers claim and advance tracking and excludes accounting, repayment and settlement.
* 20261216_CreateFeeRefundRequests.sql records requests and history without changing receipts or balances.

Tests/AccountantApi/Fixture.sql belongs exclusively to the disposable test instance. Never apply it to a tenant.
