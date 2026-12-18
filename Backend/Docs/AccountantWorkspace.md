# Non-teaching Accountant API handover

Use the Swagger bearer authorization for the signed-in employee and send `X-College-Id` for the assigned tenant. Prefix every path below with `/api/v1`. Use positive integer IDs, JSON bodies, camelCase fields, ISO dates and decimal money with at most two fractional digits. GET inputs are query parameters unless embedded in the route. POST and PUT inputs are JSON except explicit query strings. The tables describe the successful payload under `data` for envelope responses. A page carries items and totalCount. Use page and pageSize, starting at 1 and keeping pageSize at most 100.

The server resolves tenant and actor, checks the live NON_TEACHING assignment and Accountant designation for workspace privileges, and applies module and user permissions. Never pass a user ID to select a personal payroll account. Handle validation (400), authentication (401), permissions or college mismatch (403), hidden or missing records (404), and conflicts (409). On a conflict reload the record before resubmitting. Preserve correlation IDs for troubleshooting. Empty lists are valid.

## Payroll integration prerequisites

Before enabling Accountant payroll, check tenant migration history for the existing payroll tables, procedures and the following main-branch migrations. The AccountantLedger wrapper only deploys the four ledger scripts. It does not install these payroll dependencies.

* `20261218_PayrollStructuresAndBreakdowns.sql` supplies salary assignments, structures and the component-aware payroll reader.
* `20261218_TeachingFacultyModuleNotifications.sql` supplies the recipient inbox used after confirmation.

Review existing definitions before running missing migrations. Multiple payroll migrations replace sp_payroll_read. Verify the installed version preserves employee scope, SELF status visibility, release eligibility and the salary breakdown fields. Verify MySQL named timezone support for the college before checking payday release. Run the Accountant API harness on its isolated database for an example of the tested combination. No real email is sent by that fixture.

Personal payroll for other employees retains the SELF status view. Accountant management views mask the bank account and omit PAN and UAN. Personal released payslips use the employee-only detail route. Retrying payment with the same reference should yield a single recipient notification.

## My Payroll & Payslips

Use employee self-service access. The employee must be linked by faculty.user_id in the selected college. These two routes always pass the authenticated actor to sp_payroll_read with view PAYSLIPS, even for an Accountant with processing rights. The procedure joins faculty_payroll, faculty, departments and colleges. It requires Paid status, a payment timestamp and a scheduled payday reached in the college timezone. Verify MySQL timezone support if releases are missing.

| Method and path | Input | Result |
|---|---|---|
| GET /faculty-payroll/my-summary | year (1–9999), month (yyyy-MM or all). A specific month takes precedence | currentMonthSalary, lastPaidSalary, paymentStatus, nextExpectedSalaryDate, payslips[]. Only the list is filtered. No scheduled date yields null. |
| GET /faculty-payroll/my-payslips/{payrollId} | Path ID only | 200 released payroll row. Unknown, unreleased and other employees' records return 404. |

In StaffPayroll.jsx keep getMySummary({ year }). View Payslip uses getMyPayslip on the employee-only detail path. The returned row includes payrollId, facultyId, collegeId, employeeId, fullName, designation, department, payrollMonth, grossSalary, deductions, netSalary, status, scheduledPayday, paidAt, paymentReference and revisionNo. Generate the PDF locally from released data. Disable sample fallback for production. Keep AccountantPayroll.jsx on the administrative routes below. The separate My staff account panel uses GET /faculty-payroll/salary-records?month=yyyy-MM with payroll view access. This read uses the employee scope for the Accountant.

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
| GET /fee-refunds/payments/{paymentId}/request-limit | Payment ID, fees view | originalPaymentAmount, openRequestedAmount and remainingRequestAmount | sp_fee_refund_request_limit |
| GET /fee-refunds and GET /fee-refunds/{refundRequestId} | FeeRefundRequestQuery for list | Request page or detail | fee_refund_requests and history |
| POST /fee-refunds | FeeRefundRequestCreateRequest (paymentId, requestedAmount, reason), create | Created request | fee_payments, fee_refund_requests and history |

Daily collections use the payment date and the student reached through student_fees and fee_assignments. A payment without that chain cannot be attributed safely. Category names come from the tenant catalog, which has no college column. Category amounts are scoped through the student and grouped by category ID. Category assigned uses net amounts after concessions. The dashboard assigned card uses gross assigned amounts. Confirm similar names against their codes and IDs before any cleanup.

Run this read-only diagnostic in the selected tenant with an authorized database account. Investigate broken references against original receipts and backups before making any corrections. Never attach unmatched payments to an assignment based on a similar name or amount.

~~~sql
SELECT p.payment_id, p.total_amount, p.payment_date, sf.fee_assignment_id,
       a.student_id, s.college_id, a.fee_structure_id
FROM fee_payments p
LEFT JOIN student_fees sf ON sf.student_fee_id=p.student_fee_id
LEFT JOIN fee_assignments a ON a.fee_assignment_id=sf.fee_assignment_id
LEFT JOIN students s ON s.student_id=a.student_id
LEFT JOIN fee_structures fs ON fs.fee_structure_id=a.fee_structure_id
WHERE s.college_id IS NULL OR fs.fee_structure_id IS NULL;
SELECT fee_category_id, category_code, category_name, status, is_refundable
FROM fee_categories ORDER BY category_name,fee_category_id;
~~~

Refund requests use fees create and require an original payment linked to the selected college. The request limit subtracts REQUESTED, UNDER_REVIEW and APPROVED amounts. Creation locks the payment and rechecks that limit inside the same transaction as the request and history insert. The limit does not establish entitlement or authorize any payout. The team still needs to define category eligibility, approver authority, transitions, settlement, receipt treatment and ledger adjustments.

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

## Accounting foundation for team review

The 22 ledger operations and five workflow operations use `/api/v1/fee-accounting` as their base. Only explicitly approved workflow postings and journals enter the ledger. No existing records are backfilled. Review the conventions below before enabling writes. Reports cover the journals entered here and cannot establish the completeness of the institution's accounts.

### Deployment and authorization

The versioned scripts, in execution order, are

1. `Backend/Database/Migrations/AccountantLedger/20261218_01_AccountingTables.sql`
2. `Backend/Database/Migrations/AccountantLedger/20261218_02_AccountingProcedures.sql`
3. `Backend/Database/Migrations/AccountantLedger/20261218_03_FinanceWorkflows.sql`
4. `Backend/Database/Migrations/AccountantLedger/20261218_04_RefundRequestLimit.sql`

Before 04, verify fee_refund_requests and fee_refund_request_history exist. For a tenant missing both, preflight the existing request migration from Backend with `dotnet run --no-build -- --deploy-tenant-schema --college-id=118 --script=Database/Migrations/20261216_CreateFeeRefundRequests.sql --dry-run` using the target college ID. Review the plan before repeating without --dry-run. Inspect partial schemas separately. Migration 04 installs the invoker procedure sp_fee_refund_request_limit. Give the API account EXECUTE on it and SELECT on the underlying fee and student tables.

MySQL 8.0.16+ with InnoDB and enforced CHECK constraints is required. Verify the target has colleges (including currency_code) and users with signed BIGINT primary keys, and the existing workspace authorization tables. Check for conflicting acct_* objects and routine names before deployment. The first script uses CREATE TABLE IF NOT EXISTS, so an incompatible pre-existing table requires separate review. The second replaces only sp_acct_check_journal and sp_acct_balances. Both use SQL SECURITY INVOKER. The runner needs DDL and routine privileges. The API needs EXECUTE plus the relevant table access. DDL can commit independently. Back up, test on a disposable clone and verify all four scripts before enabling users.

**Single college.** Run from the repository root with .NET 8, PowerShell and the local development connection settings. Confirm the master catalog maps the selected ID to the expected tenant. Stop your local API before rebuilding if it locks the output. The wrapper stages only the four files directly under Database/Migrations because the CLI rejects subdirectories. It refuses overwrites and cleans up its unchanged copies. Run one deployment at a time.

~~~powershell
$college = [long](Read-Host 'Target college ID')
dotnet build Backend/BTech.csproj
if ($LASTEXITCODE) { throw 'Build failed' }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File Backend/Database/DeployAccountant.ps1 -CollegeId $college
~~~

Check DryRun, Success, DatabaseName, all four filenames and checksums. Stop on conflicts or unexpected objects. Skip application when all four actions are ALREADY_APPLIED. After reviewing a pending plan, use the following command.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File Backend/Database/DeployAccountant.ps1 -CollegeId $college -Apply
~~~

The wrapper invokes dotnet run --no-build from Backend with --deploy-tenant-schema, --college-id, four ordered --script arguments and, by default, --dry-run. Application runs the same plan without --dry-run. Inspect any partial DDL before retrying.

**All active tenants only.** Use this separate alternative only after reviewing every catalog target and the directory contents. It has no college filter or dry run. It sorts files by name and tracks checksums per tenant. Never target the whole Migrations tree.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File Backend/Database/DeployAccountant.ps1 -AllActive -Apply
~~~

The wrapper calls dotnet run --no-build -- --sync-tenant-schemas --scripts=<temporary-directory> with only the four checksum-verified scripts. Check each outcome. The all-tenant runner skips matching applied checksums but can rerun a filename with a different checksum. Stop and investigate any mismatch in master history before sync.

**Verification.** Select the mapped tenant as the active MySQL database. Supply the college ID as @college. History lives in the master catalog. Querying it without qualification on a tenant can produce error 1146. Expect four matching APPLIED entries, thirteen accounting tables and three procedures. Compare history with the following offline check. Both runners hash line endings. The wrapper recreates the original deployed endings in staged copies and rejects any changed SQL. Raw checkout hashes can differ with Git settings.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File Backend/Database/DeployAccountant.ps1 -VerifyOnly
~~~

~~~sql
SELECT DATABASE(), college_id, currency_code, timezone FROM colleges WHERE college_id=@college;
SELECT database_name,script_name,status,checksum,applied_at,error_message
FROM cms_btech_master.tenant_schema_history
WHERE college_id=@college AND database_name=DATABASE()
AND script_name IN ('20261218_01_AccountingTables.sql','20261218_02_AccountingProcedures.sql','20261218_03_FinanceWorkflows.sql','20261218_04_RefundRequestLimit.sql')
ORDER BY applied_at,script_name;
SELECT table_name FROM information_schema.tables
WHERE table_schema=DATABASE() AND LEFT(table_name,5)='acct_';
SELECT routine_name FROM information_schema.routines
WHERE routine_schema=DATABASE() AND routine_name IN ('sp_acct_balances','sp_acct_check_journal','sp_fee_refund_request_limit');
SELECT user_id,can_submit,can_review FROM acct_access WHERE college_id=@college;
SELECT kind,state,COUNT(*) FROM acct_records WHERE college_id=@college GROUP BY kind,state;
~~~

**Onboarding warning.** UserAccessSchema checks the database of the current connection. The catalog can lack even users and user_module_permissions. The R10 onboarding repair assumes existing users. Do not run Database/AdminManagement/User_Access_Invitation_Diagnostics_R10.sql on the catalog to silence this warning. Have the onboarding owner check connection routing and prerequisites in the identity database separately. The ledger scripts target tenant databases only.

**Permissions and first use.** Confirm active permission_modules and NON_TEACHING role view grants for fees, faculty_payroll and faculty_attendance. StaffWorkspace derives endpoint actions from the live Accountant designation and user overrides. Respect explicit denials. Check faculty_leaves view/create/edit separately, a matching faculty.user_id, college timezone, leave types, active policy and entitlements. Existing fee, finance, payroll and employee schemas and procedures listed in this guide must already be installed. The ledger migrations do not provision those modules.

For newly authorized users only, a DBA can set @college, @preparer and @reviewer to approved IDs in the mapped tenant session and run this insert after validating both assignments. It requires distinct users in that college and leaves duplicate grants for manual review.

~~~sql
INSERT INTO acct_access(college_id,user_id,can_submit,can_review)
SELECT u.college_id,u.user_id,u.user_id=@preparer,u.user_id=@reviewer
FROM users u JOIN users other ON other.college_id=u.college_id
 AND other.user_id=IF(u.user_id=@preparer,@reviewer,@preparer)
WHERE u.college_id=@college AND u.user_id IN (@preparer,@reviewer) AND @preparer<>@reviewer;
~~~

Restart with dotnet run --project Backend/BTech.csproj --launch-profile https and run npm.cmd run dev from Frontend after installing locked dependencies. Sign in again. Under Expenses / General ledger, submit Fiscal periods and Chart of accounts records. A separate reviewer opens each submitted record and approves it. Submit balanced Journals for review and select the period in reports. Cash book filters posted lines by approved cash account. Fee receipts remain separate. No deposit slips or bank matching are created.

Optional Windows verification uses python Backend/Tests/AccountantApi/run.py with MySQL 8 binaries and .NET 8. Fixture.sql is private test data loaded by this harness only. Never import it into a developer tenant. From Frontend run npx.cmd vitest run accountant staffPortalConfig and npm.cmd run build.

Each request requires a bearer JWT, X-College-Id matching the active tenant, an active NON_TEACHING Accountant workspace assignment and fees view. The module middleware applies user restrictions. An additional **acct_access** row for (college_id,user_id) is mandatory even for reads. There are no default grants or public grant APIs. Have the authorized database administrator provision named users through the team's reviewed access process. Removing the row revokes accounting access. Use separate people for preparation and review.

| Permission | Required checks in addition to the above |
|---|---|
| Read | Any matching acct_access row |
| Submit | fees create and can_submit=1 |
| Propose close or corrective action | fees edit and can_submit=1 |
| Review | fees edit and can_review=1, different user from the preceding submission |

The first successful submission pins the currency from colleges.currency_code. A missing, malformed or changed currency blocks further writes. Historical records retain their original currencyCode. Use one approved two-decimal currency per college. There is no FX or conversion support. The service takes a college row lock to serialize writes, verifies references in scope, and commits record, detail and event changes together. Reports use a repeatable-read snapshot.

### Registers and DTOs

Each row lists two endpoints. GET requires Read and takes AccountingPage (page default 1, pageSize default 25, maximum 100). It returns a PagedResult of newest records first. POST requires Submit and returns HTTP 201 with data containing id, state SUBMITTED and version. Use the returned ID for review. The code must be unique within the college and register, including rejected records. Supply a stable external reference, reconcile by code on conflict and never retry with a fresh code blindly.

All request bodies extend AccountingSubmission with code (1-64 characters, first alphanumeric, then alphanumeric or . _ / -) and description (required, at most 500). Dates use yyyy-MM-dd. Positive money fields allow up to 16 integer digits and two decimals. The register and ledger page also expose access (userId, canSubmit and canReview) and currencyCode. The client combines these flags with the active workspace permissions. GET items include id, code, currencyCode, description, state, createdBy, createdAt, version and the register fields below.

| Methods and paths | POST DTO and additional fields | Data source and rules |
|---|---|---|
| GET /periods and POST /periods | PeriodSubmission, startsOn, endsOn | acct_periods. Inclusive, non-overlapping, start no later than end. Approved periods are open. No inserts before a locked period. |
| GET /accounts and POST /accounts | AccountSubmission, category ASSET, LIABILITY, EQUITY, INCOME or EXPENSE, isCash boolean | acct_accounts. Only an asset can be classified as cash. |
| GET /funds and POST /funds | AccountingSubmission | acct_records with kind funds. Approved fund identifiers for allocations. |
| GET /budgets and POST /budgets | BudgetSubmission, periodId, fundId, accountId, allocation | acct_budgets. One non-rejected allocation per open period, approved fund and approved expense account. GET also returns utilized from posted tagged expense debits less credits. |
| GET /journals and POST /journals | JournalSubmission, periodId, entryDate, lines (2-200 AccountingLine items) | acct_journals and acct_lines. Entry date must fall in the selected open period. |
| GET /investments and POST /investments | InvestmentSubmission, institution (150), instrument FIXED_DEPOSIT or OTHER, principal, startsOn, maturesOn | acct_investments. Maturity must follow placement and is required for a fixed deposit. Register only. Approval does not move cash. |
| GET /observations and POST /observations | ObservationSubmission, ownerId, dueOn, evidenceRef (200) | acct_observations. Select an active in-college user with accounting submit access. The owner also needs the Accountant role and edit permission to resolve. Store a reference, never file contents. |

Every AccountingLine has accountId, debit, credit and optional budgetId and flowClass. One side must be positive and the other zero. At least two distinct approved accounts are required. Total debits must equal total credits. A budget must be approved for the same expense account and period. Untagged expenses are excluded from budget utilization. A cash account requires OPERATING, INVESTING, FINANCING or TRANSFER on each line. Omit flowClass on all other accounts. TRANSFER lines must net to zero within that journal. The service calls sp_acct_check_journal on submission and again at posting. These are explicit classifications supplied by the preparer and checked by the reviewer.

### Review and history

| Method and path | Permission and input | Response |
|---|---|---|
| GET /journals/{id}/lines | Read, path ID | Ordered lineNo, accountId, debit, credit, budgetId, flowClass. Includes pending entries for review. |
| GET /records/{id}/history | Read, path ID | acct_events in sequence with version, actorId, action, state, note and recordedAt |
| PUT /records/{id}/decision | AccountingDecision with version from the latest GET, action and required note (up to 500). Use the action permissions below. | HTTP 200, data with id, state and new version |

* Reviewers APPROVE or REJECT a SUBMITTED record. Approved journals become POSTED immediately. Other approved records become APPROVED. Rejected records remain in history. The API does not edit or delete posted lines.
* A submitter uses REQUEST_CLOSE on an approved period after earlier periods are closed or rejected and all its pending budgets and journals are decided. CLOSING freezes new activity. An independent reviewer uses CLOSE to lock permanently or RETURN to reopen before final closure.
* The assigned owner uses RESOLVE on an approved observation with a corrective action and evidence reference in note. An independent reviewer uses CLOSE or RETURN on the RESOLVED record.
* Version is the latest event ID. On HTTP 409 reload the register and history. Invalid input or invalid journal references return 400, denied grants 403, unavailable record lookups 404. Duplicate codes, invalid transitions and locked periods return 409.

### Ledger and financial reports

All are GET operations requiring Read and a positive periodId query parameter. Select an APPROVED, CLOSING or CLOSED fiscal period. Use posted history only. Open-period figures can change. The statement procedure sp_acct_balances reads acct_periods, acct_records, acct_journals, acct_lines and acct_accounts. The four statement responses contain data.periodId, currencyCode, periodState, hasPostings and statement. hasPostings indicates any posted activity through period end, including earlier periods. Without postings, show an empty state. Never substitute sample values.

| Method and path | Response and calculation |
|---|---|
| GET /reports/general-ledger | Also accepts optional accountId and AccountingPage. PagedResult of posted lines in this period, ordered by entryDate, journalId and lineNo, with code, description, accountId, accountCode, debit, credit, budgetId and flowClass. |
| GET /reports/trial-balance | statement.rows, openingDebit, openingCredit, debit, credit, closingDebit and closingCredit. Opening and closing totals split positive and negative net account balances. |
| GET /reports/income-expenditure | statement.income, expenditure, surplus and rows. Net income credits less net expense debits for the selected period. |
| GET /reports/balance-sheet | statement.assets, liabilities, equity, accumulatedResult and rows. Assets equal liabilities plus equity plus the cumulative unclosed income less expense result at period end. |
| GET /reports/cash-flow | statement.opening, operating, investing, financing, netChange, closing and rows. Net classified cash movements exclude offsetting transfers. Opening plus netChange must equal closing. |

AccountBalance rows contain accountId, code, name, category, isCash, opening, debit, credit, closing, operating, investing and financing. Opening and closing are signed debit minus credit. Opening uses all earlier posted activity. Period movements include both boundary dates. Totals for credit-normal categories are displayed with the opposite sign. Accounts without any posted history are omitted.

### Frontend verification sequence

1. Confirm the tenant schema, currency, user grants and assignment. Use separate test identities. Fetch the registers. A denied request must not appear as an empty list.
2. On a disposable tenant create and approve a fiscal period, cash asset, income and expense accounts, fund and budget. Load a submitted journal's lines before approving it. Check the journal is absent from the ledger until approval.
3. Verify trial totals match, income and expenses reconcile to the period surplus, the balance sheet equation holds, and the cash flow reconciles to cash accounts. Verify a tagged expense changes utilization only when posted. Refresh on review, period change and college change.
4. Check maturity validation, observation ownership, evidence history, review rejection, period lock and cross-college denials. Do not send real financial data during verification.
5. Open Expenses & Payables for Budgets & funds, General ledger and Trial balance. The ledger tabs include Journals, Chart of accounts and Fiscal periods. Open Cash Book for investments, Financial Statements for period reports, and Reports & Audit for observations and finance documents. Tax administration requires an approved effective-dated configuration. The isolated API suite uses the application's SQL batch executor, MySQL and short-lived test JWTs signed with an ephemeral key and real module authorization. It does not issue production JWTs or exercise the React UI.

### Finance workflows

Install all four migrations before restarting. The third adds acct_workflows, acct_workflow_events and acct_workflow_files in the tenant. The API needs SELECT and INSERT on all three plus UPDATE on acct_workflows. Existing journals and the journal validation procedure are reused. Verify the original request tables expense_requests and staff_finance_requests are present. Deployment does not create grants or seed business records.

All routes below use /api/v1/fee-accounting. A code is unique per college and kind. Use stable external references for deposits, payments and statement lines to prevent reimport. The register returns all available rows for a college. Plan pagination before large imports.

| Request | Purpose |
|---|---|
| GET /workflows | Read items, access, currency, file metadata and events |
| POST /workflows | Create a draft with entry containing kind, code, description, date and register fields |
| PUT /workflows | Send id, revision and action. SAVE includes entry. SUBMIT freezes a draft. REVIEW precedes APPROVE. REJECT is terminal. |
| POST /files | Attach workflowId, filename and base64 content to an owned draft |
| GET /files/{id} | Download an authorized file as JSON with base64 content. Downloads create audit events. |

Preparers need fees create and edit plus can_submit. Reviewers need fees edit plus can_review. The creator cannot review or approve. Use a third authorized reviewer for payment, distinct from the request creator and settlement approver. Provision this additional person separately through the same reviewed acct_access process with can_submit=0 and can_review=1. No destructive edit or delete is exposed after submission. Refresh after a conflict.

* Fixed assets support draft editing, cost, residual, category, location, department and custodian. Select STRAIGHT_LINE explicitly. Each approved charge uses the difference between consecutive cumulative amounts rounded to cents away from zero, over the configured number of equal periods. Choose the period, expense debit and noncash contra-asset credit. Skipped periods are not accrued automatically. Disposal blocks future charges and records the reference. Acquisition and disposal journals require independent manual accounting.
* Tax configurations store classification, applicability, rate and dates. Transactions use entered amounts. Deadlines are sorted by date. Export approved rows as JSON. No legal calculation, deadline inference or electronic filing is enabled.
* Register a cash-classified bank account. Deposit transfers from a distinct cash account. Statement import accepts up to 100 plain CSV lines without a header or quoted commas in the order reference,YYYY-MM-DD,IN or OUT,positive amount,description. Each line saves as a separate draft. Refresh after interruption. Match the approved statement line to one posted journal by ID, bank, direction and amount. Unmatch before reversing a matched deposit. Reverse posts a compensating transfer in an open period.
* Submit an original expense or staff claim first. In Expense or Claim enter its numeric request ID and proposed settlement. Approval caps cumulative payments. Payment debits an expense and credits cash with an explicit flow classification. Payment records an external disbursement. The system has no bank transfer integration.
* Grants link an approved fund to an allocation. Record releases before utilizing posted payments. Export approved grant and linked rows as a non-statutory JSON draft.
* Open any owned workflow draft to attach a PDF up to 2 MiB. Use simple names ending in .pdf. The tenant database holds immutable file IDs, SHA-256 hashes and bytes outside the web root. File ID identifies each attachment version. The original request reference lists remain metadata only. Header and size checks do not scan for malware. Apply institutional scanning and retention requirements before production.

### Team decisions before production use

* **GST/TDS and statutory compliance remain blocked.** No applicable approved tax configuration was found. Obtain registrations, transaction tax bases and classifications, effective-dated rates and exemptions, withholding thresholds, liability and remittance mappings, calendar, filing permissions, evidence and amendment rules from the responsible team. Only administrative records and manual classifications are supported.
* **Book controls.** Approve account codes, fiscal dates, opening-balance import and reconciliation, two-person review permissions, correction/reversal and year-end close policy. There is no opening balance import, retained earnings transfer or closed-period reopening. No multi-currency or FX support.
* **Statements.** Review cash equivalents, classifications, recognition basis, valuation, depreciation, fund presentation, comparatives and official layouts. These are ledger-derived management views. Do not represent them as audited or statutory statements. Cash flow shows classified net changes, without automated bank reconciliation.
* **Budgets.** Confirm funds, restrictions, cost centres, allocation amendments, carry-forward, commitments, mandatory tagging and overspend policy. Utilization is informational. No automatic rejection for exceeding allocation or untagged expenditure.
* **Investments.** Confirm bank source, interest accrual method, tax treatment, maturity, redemption, renewals and posting rules. Approval records a contract only. Principal is the recorded principal, never a calculated current valuation.
* **Audit.** Confirm engagement and severity model, reviewer independence beyond two distinct users, reassignment, reopening, escalation, retention and evidence storage. The current workflow records findings, action notes, ownership and closure history only.

Refunds and advances remain request tracking. Expense and claim settlement states are tracked separately from original requests.
