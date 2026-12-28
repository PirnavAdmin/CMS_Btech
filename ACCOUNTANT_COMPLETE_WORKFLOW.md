# Non-Teaching Accountant workspace

## Delivery verification and backend walkthrough

Use [the field map](ACCOUNTANT_FIELD_MAPPING.csv) with the steps below. Filter by Area and Endpoint, then read the field rows together. A status set records direct integration requests to the operation. It cannot certify every field, UI control or alternate approval path. A blank endpoint can indicate local navigation, printing or a derived display value. Never infer a database column from a JSON property.

1. Start in the staff portal. Identify the active college and access grants. Follow the call from the workspace through accountantApi.js or the shared endpoints to the controller in the map. Confirm the authenticated college matches the requested scope. A hidden control alone does not establish security.
2. Show the difference between a receipt and a request. A collection produces a payment and receipt. A refund request starts a separate review. Compare the original reference and remaining refundable amount before approving. Use the Admin fee view with the same filters. Never count an unapproved refund as a cash outflow.
3. Open an accounting record and show its status and history. The controller may issue SQL directly. Where the map lists a service, follow that call before inspecting storage. Compare record IDs within the same tenant, then check journal lines and report totals. A saved draft alone does not demonstrate posting.
4. In shared payroll, send the revision displayed on the reviewed row when placing a hold. A missing Accountant revision is rejected. Refresh after a stale revision. Confirm payment only once and reconcile the payment reference. The eight detailed salary response contracts include working, present, paidLeave and lop. These are returned attendance values. Keep explicit release restrictions when showing personal payslips.
5. When editing a workflow draft, verify both date controls retain the calendar date from the API timestamp. Review the saved draft before submitting. Use a distinct authorized reviewer and compare the resulting state in history. Access to Admin read screens does not itself grant approval authority.

## Demonstration checklist for the isolated run

Each numbered check has a narrow observable result. The check counts apply only to the named outcome. Consult the [delivery report](ACCOUNTANT_FINAL_REPORT.md) for regression failures, distinct API evidence and remaining gaps. The browser and migration results below belong to the integration copy through c97ef927. The second candidate has separate checks.

| # | Step and expected result | Observed |
|---|---|---|
| 1 | Sign in, open the Accountant dashboard, sign out and sign in again | UI pass |
| 2 | Open profile and review employee information | UI pass |
| 3 | Select assignment 1, try 0, 100000 and 15.123, then 125.50 | UI pass. The first three were invalid |
| 4 | Select UPI, enter ACCEPT-UPI-39802 and collect 125.50 | UI and SQL pass |
| 5 | Find payment 4 in Admin, open its receipt preview and verify the transaction reference | UI pass |
| 6 | Retrieve student 1 ledger after sign-in | API pass |
| 7 | Assess 20 then waive 5 and check 15 remaining | UI and SQL pass |
| 8 | Request refund 25.50 against payment 4 | UI and SQL pass, REQUESTED only |
| 9 | Approve prepared LAB-PLAN and open View schedule | UI and SQL pass |
| 10 | Filter for S1 and reload the 35.25 concession | UI pass on seeded balance |
| 11 | Create and update the supplier, then inspect it from Admin | UI pass |
| 12 | Submit Laboratory consumables for 1845.50 | UI and SQL pass |
| 13 | Submit separate staff claim and advance requests | UI pass |
| 14 | Check in, then check out | UI pass |
| 15 | Apply for personal leave, then cancel | UI pass |
| 16 | Edit, process, hold, release and pay salary 4. Verify revision 6 and 46450 net | UI and SQL pass |
| 17 | Download the released payroll workbook and personal payslip | UI and file checks pass |
| 18 | Create budget CAMPUS-LAB-26 for 2300, approve independently and refresh both roles | UI pass |
| 19 | Submit the fund and investment, approve and retrieve LAB-RESERVE and TERM-22 | UI submission and API approval pass |
| 20 | Reject imbalance in the form, balance and submit LAB-JOURNAL, then post | UI validation and API posting pass |
| 21 | Return and close two periods, reload the closed periods | API transitions and UI readback pass |
| 22 | Approve asset, depreciation and disposal in order | UI pass |
| 23 | Edit dated tax deadline and compare after refresh, login and Admin review | UI pass |
| 24 | Approve bank, deposit and CSV statement | UI pass |
| 25 | Match, unmatch and reverse the 85 deposit, check journal 52 | UI and SQL pass after retry |
| 26 | Approve grant and release, then record utilization against vendor payment | UI pass |
| 27 | Approve the vendor and staff payments and check journals 49 and 50 | UI and SQL pass |
| 28 | Open Finance documents and verify INV-330 and REF-109 | UI pass on retry |
| 29 | Attach and download the test PDF, compare SHA-256 with the stored blob | UI and SQL pass |
| 30 | Resolve and close REV-4. Reject a fund and a deadline | API pass with separate UI deadline rejection |
| 31 | Compare trial balance, income and expenditure, balance sheet and cash flow to posted lines | API and SQL pass on first snapshot |
| 32 | Export the fee report | UI download pass, CSV contents not exhaustively checked |
| 33 | Deny six foreign writes and hide three foreign expense records | API pass |
| 34 | Compare the April ledger after reversal with eight physical lines and check 26 shared Admin reads | API and SQL pass |
| 35 | Prove every input variant, control and permission combination in the full field map | Unverified |
| 36 | Prove every Admin field on the final upstream integration, including intended source status after linked payment | Unverified |

These 34 completed checks and two open coverage requirements do not replace the failing regression suites. The steps use disposable data. Keep approval authority separate from preparation. The same person may hold review and approval grants where the service allows this. For payment checks use a different authorized payer from the creator and approver of the underlying request.

### Final remote comparison

On 28 December origin/main advanced to e7d4d978. The isolated three-way integration retained the HOD and elective middleware additions and the Accountant changes. Backend build succeeded with 29 warnings and no errors. The frontend production build passed. A new disposable MySQL run passed 757 requests across 87 operations. The focused frontend repeat had the same 102 passes and five failures, including all 65 Accountant and 14 Payroll cases passing. Do not add the two contract run counts together as unique coverage. Full browser, Admin and deployment evidence predates this final fetch. The two new commits did not modify the Accountant wrapper or four manifest files. The actual checkout remains on 6936e923.

The linked expense and staff requests retained REQUESTED in both source registers after payment workflows reached APPROVED. Explain these states separately. Confirm the desired display with Finance before changing the source status. The field map supersedes legacy salary response shapes in the historical API inventory.

## How to demonstrate it

Use a training tenant with existing assignments and separate preparer, reviewer and College Admin sessions. These examples describe writes for a later demonstration. Use the delivery verification section for executed transactions. The numbered walkthrough also covers actions without browser proof. Substitute IDs and dates from the selected college. Compare business keys, amounts and states after refresh and sign-in. Never reuse a real transfer reference for a demonstration.

1. **Sign in and orient the team.** Open Finance overview. Confirm the college and Accountant profile before using the quick actions. Compare Fees assigned, Fees collected, Outstanding fees and Overdue fees with daily collections and category totals. These are read-only. Select the same college in Admin. Open Fee Management and Finance registers at `/fees/registers`. Use `/faculty/payroll` separately for payroll. Personal leave and private slips stay tied to the employee.
2. **Collect a fee.** Student accounts → Accounts. Search by student, code or fee. Select a positive open balance, click Ledger and check the assignment, then Collect. In Record payment select that outstanding record, enter 100.00 principal, zero fine, UPI, a permitted payment date and a fresh reference such as TRAIN-2401. Remarks are optional. Non-cash requires a reference. Click Record Payment once. Expect a payment ID and receipt ID. Open Receipts, find the receipt number, open the printer icon and Print receipt. Verify principal, fine and total against history and the reduced open balance. In Admin use the transaction reference to open receipt detail. If the request times out, check history before retrying.
3. **Assess or waive.** Outstanding & fines → Assess fine. Choose the fee, LATE_PAYMENT, reason “Late instalment”, 10.00 and assessment date. Check assessed, waived and pending amounts. The validation SQL requires a waiver reason but only clearly updates waived_amount and audit fields. Separate waiver reason retention is unverified. Waive 3.00 with a documented reason. Expect 7.00 pending if no other activity. To collect it, select the matching fine ID alongside positive principal. Reject amounts above the outstanding part. Client money checks use at most two decimals and a maximum of 9,999,999,999.99.
4. **Plans and aid.** Find a plan by code, name, batch or category. View schedule and check the instalment number and date. Approve only a submitted plan with authorization. Confirm approval sends its current revision. Reload on conflict. Search Scholarships by student or plan to show recorded concessions. There is no scholarship award editor here.
5. **Request a refund.** Refunds → New refund request. Select the original payment, wait for its available limit, enter 10.00 within that limit and a reason such as duplicate collection. Open Details and compare the request in Admin. The original receipt and balance stay unchanged. No payout button is established.
6. **Register a supplier and bill.** Expenses & payables → Vendors → Add vendor. Enter V01 and Campus Paper, optional contact details and ACTIVE status. Save, search by code and Edit the contact. In Payables choose New expense request, Office, “Printer paper”, 1200.00 and the optional vendor. Add supporting-document metadata with label Invoice and reference INV-24. Remove metadata drops the unsaved line. Submit and check Details, history, Finance documents and Admin using the request code. A document reference does not upload a file.
7. **Track staff requests.** In Staff claims use New request, CLAIM or ADVANCE, Travel, “Site visit”, 450.00 and optional evidence metadata. Open requests and check status. An original submission creates tracking records only. For eligible settlements open Expense or Claim, link the numeric request ID and proposed amount, complete the draft cycle below and then create Payment against the approval. Use the authorized expense debit, cash credit, period and flow class. Check the resulting journal. Do not infer advance recovery from a claim.
8. **Process payroll.** Payroll register → choose month → search employee, department or status → New salary. Choose employee, gross 5000, deductions 100 and payday within the selected month. Save Draft and verify 4900 net. Edit only the current draft. Hold requires a reason, Release requires Hold. New salary, Process and Confirm payment require salaryCreate. Edit draft, Hold and Release hold require salaryEdit. Process a Draft, then Confirm payment only after actual payment with its reference. Refresh before another transition. Check the same employee and month in Admin payroll. Export released payslips produces a workbook under export permission. Open My staff account or Payslip as the employee, view details, download PDF or print where available. A future payday can leave a paid row unreleased.
9. **Self service.** Attendance → select month, review daily records, Check in and Check out only for the signed-in employee when enabled. Leave → review balances and active types → Apply for leave. Choose an available type. Policy follows the selected balance. Enter ordered from/to dates and a reason of up to 1000 characters such as “Personal”. The client sends days zero for server determination. Check the resulting request before using Cancel on a pending request. No manager approval is demonstrated here.
10. **Set up the books.** Expenses → Budgets & funds → Fiscal periods. New record → P1, January, 2026-01-01 through 2026-01-31 in an unused demonstration year. Submit for review. As independent reviewer View → Decision → APPROVE, enter a review note and Record decision. Repeat for fund OPS and suitable accounts. Create a budget with approved period, fund, expense account and allocation 10000. Compare SUBMITTED then APPROVED in both sessions.
11. **Post and verify.** General ledger → Journals. Use unique code JR-24, description “Training supplies”, an open period and entry date within it. Debit approved expense 125.25 with applicable budget and credit cash 125.25 with OPERATING. Add line or Remove within the 2–200 line limit. Submit and independently approve. Check lines and history, posted ledger, budget utilization and equal trial totals. Select the same fiscal period in Income & expenditure, Balance sheet and Cash flow. An unbalanced entry must fail. Avoid closing a real period for a demo.
12. **Assets and compliance.** Fixed assets → Asset. Record equipment at 1200, zero residual, STRAIGHT_LINE and 12 equal periods. Approve, then run Depreciation with the asset, period and accounts. Expect 100 for this charge. Useful life is 1–600 and depreciable cost must allow at least one cent per period. Duplicate periods fail. Disposal ends future charges. In Tax & compliance create a classification, applicability reference, rate and effective interval, then link an in-range Transaction and a Deadline. Show approved JSON export. Rates and dates are operator inputs.
13. **Bank and investments.** Cash book → Bank, register an approved cash-classified bank ledger account. Deposit 500 from a different cash account in an open period. Compare with internal fee references. In Bank reconciliation import a headerless line such as `ST24,2026-01-12,IN,500,Deposit` for that bank, maximum 100000 bytes. Approve the statement then Match its posted journal. Check direction and amount. Unmatch before Reverse. In Fixed deposits record institution, instrument, principal, start and maturity then check the review history.
14. **Grants and audit.** Grants & project funds → Grant. Select funding source, amount 5000 and award reference. Approve before Release and Utilization. Link a valid posted payment for utilization. Check the utilization certificate view and approved grant export. Reports & audit → MIS & audit trail shows fee totals, payment history CSV export, request events and separately authorized payroll events. Page with Previous and Next. Audit observations → assign an owner, due date and evidence reference, then follow resolution and independent closure below.

## Two approval patterns

Register submissions go directly to SUBMITTED. View history before recording a versioned decision. Finance workflow tabs instead use New → Save draft → Open → Edit draft or attach a PDF up to 2 MiB → Submit → REVIEW → APPROVE. REJECT ends the workflow. Cancel dismisses unsaved edits. Refresh and filter by code, name or status to see the latest result. File downloads are audited. An Admin register read grants no approval authority.

The UI requires ready access, a matching positive college, NON_TEACHING Accountant designation, no student role and no preview. Fees and payroll each require module view and their own accountantAccess flag. Payment, create, edit, salaryCreate, salaryEdit, payrollExport, checkIn and checkOut have separate gates. Book grants and reviewer separation still apply. See [screen mapping](ACCOUNTANT_IMPLEMENTATION.md) and [acceptance results](ACCOUNTANT_FINAL_REPORT.md).

## What changes on screen

| Control | Input and effect | Persistence |
|---|---|---|
| Search, filter, tab or page | Optional text such as V01, or choose a displayed category, month or period. Clear text to widen results. Previous and Next stop at the page limits. | No financial write. API query options in the reference may exceed the exposed UI filters. |
| Refresh, Retry, Dismiss, Close, Back to register | Reload after an error or dismiss the current message or editor. Reopen a stale row before acting. | No approval. Closing an editor can discard unsaved values. |
| Receipt printer, payment history export | Open a returned receipt or export the college history. Search by receipt number for the detail. | Browser print or CSV from retrieved records. No payment creation. |
| Payroll export and personal PDF | Management export uses the selected month and payroll permission. A personal download requires released detail. | Workbook or client document. No salary transition. |
| Export approved | In Tax, Transaction, Deadline or Grant filter the list before export. | Browser JSON with approved rows and related records. The grant certificate is a non-statutory draft. |
| Attach and Download | Select an owned draft and a valid PDF. Reopen the record and click the filename to retrieve it. | Workflow file storage and download audit. Expense document metadata alone has no download. |

Workflow entries persist as JSON in acct_workflows.payload with college_id, kind, code, state, revision and optional journal_id. Decisions append actor, action_name, snapshot and recorded_at to acct_workflow_events. Register headers use acct_records with type-specific detail keyed by college and ID. History reads acct_events. Posting writes acct_journals and acct_lines. Never add receipt totals to journal totals without checking whether a posting exists.

## Reading the field map

Filter [the CSV](ACCOUNTANT_FIELD_MAPPING.csv) by endpoint and method for the operation, input properties, examples, result shape and permissions. UI rows point to source lines. A repeated field label links to its first form. Use the API property rows for other occurrences. For an opener the operation shown is the eventual submission. Query examples are illustrative subsets. JSON shapes describe data, not complete network captures. Dependencies are module-level unless a column or procedure is explicitly identified. Blank details are unverified or inapplicable. The collection installment-plans and payroll staff-bank-details routes have controller code and review SQL only in this analysis. The visible schedule uses academic plans. Do not install AccountantScreenGaps_REVIEW.sql as part of normal deployment.


<!-- generated -->
## Navigation and shared tabs

The same register can appear through several entry points. These are the tab groups in AccountantWorkspace. Dashboard, profile, bank reconciliation and tax also have direct destinations.

| Group key | Tabs in display order |
|---|---|
| student-accounts | Accounts / Outstanding & fines / Record payment / Receipts / Student ledger / Fee plans / Instalments / Scholarships / Refunds |
| staff-accounts | Staff accounts / Payroll register / Advances & reimbursements |
| expenses | Payables / Vendors / Staff claims / My staff account / Payroll / Budgets & funds / General ledger / Trial balance / Fixed assets |
| funds-grants | Fund register / Utilization certificates |
| cashbook | Cash book / Fixed deposits |
| financial-statements | Income & expenditure / Balance sheet / Cash flow |
| fee-reports | MIS & audit trail / Audit observations / Finance documents |

## Draft form reference

Every New workflow has a unique code, description and date. Kind follows the selected tab. Location, department and custodian are optional. The other listed inputs are required in the normal single-entry editor. Date means acquisition for assets, effective start for tax and filing due date for deadlines. A CSV replaces the statement inputs except bank. Numeric IDs in examples must resolve in the same college.

| Kind | Additional entry properties |
|---|---|
| Asset | category, location, department, custodian, amount, reference, life, residual |
| Depreciation | parent, period, debit, credit |
| Disposal | parent, reference |
| Tax | category, reference, rate, end |
| Transaction | parent, amount, reference |
| Deadline | parent, reference |
| Bank | link |
| Deposit | parent, credit, period, amount |
| Statement | parent, amount, category |
| Unmatch | parent, reference |
| Match | parent, link |
| Reverse | parent, period |
| Expense | link, amount |
| Claim | link, amount |
| Payment | parent, amount, period, debit, credit, category |
| Grant | link, amount, reference |
| Release | parent, amount, reference |
| Utilization | parent, link, amount, reference |

Parent means an approved record. Use Asset for depreciation or disposal, Tax for transactions or deadlines, Bank for deposits and statements, Statement for matching, Match for unmatching, Deposit for reversal, Expense or Claim for payment and Grant for releases or utilization. Link means a bank ledger account for Bank, posted journal for Match, request ID for Expense or Claim, funding source for Grant and posted payment for Utilization. Debit and credit select accounts. Period selects an open fiscal period.

## Operation reference

The following sections consolidate the repository's [API handover](Backend/Docs/AccountantWorkspace.md). Use the [current deployment commands](ACCOUNTANT_MIGRATION_COMMANDS.md) for installation. Where an older handover refers to missing settlement, distinguish the original request from the separate workflow register.


Use the Swagger bearer authorization for the signed-in employee and send `X-College-Id` for the assigned tenant. Prefix every path below with `/api/v1`. Use positive integer IDs, JSON bodies, camelCase fields, ISO dates and decimal money with at most two fractional digits. GET inputs are query parameters unless embedded in the route. POST and PUT inputs are JSON except explicit query strings. The tables describe the successful payload under `data` for envelope responses. A page carries items and totalCount. Use page and pageSize, starting at 1 and keeping pageSize at most 100.

The server resolves tenant and actor, checks the live NON_TEACHING assignment and Accountant designation for workspace privileges, and applies module and user permissions. Never pass a user ID to select a personal payroll account. Handle validation (400), authentication (401), permissions or college mismatch (403), hidden or missing records (404), and conflicts (409). On a conflict reload the record before resubmitting. Preserve correlation IDs for troubleshooting. Empty lists are valid.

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

**Existing API.** Call `GET /api/v1/fee-finance/document-references?page=1&pageSize=25` with the same bearer token and college header as the expense register. The backend checks the active Accountant workspace grant for fees/view and the selected college. The React path is AccountantReport -> accountantApi.documents -> feeFinanceApi.documentReferences. The client validates the page before displaying a count and renders a separate alert on load failure.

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

## Screen index

These links locate literal labels, hints, buttons and column headings. Shared components include conditional and alternate views. Dynamic actions and columns depend on status, selected register and permission as described above.

### AccountantWorkspace

**Fields**  [Outstanding fee record](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Fee amount (₹)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Fine amount (₹), if collecting a fine](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Fine ID](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Payment mode](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Payment date](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Transaction reference](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Remarks (optional)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L562) &middot; [Student](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L566) &middot; [Vendor code](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Vendor name](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Contact name](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Email](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Phone](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Address](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Lifecycle status](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Category (institution-defined)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Description](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Requested amount (₹)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Vendor (optional)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Document label](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Document type (optional)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Reference code (optional)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Request type](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L596) &middot; [Category](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L596) &middot; [Evidence label](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L596) &middot; [Fine type](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L608) &middot; [Reason](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L608) &middot; [Amount (₹)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L608) &middot; [Assessed on](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L608) &middot; [Waived amount (₹)](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L609) &middot; [Original payment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L610)

**Filters and hints**  [Student, code or fee](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L561) &middot; [Receipt, student or payment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L565) &middot; [Plan name, code, batch or category](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L567) &middot; [Plan, batch or installment number](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L568) &middot; [Student, code or fee plan](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L569) &middot; [Request, category, vendor](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L571) &middot; [Vendor, contact or code](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L573) &middot; [Request, staff member or category](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L574)

**Actions**  [Retry](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L519) &middot; [Record Payment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L542) &middot; [Open requests](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L558) &middot; [Assess fine](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L564) &middot; [New refund request](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L570) &middot; [New expense request](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L571) &middot; [Add vendor](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L573) &middot; [New request](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L574) &middot; [Export college fee payment history](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L584) &middot; [Cancel](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L593) &middot; [Remove metadata](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Add supporting-document metadata](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L594) &middot; [Close](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L595) &middot; [Remove evidence metadata](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L596) &middot; [Add evidence metadata](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L596) &middot; [Print receipt](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L598) &middot; [Confirm approval](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L605) &middot; [View schedule](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Approve](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Details](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Edit](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Collect](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Ledger](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Waive](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L656)

**Columns**  [Fee category](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L552) &middot; [Assigned](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L552) &middot; [Collected](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L552) &middot; [Pending](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L552) &middot; [Plan](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Academic scope](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Batch / audience](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Category ID](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Cycle / payment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Total](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Status](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L619) &middot; [Batch](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L620) &middot; [Cycle](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L620) &middot; [Installment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L620) &middot; [Due date](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L620) &middot; [Amount](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L620) &middot; [Payroll month](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Employee](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Designation](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Gross](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Deductions](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Net pay](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Paid date](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L622) &middot; [Request](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Student](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Original payment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Original total](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Requested](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Submitted](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L623) &middot; [Fee plan](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L624) &middot; [Academic year](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L624) &middot; [Assigned amount](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L624) &middot; [Recorded concession](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L624) &middot; [Net assigned](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L624) &middot; [Assigned on](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L624) &middot; [Vendor](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Contact](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Email / phone](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Lifecycle](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Created](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Action](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L625) &middot; [Category](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L626) &middot; [Requested amount](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L626) &middot; [Staff member](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L627) &middot; [Type / category](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L627) &middot; [Description](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L627) &middot; [Student / code](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Fee record](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Programme](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Payable](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Paid](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Fine pending](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Balance](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Actions](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L631) &middot; [Fee](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L643) &middot; [Fee balance](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L643) &middot; [Fine balance](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L643) &middot; [Receipt / payment](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L655) &middot; [Date](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L655) &middot; [Mode](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L655) &middot; [Fee amount](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L655) &middot; [Fine](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L655) &middot; [Reason](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L656) &middot; [Assessed](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L656) &middot; [Waived](Frontend/src/pages/staff-portal/AccountantWorkspace.jsx#L656)


### AccountantPayroll

**Filters and hints**  [Employee, department or status](Frontend/src/pages/staff-portal/AccountantPayroll.jsx#L118)

**Actions**  [New salary](Frontend/src/pages/staff-portal/AccountantPayroll.jsx#L115) &middot; [Export released payslips](Frontend/src/pages/staff-portal/AccountantPayroll.jsx#L116) &middot; [Refresh](Frontend/src/pages/staff-portal/AccountantPayroll.jsx#L117) &middot; [Close](Frontend/src/pages/staff-portal/AccountantPayroll.jsx#L152)


### AccountantReport

**Actions**  [Previous](Frontend/src/pages/staff-portal/AccountantReport.jsx#L54) &middot; [Next](Frontend/src/pages/staff-portal/AccountantReport.jsx#L56) &middot; [Refresh register](Frontend/src/pages/staff-portal/AccountantReport.jsx#L57)


### AccountingPanel

**Actions**  [Previous](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L90) &middot; [Next](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L92) &middot; [Record decision](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L171) &middot; [Remove](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L273) &middot; [Add line](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L276) &middot; [Back to register](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L309) &middot; [New record](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L310) &middot; [View](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L318) &middot; [Refresh](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L331)

**Columns**  [Details](Frontend/src/pages/staff-portal/AccountingPanel.jsx#L79)


### FinanceWorkflows

**Filters and hints**  [Code, name or status](Frontend/src/pages/staff-portal/FinanceWorkflows.jsx#L140)

**Actions**  [Refresh](Frontend/src/pages/staff-portal/FinanceWorkflows.jsx#L130) &middot; [Save draft](Frontend/src/pages/staff-portal/FinanceWorkflows.jsx#L183) &middot; [Cancel](Frontend/src/pages/staff-portal/FinanceWorkflows.jsx#L183) &middot; [Edit draft](Frontend/src/pages/staff-portal/FinanceWorkflows.jsx#L203) &middot; [Submit](Frontend/src/pages/staff-portal/FinanceWorkflows.jsx#L204)


### AccountantAttendanceHub

**Actions**  [Retry](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L77) &middot; [Attendance](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L78) &middot; [Leave](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L78) &middot; [Payslip](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L78) &middot; [Check in](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L81) &middot; [Check out](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L81) &middot; [Apply for leave](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Cancel](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82)

**Columns**  [Date](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L81) &middot; [Status](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L81) &middot; [Check-in](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L81) &middot; [Check-out](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L81) &middot; [Leave type](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Entitlement](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Used](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Pending](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Available](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Type](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Dates](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82) &middot; [Days](Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx#L82)


### StaffAttendanceLeave

**Actions**  [Previous Month](Frontend/src/pages/staff-portal/StaffAttendanceLeave.jsx#L234) &middot; [Download PDF](Frontend/src/pages/staff-portal/StaffAttendanceLeave.jsx#L237) &middot; [Print Payslip](Frontend/src/pages/staff-portal/StaffAttendanceLeave.jsx#L238)


### StaffPayroll

**Actions**  [Close](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L187) &middot; [Download PDF](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L187) &middot; [Refresh](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L277)

**Columns**  [Month and year](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298) &middot; [Gross salary](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298) &middot; [Total deductions](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298) &middot; [Net salary](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298) &middot; [Payment status](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298) &middot; [Payment date](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298) &middot; [Actions](Frontend/src/pages/staff-portal/StaffPayroll.jsx#L298)
