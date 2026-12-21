# Accountant verification | feature/accountant-workspace

## Monday demonstration | Chrome closeout, 20 December 2026

**Ready for a guided demo on the isolated stack, conditional on a weekday punch check.** All 11 Accountant menu destinations were exercised in real headless Chrome. The 42 PASS total below measures cumulative backend coverage. It does not count browser actions. PASS here covers the named browser path only. PARTIAL identifies unexercised controls or transitions. No unresolved failure reproduced on the tested paths after fixes. The existing 42-row table maps the numbers to endpoints and SQL.

| Area and mapping | Chrome result | HTTP, persistence and limits |
|---|---|---|
| Sign-in and dashboard (1) | PASS | Synthetic A and B login forms, bearer access and dashboard 200. Blocked dashboard request in Chrome produced Retry. Restored network and Retry fetched 200 with collected 1200. B could not click Record Payment. |
| Student accounts, outstanding, collection, history, receipts and ledger (2–6) | PASS | Opened account, collection, receipts and ledger tabs. Directory GET pages 1 and 2. Prior Chrome P1 selected 1001, posted 1200 including fine, opened receipt 1, ledger 4000. No repeated payment. |
| Fines, plans, instalments and concessions (7–10) | PASS | Reread fine 300 waived 100 pending 0, approved schedule and concession 500. Prior P1 used Chrome for assessment, waiver and plan approval. |
| Refund request (11) | PASS | Selected payment 1. Limit GET 1200. Excess 1201 did not send POST. Submitted 50, POST 201, refreshed list and GET detail 200 REQUEST_CREATED. SQL request 1 REQUESTED and original payment still 1200. No payout. |
| Vendors, expenses, staff claims, advances and settlement (12–16) | PARTIAL | Prior Chrome P2 created and edited vendor and submitted requests. Reread active vendor, invoice and requests. Chrome Expense 14 and Claim 15 showed outstanding 0. Settlement decisions and journal checks used HTTP/SQL. |
| Payroll, personal salary and downloads (17–21) | PASS | Prior Chrome P3 draft/edit/hold/release/payment and file checks below. Reopened payroll after My staff account. B saw management rows without New salary or Export and personal 40000 only. A's Attendance payslip now shows F90 net 48500 and November empty. |
| Periods, accounts, budgets, journals and trial balance (22–26) | PARTIAL | Chrome showed FEB26, SCIENCE, five accounts, seven journals, six filtered cash lines and trial balance. A POST budget 17 allocation 3000 returned 201. B viewed history and approved via PUT 200. SQL and refreshed GET APPROVED, actor 92 v29. Period and journal creation/closing verified by API. |
| Fixed assets (27) | PARTIAL | Asset, Depreciation and Disposal tabs showed asset 1 disposed, accumulated 300 and book value 300. Writes via API. |
| Cash book, banks and fixed deposits (28–31) | PARTIAL | Chrome showed receipt 1200, filtered posted ledger, Bank and Deposit. A submitted DEMO-FD 2500 via POST 201. B approved with PUT 200. Refreshed register, SQL investment 16 and history v30 agreed. Deposit/reversal writes via API. |
| Reconciliation (32) | PARTIAL | Sidebar navigation and fee history GET 200. Statement 11 Unmatched, match 12 Cancelled, unmatch 13 and reverse 9 visible. Changes via API. No external bank connection. |
| Tax (33) | PASS for tax record, PARTIAL for linked actions | Chrome created and reopened DEMO-TAX, edited its description, preserved Dec 1 through Mar 31, filtered to one row and submitted. B reviewed and approved. SQL and GET workflow 21 APPROVED v5 with actors 90/92/92. Deadline and Transaction tabs showed prior API rows 5/6. |
| Grants (34) | PARTIAL | Opened sidebar, Release 19, Utilization 20 and certificate tab. Grant 18 showed 2000 allocated, 1500 released, 1000 used. Prior Chrome JSON checked. Writes via API. |
| Statements (35–37) | PASS | Selected FEB26 on all three tabs. All reports 200. Revenue 5000, cash 3450, bank 100, cash flow closing 3550 matched SQL-backed ledger. |
| Reports, audit and finance files (38–40) | PARTIAL | Chrome MIS, payroll audit, observation 8 CLOSED and invoice metadata visible. Attached Chrome-generated DemoTax.pdf through workflow 21, POST 200. SQL file 1, GET 200 and byte-identical download. Observation lifecycle via API. |
| Attendance (41) | PARTIAL | Self GET 200, F90 linked. Sunday correctly disabled both punches. Prior automated API fixture exercised both writes. Weekday browser punch pair pending. |
| Leave (42) | PASS | First POST denied 403 with permission message and no insert. Corrected synthetic role prerequisite. Dec 23 request POST 201, SQL Pending and UI available 10 to 9. Cancel PUT 200, SQL Cancelled and UI back to 10. Restricted D GET 403. |

**Action map additions.** Login uses POST /api/v1/auth/login and GET /api/auth/me/access. The Attendance payslip tab uses GET /api/v1/profile and personal P/payslips?month=yyyy-MM. Payroll management uses management=true. Changing a report period or account calls the corresponding S route. Register View loads decision history. Workflow Open, tab selection and text filtering reuse the loaded register. PDF attachment uses POST A/files then GET A/files/{id}. Grant JSON and personal PDF generation are client-side. Print dialogs, every filter combination, CSV import, every alternate decision and all role permutations were not exercised in Chrome.

**Fixes verified.** Kept the Expenses tabs after opening My staff account. Gave the two accounting panels distinct React keys and confirmed a single Bank form after switching screens. Exposed existing reconciliation and grant routes in the sidebar. Matched personal payslips using self attendance faculty ID when available and suppressed fictional values and downloads for missing Accountant slips. Normalized workflow timestamps for HTML date fields. No backend change.

**Environment and tests.** Reverified the same UUID, loopback 3307, isolated routes and listeners below. Only fixture 9001 received the missing refund-limit procedure, leave schema, campus/section/allocation dependencies, two fn_flp functions, employee joining date, annual policy and synthetic attendance/leave grants. Leave creation requires role permission as well as user access. D remained denied. Wrong-college budget GET 403. SQL in 9002 showed zero accounting records and workflows. No shared migration. The additional synthetic workflow raises the earlier count from 20 to 21.

Backend build passed with zero warnings/errors. Vite production build passed with bundle-size warning. Focused Vitest passed 74/74 across four files including five new regression cases. Prior 146 backend checks and 379 API checks retained separately. No full-suite rerun.

**Monday preflight.** Verify the isolated listeners and tenant route before opening http://127.0.0.1:15173. Sign in as A in 9001, choose student 1001, December 2026 payroll and FEB26 reports. Use B separately for review. Do not replay approved records. On a permitted weekday check in, refresh history, then check out after the allowed interval and confirm both timestamps. If the temporary services or fixtures are gone, stop and restore the isolated environment before demonstrating writes. Generic request logging remains a separate environment caveat below.

## Earlier isolated backend closeout | 19-20 December 2026

**42 PASS, 0 FAIL, 0 BLOCKED across the numbered backend groups, cumulative.** Closed 15 gaps from the P1 checkpoint. Prior passes retain their original evidence. No new full-suite or production certification. No application, frontend or shared configuration edits this pass.

**Scope.** Before writes the temporary harness checked MySQL UUID 7bb8bdfa-fbc8-11f1-a47d-842afdcab8d2, PID 3076, 127.0.0.1:3307, dedicated acct-p0-2mexsfrf/data, both catalog routes, isolated API 19001 and Vite 15173 listeners and absence of observed test connections to 3306. Only synthetic cms_btech_college_9001 and cms_btech_college_9002. No real transfers. Do not replay these records. Added isolated finance, accounting and payroll structures from the scripts/template below and fixture payroll grants. These direct fixture extracts do not demonstrate a migration deployment.

**Chrome and API.** A used Chrome for vendor create/edit, payables, staff requests, own draft create/edit, transitions, register, own account and downloads. Second salary and permission checks used HTTP. See numbered rows for SQL and GET results. Vendor, expense and staff creates returned 201, vendor edit 200. Bad creates returned 400, restricted and mismatched writes 403, foreign vendor and request details 404. An expired test JWT required fresh login. No duplicate submission.

**Payroll.** Both initial process POSTs returned 500 because the synthetic schema lacked faculty_attendance. SQL still showed Draft revisions 2 and 1. Added only its empty clean-template definition in both fixtures and retried successfully. Payroll audit 1 recorded Draft -> Draft -> Processed -> Hold -> Processed -> Paid, payroll 2 Draft -> Processed -> Paid. Both due Dec 15, 2026, fixture offset +05:30. Management GET returned Paid 1 v6 and 2 v3. Each employee's request for the other's personal detail returned 404. College 9002 had zero payroll rows. Bad deductions 400, D edit and wrong tenant create 403, foreign detail 404. No backend defect reproduced after fixture repair.

**Accounting HTTP and SQL.** A submitted, B reviewed and approved, C reviewed and approved payments. Authenticated workflow POST then PUT SAVE, SUBMIT, REVIEW, APPROVE returned 200. GET and SQL agreed for all 20 APPROVED revision 5 rows on kind, amount, parent, link, journal, creator, reviewer and approver. 100 workflow events. For journals 10-15 compared every GET line to SQL and checked debit = credit = workflow amount and POSTED. Self-review and B payment review 403. Anonymous register 401, D and wrong college 403, E empty with zero SQL workflows and journal 15 lines 404. Generic activity logging also reported database write failures in this reduced fixture. Domain audits are verified separately. Check middleware logging in a fully provisioned environment.

### Selected requests from this run

Use the route abbreviations below with synthetic JWT and X-College-Id 9001. Selected fields only. IDs are snapshots.
~~~text
PUT F/vendors/1 {"vendorCode":"P2-001","vendorName":"Synthetic Campus Paper Ltd","status":"ACTIVE"} -> 200
POST F/expense-requests {"vendorId":1,"category":"Office","description":"Synthetic printer paper","amount":1000,"supportingDocuments":[{"label":"Invoice","documentType":"Bill","referenceCode":"P2-INV-001"}]} -> 201 REQUESTED
POST P/salary-records {"collegeId":9001,"facultyId":92,"grossSalary":42000,"deductions":2000,"payrollMonth":"2026-12","payDate":"2026-12-15"} -> 201 Draft 2 v1
POST P/2/process {"revisionNo":1} -> 200 Processed v2
POST P/2/confirm-payment {"revisionNo":2,"paymentReference":"P3-B-DEC"} -> 200 Paid v3 net 40000
POST A/funds {"code":"SCIENCE","description":"Campus SCIENCE"} -> 201 id 7
PUT A/workflows {"id":17,"revision":4,"action":"APPROVE"} -> 200 APPROVED v5 journal 15
GET A/reports/general-ledger?periodId=1&accountId=2 -> 200 net 3450
~~~

### Team handoff

Backend build passed with zero warnings/errors. FinanceOperations 51, FeeRefundManagement 80 and FeeConcessions 15 passed. Existing tests and new disposable HTTP checks covered the gaps. No backend patch or regression test added. Prior 379 checks were not rerun. Review only this report from this pass. Exclude local settings and review earlier frontend work separately.

From repository root, use an approved test profile and independently verify catalog host, tenant route and schema history first. The commands below preview only. Select only missing scripts on a clean compatible base. Stop on partial schemas or mismatched checksums. Ensure users, faculty, departments, attendance, payroll and audit tables, sp_payroll_read/save/transition, fee and refund dependencies, currency, timezone and scoped grants exist. Payroll definitions are in Backend/Database/Templates/cms_btech_clean_template.sql. Do not import the template into existing databases.

~~~powershell
dotnet build Backend/BTech.csproj
if ($LASTEXITCODE) { throw 'Build failed' }
$id = [long](Read-Host 'Approved disposable college ID')
if ($id -le 0 -or $id -eq 118) { throw 'Check disposable target' }
./Backend/Database/DeployAccountant.ps1 -VerifyOnly
Push-Location Backend
try {
  foreach ($file in '20261216_CreateAccountantExpenseFoundation.sql','20261216_CreateStaffFinanceRequests.sql','20261216_CreateFeeRefundRequests.sql') {
    dotnet run --no-build -- --deploy-tenant-schema "--college-id=$id" "--script=Database/Migrations/$file" --dry-run
    if ($LASTEXITCODE) { throw "Preview failed for $file" }
  }
} finally { Pop-Location }
./Backend/Database/DeployAccountant.ps1 -CollegeId $id
~~~

Only after separate DBA approval, apply missing prerequisites in order by removing --dry-run from the loop, then preview again and use `./Backend/Database/DeployAccountant.ps1 -CollegeId $id -Apply` for approved ledger deployment. The wrapper orders 20261218_01_AccountingTables.sql, 20261218_02_AccountingProcedures.sql, 20261218_03_FinanceWorkflows.sql and 20261218_04_RefundRequestLimit.sql. Recheck schema history, routine execution grants and independent reviewers. These deployment commands were not run in this pass.

## Earlier isolated run | P0 recovered, P1 passed 5 of 5

**Isolation PASS.** Verified MySQL PID 3076, UUID 7bb8bdfa-fbc8-11f1-a47d-842afdcab8d2, 127.0.0.1:3307 and %TEMP%/acct-p0-2mexsfrf/data before DDL. Both catalog routes pointed to 3307. Rechecked identity, routes and isolated app processes before financial requests. No test connection to 3306 observed. Vite 15173 proxied to ASP.NET Core 19001. No restart required.

**Schema PASS.** Resolved the original USER_ACCESS_SCHEMA_INCOMPLETE 503. Compared Backend/Services/Invitations/UserAccessSchema.cs with Backend/Database/AdminManagement/User_Access_Invitation_Diagnostics_R10.sql and Backend/Database/Templates/cms_btech_clean_template.sql. Applied only the two missing CREATE TABLE definitions from the clean template in each of cms_btech_college_9001 and cms_btech_college_9002. No master changes or copied data. SHOW CREATE TABLE matched after whitespace normalization. Both tenants passed all 46 required column checks. Verified user_access_audits PK audit_id and ix_ua_target(target_user_id,audit_id), user_access_invitations PK user_id, unique uq_ua_token(token_hash) and FK user_id to users.user_id.

**HTTP authentication PASS.** Login and bearer GET /api/auth/me/access returned 200 for A (90), B (92), D (94) in 9001 and E (95) in 9002. JWT subjects and colleges matched. A can collect. B can view/edit but cannot create or collect and has SQL review-only acct_access. No accounting approval tested. D lacks fees. Pending GET anonymous 401, D and both mismatched college headers 403. A and B saw only 1001/1002, E only 2001.

**Browser PASS.** Headless Chrome, fresh profile, real A login form, Vite, API and synthetic MySQL. Dashboard initially showed 9500 outstanding. All five P1 rows below used the UI and separate SQL and HTTP checks. Other identities and negative tests were HTTP only. A temporary guard path error prevented the first plan confirmation from reaching the server. Confirmed unchanged revision 2, corrected the temporary harness path, reverified isolation and retried successfully.

### P1 read-back details

- Directory GET pageSize 100 returned 100 + 1 with exact IDs 1001-1101. SQL count 101. Browser showed 101 options and selected 1001. D 403.
- Browser assessed fine 1 on fee 1001 (201), then waived 100 (200). SQL amount 300, waived 100, net 200. UI refresh and GET confirmed 200 pending. Excess waiver 301 rejected 400. D assessment and waiver 403.
- Browser recorded synthetic CASH 1000 tuition plus 200 fine (201), opened REC-20261219-00000001 and reloaded ledger/history. SQL payment 1 and receipt 1 linked to fine 1, both actor 90. GET receipt and history matched 1200 total. Fine paid 200, pending 0. Ledger balance 4000. Dashboard collected 1200, pending 8500. B, D and wrong college payment POST 403, excess fine amount 201 rejected 400. E receipt 404, D receipt 403. Exactly one payment and receipt in 9001, zero payments or fines in 9002.
- UI and GET showed two 2500 instalments due Jan 15 and Feb 15 2027. Browser approval of plan 90012 from SUBMITTED revision 2 returned 200. Refreshed UI, GET and SQL agreed on APPROVED revision 3, total 5000. One approval audit by 90. Stale revision 409, D list and approval 403, E list empty. No publication.
- Scholarships UI, GET and SQL agreed on existing assignment 1002, assigned 5000, concession 500, net 4500. D 403, E zero results.

Directory and concessions were reads. Financial writes affected only synthetic 9001. No external transfer. Do not repeat the payment or approval on these records. Temporary browser closed.

## Workflow checklist and handoff

[Timezone retest and remaining owners](#payroll-timezone-retest--19-december-2026)

**42 action groups across nine sidebar entries and related routes. 42 PASS, 0 FAIL, 0 BLOCKED.** Count only the numbered rows. PASS covers the specified action through existing browser plus SQL evidence or a prior authorized isolated API and MySQL read-back. It does not certify every action in a screen, current tenant readiness or a new browser run. FAIL is a reproduced prerequisite failure. BLOCKED includes partial chains. Cumulative counts include prior runs. Groups 6-10 passed in P1. The closeout above covers the final 15.

Source inventory follows StaffPortalLayout.accountantSidebarOrder, StaffPortal routes, AccountantWorkspace tabs, AccountingPanel, FinanceWorkflows, attendance and personal payroll. The nine entries are dashboard, student accounts, expenses, cash book, tax, financial statements, reports, attendance/leave and personal payroll. Profile redirects to the shared profile. Funds/grants and reconciliation have route handlers but are absent from accountantSidebarOrder. Frontend owner should confirm intended discovery and check the linked utilization tab. The fee receipt comparison is internal. There is no detected missing controller for a wired action. No automatic fee-to-journal posting, external transfer, bank feed, statutory filing or certified grant submission was verified.

All routes start with /api/v1/. C = fee-collection, F = fee-finance, A = fee-accounting, P = faculty-payroll, T = faculty-attendance, L = faculty-leave. Braces denote route IDs. See the samples below for query keys, JSON and return fields.

- R name means GET/POST A/{name}. D means PUT A/records/{id}/decision with current version, action and note, then GET A/records/{id}/history. Independent reviewer required. Records share acct_records and acct_events.
- S name means GET A/reports/{name}?periodId={id}. Select a qualifying period first. Financial statements are based on posted journals.
- W kind means POST A/workflows with entry.kind, PUT A/workflows with id, revision and action, GET A/workflows with items, files and events. Fixture sequence was draft 1, SAVE 2, SUBMIT 3, REVIEW 4, APPROVE 5. Submitter 90 denied own review. Reviewer 92, separate eligible payment reviewer 93. Stale revision 409. WorkflowCases verified 21 items and SQL count of six linked posted journals in aggregate. This alone does not prove each kind's balances.

| # | Workflow | API | SQL dependency | Status | Evidence or next check |
|---|---|---|---|---|---|
| 1 | Dashboard | GET C/dashboard | sp_fc_dashboard | PASS | Browser loaded. Fixture collected 0 then 100. |
| 2 | Student accounts and outstanding | GET C/pending | sp_fc_pending, student_fees | PASS | Browser balance 89900, fixture GET 400. |
| 3 | Record payment | POST C/payments | sp_fc_payment_create_validated, fee_payments | PASS | Live row 4. Fixture 201 then history, foreign fee and precision rejected. |
| 4 | Payment history and receipts | GET C/history, C/receipts/{id}, C/payments/{id}/receipt | sp_fc_history, sp_fc_receipt_get_validated, fee_receipts | PASS | Live receipt 4, fixture both lookups 100. |
| 5 | Student ledger balances | GET fee-students/{id}/ledger + C/pending, C/history | fee_assignments, student_fees, fee_payments | PASS | Live 100 paid, fixture balance 400 and college 119 denied. |
| 6 | Directory selector | GET students?collegeId={collegeId} | students | PASS | Browser selector 101, GET 100 + 1, SQL 101, restricted 403. |
| 7 | Fine assessment and waiver | GET/POST C/fines, POST C/fines/{id}/waive | sp_fc_fines, sp_fc_fine_create_validated, sp_fc_fine_waive_validated, fee_fines | PASS | Fine 1 assessed 300, waived 100, net 200. Browser, SQL and GET verified. |
| 8 | Collect a fine with tuition | POST C/payments with fineId, fineAmount | fee_fines, fee_payments | PASS | Synthetic payment 1 and receipt 1 total 1200. Ledger 4000, fine pending 0. |
| 9 | Fee plans and instalments | GET academic-fee-plans, POST academic-fee-plans/{id}/approve | fee_structures, plan schedule, academic_fee_plan_audit | PASS | Plan 90012 approved revision 3, two instalments. Audit and GET matched, stale 409. |
| 10 | Scholarships and concessions | GET fee-assignments/concessions | fee_assignments | PASS | Assignment 1002 concession 500, net 4500. Browser, SQL and GET matched. |
| 11 | Refund request | GET fee-refunds/payments/{id}/request-limit, POST/GET fee-refunds, GET fee-refunds/{id} | sp_fee_refund_request_limit, fee_refund_requests and history | PASS | Fixture 201 for 30, detail REQUESTED with history. Ledger 400 unchanged. No payout. |
| 12 | Vendors | GET/POST F/vendors, GET/PUT F/vendors/{id} | finance_vendors | PASS | Chrome POST 201 vendor 1 P2-001, PUT 200. SQL and GET Synthetic Campus Paper Ltd ACTIVE updated by 90. D edit 403. |
| 13 | Payables request | POST F/expense-requests, GET F/expense-requests/{id} | expense_requests, history, document metadata | PASS | Fixture 201 then detail with matching code, one document and history event. Foreign college 403. |
| 14 | Expense list and history | GET F/expense-requests and /{id}/history | expense_request_history, expense_requests | PASS | Vendor 1 expense 1 Office 1000 REQUESTED. SQL, list, detail and history GET matched invoice P2-INV-001 and CREATED. |
| 15 | Staff claims and advances | POST/GET F/staff-requests, GET F/staff-requests/{id} and /{id}/history | staff_finance_requests, history and metadata | PASS | Travel claim 1 for 450 and advance 2 for 800. Both REQUESTED for employee profile 90. SQL, list, details and CREATED history matched. |
| 16 | Expense and claim settlement | W Expense, Claim, Payment | acct_workflows, acct_records, acct_lines | PASS | Expense 14 and claim 15 link respective request 1. Payments 17 and 16 posted journals 15 for 1000 and 14 for 450. Duplicate 409. Source rows remain REQUESTED. |
| 17 | My staff account | GET P/salary-records?month={yyyy-MM} | sp_payroll_read, faculty.user_id | PASS | December GET and Chrome A only 48500. B GET only 40000. Management both. SQL F90 and F92 distinct. |
| 18 | Payroll register and draft editing | GET faculty-payroll, P/employees, P/{id}, POST P/salary-records, PUT P/{id}/salary | faculty_payroll, sp_payroll_read/save | PASS | Roster GET four. Chrome draft 1 gross 50000 to 51000 less 2500. GET and SQL Draft v2 net 48500. Stale PUT 409. |
| 19 | Payroll lifecycle | POST P/salary-records, P/{id}/process and /confirm-payment, PUT P/{id}/hold and /release-hold | sp_payroll_save/transition, faculty_payroll and audit | PASS | Fixture Draft 1, Processed 2, Hold 3, Processed 4, Paid 5. GET one management slip, five audit rows, repeated reference idempotent, changed reference 409. |
| 20 | Payslip release and My Payroll | GET P/payslips?management=true, P/my-summary, P/my-payslips/{id} | sp_payroll_read, faculty, colleges.timezone | PASS | Named zone restored. Owner and management procedure calls succeeded empty. Read-only release query selected only due fixture 901. Prior isolated owner summary/detail returned Paid revision 5. Synthetic positive HTTP and Chrome retest passed in P3. |
| 21 | Payroll downloads | GET P/export, personal PDF from P/my-payslips/{id} | sp_payroll_read | PASS | Chrome export 200. XLSX ZIP integrity and XML F92 42000/2000/40000 and F90 51000/2500/48500. PDF F90 net 48500 P3-A-DEC. B, D and wrong college export 403. |
| 22 | Periods and review | R periods, D | acct_periods, acct_records, acct_events | PASS | Fixture register count 1, self-review denied, request close then close, late journal 409. |
| 23 | Chart of accounts and funds | R accounts, funds, D | acct_accounts, acct_records | PASS | SQL and register GET approved IDs 2-6 CASH, BANK, OFFICE, ACCDEP, REVENUE and SCIENCE fund 7. |
| 24 | Budget utilization | R budgets, D | acct_budgets, acct_lines | PASS | Fixture approved allocation 100, GET utilized 20.25 after posting. |
| 25 | Journals and general ledger | R journals, D, GET A/journals/{id}/lines, S general-ledger | sp_acct_check_journal, acct_journals, acct_lines | PASS | Fixture rejected and approved entries, two lines, ledger count 0 then 4. Foreign account 404. |
| 26 | Trial balance | S trial-balance | sp_acct_balances | PASS | Fixture debit and credit each 145.50. Missing period 404. |
| 27 | Fixed assets | W Asset, Depreciation, Disposal | acct_workflows, acct_records | PASS | Asset 1 cost 600, life 2, residual 0. Depreciation 2 posted 300 journal 10. Derived carrying value 300 before approved disposal 3. Disposal has no journal. |
| 28 | Cash book receipts | GET C/history | fee_payments, fee_receipts | PASS | Live payment visible. Internal fee source. |
| 29 | Cash account book | S general-ledger with accountId | acct_accounts, acct_lines | PASS | Period 1 cash 2 opened 0. SQL and filtered GET debit 5100 credit 1650 closing 3450. Bank 100. Cash flow 3550. |
| 30 | Banks and deposits | W Bank, Deposit, Reverse | acct_workflows, acct_journals | PASS | Bank 7 links account 3. Deposit 8 journal 11 moved 100, reverse 9 journal 12 cancelled it, deposit 10 journal 13 restored 100. |
| 31 | Fixed deposits | R investments, D | acct_investments | PASS | Fixture approved FD, GET one investment. |
| 32 | Bank reconciliation | GET C/history?paymentMode={mode}, W Statement, Match, Unmatch | fee_payments, acct_workflows | PASS | IN statement 11 for 100 matched journal 13 via 12. Duplicate 409. Approved unmatch 13 points to 12. GET and SQL agree. |
| 33 | Tax and compliance | W Tax, Deadline, Transaction | acct_workflows | PASS | Tax 4 linked to deadline 5 and transaction 6. Approved register GET and SQL matched. No filing. |
| 34 | Grants and utilization certificates | R funds, W Grant, Release, Utilization | acct_records, acct_workflows | PASS | Grant 18 fund 7 allocation 2000. Release 19 for 1500. Utilization 20 for 1000 linked to payment 17. Chrome Grant.json related IDs 20 and 19, allocation remaining 1000. |
| 35 | Income and expenditure | S income-expenditure | sp_acct_balances | PASS | Fixture surplus 105. |
| 36 | Balance sheet | S balance-sheet | sp_acct_balances | PASS | Fixture assets and accumulated result 105, college 119 denied. |
| 37 | Cash flow | S cash-flow | acct_lines, acct_accounts | PASS | Fixture net change 105, next period closing 105 and change 0. |
| 38 | Fee MIS and audits | GET C/dashboard, C/pending, C/history, F/request-audit, P/audit | fee_payments, request histories, faculty_payroll_audit | PASS | Browser transaction visible. Fixture paged audit, cross-tenant 403, oversize 400, payroll view denied. |
| 39 | Audit observations | R observations, D | acct_observations, acct_events | PASS | Observation 8 INV-CHECK submitted v15, approved v16, resolved v17, closed v18. Four GET events. SQL and register CLOSED. |
| 40 | Finance documents | GET F/document-references, POST A/files, GET A/files/{id} | request document metadata, acct_workflow_files | PASS | Fixture expense and claim metadata matched, PDF bytes round-tripped, foreign 403. |
| 41 | Attendance | GET T/self, POST T/self/check-in, PUT T/self/check-out | faculty_attendance | PASS | Fixture month history after punches, premature checkout 409 and foreign 403. |
| 42 | Leave | GET L/types, L/balances, GET/POST L/requests, PUT L/self/cancel | faculty_leave_requests, policies, entitlements | PASS | Fixture entitlement 10, pending 1 then 0, invalid dates 400, repeat cancel 409. |

### Earlier focused verification

- Backend existing .NET test executables passed 51 FinanceOperations, 80 FeeRefundManagement and 15 FeeConcessions checks. Node passed 26 permission and plan checks. These did not exercise a live tenant.
- Vitest passed 68 of 69 in the grouped run. The personal payslip button lookup timed out and passed alone. No reproducible application error established. staffPortalConfig is outside the configured Vitest include patterns and is excluded from these counts.
- Temporary offline replay through real adapters passed 35/35 with archived successful fixture GET bodies and mocked fetch. Checked college header and absence of campus header. First replay incorrectly matched a different cash-flow period and supplied pageSize 20 responses to helpers requesting 100. Corrected the harness to match period 2 and use single-page fee/refund adapters for those snapshots. No payload edits. This checks parsing, not a live HTTP request, 100-row pagination or business totals. Temporary harness removed.
- No new application change. Previous isolated 379 checks were reused. Do not run run.py under the current restrictions because it initializes a private database and replays migrations.

~~~powershell
node --test Backend/Tests/FeePaymentPermission/grant.test.mjs Frontend/src/pages/staff-portal/accountantPermissions.test.js Frontend/src/services/academicFeePlanApproval.test.js
foreach ($n in 'FinanceOperations','FeeRefundManagement','FeeConcessions') {
  Push-Location "Backend/Tests/$n"
  try {
    dotnet build -p:UseAppHost=false -o bin/ac-check
    if ($LASTEXITCODE) { throw "Build failed for $n" }
    dotnet "bin/ac-check/$n.Tests.dll"
    if ($LASTEXITCODE) { throw "Checks failed for $n" }
  } finally { Pop-Location }
}
Push-Location Frontend
./node_modules/.bin/vitest.cmd run accountant VerifiedFeeCollection --maxWorkers=1 --testTimeout=30000
./node_modules/.bin/vitest.cmd run accountantAccess -t "personal payslips use"
Pop-Location
~~~

### Payroll timezone retest | 19 December 2026

**Resolved. No further timezone import or restart needed.** Read-only check on ACTIVE cms_btech_college_118. Asia/Kolkata local time returned 2026-12-19 21:36:32. UTC 18:29:59 and 18:30:00 on January 1 converted to 23:59:59 January 1 and 00:00:00 January 2. The release predicate accepted a due paid slip and rejected future, missing payday, non-Paid and missing payment timestamp cases.

~~~sql
USE cms_btech_college_118;
START TRANSACTION READ ONLY;
SELECT timezone, CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',timezone) AS local_now,
       CONVERT_TZ('2026-01-01 18:30:00','+00:00',timezone) AS midnight_ist
FROM colleges WHERE college_id=118;
SELECT COUNT(*) FROM faculty_payroll;
CALL sp_payroll_read(118,90,NULL,NULL,'PAYSLIPS');
CALL sp_payroll_read(118,NULL,'2026-12-01',NULL,'PAYSLIPS');
ROLLBACK;
~~~

- One active faculty link for actor 90 and zero payroll rows. Both real calls returned no rows. Separately executed the installed procedure's SELECT with owner 90 and a statement-local CTE standing in for faculty_payroll, keeping actual college, faculty and department joins. One of three synthetic rows qualified (901, Paid, eligible 1, net 4900). Future 902 and Draft 903 were excluded. Wrong owner returned zero. No inserted rows or routine changes. This tests query logic, not new persistence.
- Focused Vitest 10 passed, 45 excluded by filter. Temporary offline frontend test replayed archived isolated GET summary and owner detail through StaffPayroll and checked the generated PDF header, employee F5, reference TEST-01, net 4900, cross-reference offset and EOF. The initial harness compared the entire URL instead of its path. Corrected the assertion and removed the temporary harness. No new live JWT or authorized disposable tenant was supplied. No new browser-to-HTTP write or retrieval chain was executed.
- Existing local data cannot complete a new write verification. Zero vendors, expense requests, staff requests, concessions, accounting records, accounting workflows and reviewers. Five nondeleted students do not demonstrate directory pagination. Payment 3 links to student fee 4 whose fee_assignment_id 4 has no matching row. The validated receipt procedure correctly excluded it for college 118. Data owner should investigate provenance without relinking by assumption. This is separate from verified payment 4.

**Historical P1 owners (15 gaps subsequently closed)**

- Test administrator and QA need scoped fixtures for 12, 14, 15, 17, 18 and 21. Read-only checks can use authorized existing records. For writes use a designated disposable tenant only. Include vendor, expense, claim, advance, payroll draft, released slips and both allowed and denied export accounts.
- Accounting administrator and QA need independent review or preapproved fixtures for 16, 23, 27, 29, 30, 32, 33, 34 and 39. Read-only register checks do not require reviewer rights. Payment review requires a separately eligible actor. Do not grant access to shared college 118 for testing.
- Frontend owner should confirm route discovery for 32 and 34, validate the utilization JSON and check browser downloads for 21 (subsequently verified). No new UI defect was established.

### Historical acceptance criteria

Obtain an explicitly named disposable tenant, authorized record IDs, submitter and independent reviewer logins, a denied user and another authorized test college for isolation. Confirm the catalog target and grants first. For each blocked write, capture the current revision, validate the returned ID, inspect the scoped row through a separate read-only SQL connection and GET the same ID or filtered page. Compare amounts, actor, status, revision and history. Verify invalid input 400, forbidden scope 403 or hidden ID 404, and stale state 409 where applicable, with unchanged row counts. Use unique synthetic references. Stop before irreversible actions. Use pre-existing authorized fixtures for posted, refunded and paid states.

Additional body examples for disposable fixtures only. Replace every ID and version with current test values. Never replay college 118 samples against the local tenant.

~~~text
POST C/payments {"studentFeeId":1,"feeAmount":100,"fineId":1,"fineAmount":5,"paymentMode":"CASH"} -> 201 totalAmount 105, verify receipt split
POST F/staff-requests {"requestType":"ADVANCE","category":"Travel","description":"Site visit","amount":50,"supportingDocuments":[]} -> 201 REQUESTED
PUT A/workflows {"id":1,"revision":2,"action":"SUBMIT"} -> 200 revision 3
PUT A/workflows {"id":1,"revision":3,"action":"REVIEW"} -> 200 revision 4 with eligible reviewer
~~~

## Historical college 118 follow-up | 19 December 2026

Browser results are user supplied. Local SQL used START TRANSACTION READ ONLY and ROLLBACK. The ACTIVE master catalog row resolves to localhost:3306/cms_btech_college_118. No second payment, DDL, grants or other live writes. No live HTTP trace was supplied or captured.

| Check | Result | Evidence and dependency |
|---|---|---|
| Login, dashboard, cash book, reports | PASS | Browser showed login, dashboard and transaction. |
| Payment, receipt, ledger, outstanding | PASS | SQL joined receipt 4 REC-20261219-00000004 to payment 4, student fee 6, assignment and Poorna Sai (25, college 118). User 90 issued and collected INR 100 UPI, fine 0. Fee 90000 less SUM(fee_amount) 100 = 89900, matching browser. |
| Migrations and procedures | PASS | Master tenant_schema_history has APPLIED with matching full checksums for all four 20261218 scripts. Local hashes independently normalized per DeployAccountant.ps1 because script execution policy blocked VerifyOnly. Expense foundation, staff finance and refund requests also APPLIED. Required sp_fc_* reads and validated writes, sp_acct_check_journal, sp_acct_balances, sp_fee_refund_request_limit and sp_payroll_read/save/transition exist. Presence alone does not verify execution. |
| Workspace permissions | PASS | StaffWorkspace designation and grant queries for actor 90 return Accountant, NON_TEACHING membership and view/create/edit/export flags for fees, faculty_payroll and faculty_attendance. Payment allowed. Active faculty link 52. |
| Expenses and payables | PASS | Browser loads. Zero finance_vendors, expense_requests and staff_finance_requests. Empty lists expected. Vendor optional for expense. |
| Accounting and statements | BLOCKED | Zero acct_records, periods, accounts, journals and workflows. User 90 has submit only. College has zero reviewers. An independent eligible reviewer must approve a fiscal period and accounts before journal posting. Statements require an eligible period and posted entries. Fee payments do not populate journals automatically. |
| Payroll register | PASS | Browser empty as expected. Zero faculty_payroll rows across all months, despite 14 active faculty. No evidence of a view denial. |
| Payslip release prerequisite | PASS | Named-zone conversion and release filtering now pass. The register remains empty because there are no payroll rows. |
| Payroll error handling | PASS | New mocked test failed before fix. Accountant register and management payslips now reject null data instead of displaying zero rows. Two new tests passed including valid empty results, college, management and month. Six existing tests skipped by filter. |
| Live API write and read-back | BLOCKED | No explicitly authorized disposable tenant or test records for vendor, expense, journal or payroll. Earlier isolated evidence below is separate. No current live endpoint failure confirmed. |

### Team setup and remaining actions

From repo root in PowerShell with .NET 8, installed frontend dependencies and an approved script execution environment. Use an authorized local MySQL account and enter password at prompt. These commands do not deploy migrations.

~~~powershell
mysql.exe -h localhost -P 3306 -u (Read-Host 'MySQL user') -p -D cms_btech_college_118 -e "SELECT timezone, CONVERT_TZ(UTC_TIMESTAMP(),'+00:00',timezone) AS local_now FROM colleges WHERE college_id=118"
./Backend/Database/DeployAccountant.ps1 -VerifyOnly
Push-Location Frontend
./node_modules/.bin/vitest.cmd run accountantPayroll -t "empty management|malformed payroll"
Pop-Location
~~~

1. Named timezone support is verified. Retain the read-only check above for future deployments.
2. For a separately approved disposable college, confirm base employee, fee and payroll schema/procedures and the three 20261216 migrations above. Build with the local backend stopped, then preview only. Do not reapply to 118.

~~~powershell
dotnet build Backend/BTech.csproj
$testCollege = [long](Read-Host 'Approved disposable college ID')
if ($testCollege -le 0 -or $testCollege -eq 118) { throw 'Select the approved disposable tenant' }
./Backend/Database/DeployAccountant.ps1 -CollegeId $testCollege
~~~

The default is dry run. Ledger order is 01 AccountingTables, 02 AccountingProcedures, 03 FinanceWorkflows, 04 RefundRequestLimit under Backend/Database/Migrations/AccountantLedger. Deployment and grants require separate approval. Configure distinct submitter and reviewer through authorized administration.
3. With test authorization, substitute disposable IDs, dates and unique codes in samples below. POST vendor then GET by ID and compare finance_vendors. POST expense with that vendorId then GET detail and compare expense_requests. POST balanced journal against approved period/accounts then GET lines and compare acct_records/lines in SUBMITTED state. POST draft salary then GET detail and compare faculty_payroll in Draft. Use an already released authorized fixture to test personal and management payslips and export. Capture HTTP status, scoped IDs and DB results. Do not transition real records.

## Prior isolated scope and evidence

The requested screens already have live adapters. The initial pass changed only accountantApi.js and its access test to reject combined fee + fine above DECIMAL(12,2) before POST, adding in integer cents. No backend, schema or configuration change required for this fix.

| Screen and action | /api/v1 resource | Database |
|---|---|---|
| Dashboard, fee MIS, outstanding, student accounts | fee-collection/dashboard, pending | sp_fc_dashboard, sp_fc_pending over student_fees, fee_assignments, payments and fines |
| Collect, history, cash book, print receipt | fee-collection/payments, history, receipts/{id} | sp_fc_payment_create_validated, sp_fc_history, sp_fc_receipt_get_validated, fee_payments and fee_receipts |
| Student ledger | fee-students/{id}/ledger plus pending and history | fee_assignments, student_fees, payments and fines |
| Assess, collect with fee, waive | fee-collection/fines, payments, fines/{id}/waive | sp_fc_fines, sp_fc_fine_create_validated, sp_fc_fine_waive_validated, fee_fines |
| Plans, instalments, concessions, refunds | academic-fee-plans, fee-assignments/concessions, fee-refunds | fee_structures, fee_assignments, fee_refund_requests and history |
| Vendors, expenses, claims, audit | fee-finance/* | finance_vendors, expense_requests, staff_finance_requests, history and document metadata |
| Register, review, ledger, statements, files | fee-accounting/* | acct_access, acct_records, acct_events, acct_lines, acct_workflows and related tables, sp_acct_check_journal and sp_acct_balances |
| Staff payroll, draft through payment, payslips and audit | faculty-payroll/* | sp_payroll_read/save/transition, faculty_payroll and faculty_payroll_audit |
| Self attendance and leave | faculty-attendance/self, faculty-leave/* | faculty_attendance, faculty_leave_requests and policy tables |

Request submission alone does not settle a payable or reverse a payment. Separate accounting workflows record settlements and bank movements. Cash book includes fee transactions and a filtered ledger. No external bank transfer or bank feed verified. Payroll management and personal payslips have distinct scopes.

## Tests

- .NET 8 target built with dotnet build Backend/BTech.csproj --no-restore -o Backend/bin/accountant-check (running BTech.exe locked default output). Vite production build passed with size warning.
- python Backend/Tests/AccountantApi/run.py passed 379 HTTP pipeline checks on MySQL 8.0.46. Repeated with temporary sample capture, then restored runner. Private named pipe, random temporary data directory, api_fixture only. Selected template DDL, Fixture.sql and all four AccountantLedger scripts twice per run. Instance shut down and temporary directory removed. No tenant deployment.
- Signed test JWTs, fixture tenant catalog and DB factory. Negative cases include missing authentication, wrong designation, college 119 vs 118, foreign IDs, invalid money, duplicate drafts and stale revisions. This tests authorization inside the app, not production routing or login.
- Persistence evidence from Cases.cs: POST 100 UPI, receipt and dashboard 100, ledger and pending 400. Refund request left collection unchanged. Fine 10 read back then waived. SQL counts one payment, receipt, fine and payroll row each, five payroll audit rows. Expense detail/history and document GETs after submission. AccountingCases.cs and WorkflowCases.cs exercise review, posting, balances and files. Evidence applies only to disposable data.
- Frontend Vitest accountant + VerifiedFeeCollection 67/67, Node accountantPermissions 3/3. Mocked UI covers permission gates, payment/receipt mismatch, pending reload and payroll. Reviewed loading, stale responses and error paths. The initial pass used mocked browser responses.

- Additional passes: FeePaymentPermission 18, AcademicFeePlans 60 rules, FeeConcessions 15, FeeRefundManagement 80, FinanceOperations 51. AcademicFeePlans skipped separate MySQL clone tests. These totals are distinct from the API fixture.
- Full npm test started before the edit. Vitest reported 848 passed and 34 failed across 15 failing files outside the Accountant suites, so the chained Node runner did not run. Selected rerun with 30s test timeout had 143 passes and 6 failures in scopedModules, SubjectScreens, assignments and CollegeManagement. Investigate these separately and rerun npm test before claiming repository-wide success.

## Captured samples

Prefix /api/v1. Send Authorization: Bearer <fixture JWT>, X-College-Id: 118 and Content-Type: application/json for bodies. Omit X-Campus-Id on fee calls. Require active NON_TEACHING Accountant, matching module/action rights and payment grant for collection. Accounting review needs separate authorized actor. Independent snapshots with fixture IDs, grants and revisions, not a replay script. Right side shows HTTP status and selected fields under success=true, data. Arrays show at most one item.

~~~text
GET /faculty-attendance/self -> 200 {"employee":{"facultyId":5,"employeeId":"F5","name":"Test","joiningDate":"2025-12-01T00:00:00"},"today":"2026-01-01T00:00:00","canPunchToday":true,"records":[]}
GET /faculty-leave/balances?self=true -> 200 []
GET /faculty-leave/requests?self=true -> 200 [{"id":1,"status":"Pending","requestId":"FL-2026-1219131925476","facultyId":5}]
GET /faculty-leave/types?status=Active -> 200 [{"id":"AL","status":"Active","collegeId":118,"name":"Annual"}]
GET /faculty-payroll/1 -> 200 {"id":1,"status":"Draft","revisionNo":1,"netSalary":4900.0}
GET /faculty-payroll/audit -> 200 {"items":[{"revisionNo":5,"source":"Payroll","eventId":5,"recordCode":1}],"totalCount":5}
GET /faculty-payroll/my-payslips/1 -> 200 {"id":1,"status":"Paid","revisionNo":5,"netSalary":4900.0}
GET /faculty-payroll/my-summary?year=2026 -> 200 {"paymentStatus":null,"currentMonthSalary":null,"lastPaidSalary":null,"nextExpectedSalaryDate":null}
GET /faculty-payroll/payslips?month=2026-01 -> 200 []
GET /fee-accounting/accounts -> 200 {"items":[],"totalCount":0}
GET /fee-accounting/budgets -> 200 {"items":[{"id":10,"state":"APPROVED","version":12,"periodId":2}],"totalCount":1}
GET /fee-accounting/files/1 -> 200 {"workflowId":1,"filename":"proof.pdf","content":"JVBERi0xLjQKJSVFT0Y="}
GET /fee-accounting/investments -> 200 {"items":[{"id":12,"state":"APPROVED","version":14,"code":"FD"}],"totalCount":1}
GET /fee-accounting/journals -> 200 {"items":[],"totalCount":0}
GET /fee-accounting/journals/21/lines -> 200 [{"lineNo":1,"accountId":5,"debit":125.25,"credit":0.0}]
GET /fee-accounting/periods -> 200 {"items":[],"totalCount":0}
GET /fee-accounting/records/13/history -> 200 [{"state":"SUBMITTED","version":15,"actorId":90,"action":"SUBMIT"}]
GET /fee-accounting/reports/balance-sheet?periodId=2 -> 200 {"periodId":2,"hasPostings":true,"currencyCode":"INR","periodState":"APPROVED"}
GET /fee-accounting/reports/cash-flow?periodId=2 -> 200 {"periodId":2,"hasPostings":true,"currencyCode":"INR","periodState":"APPROVED"}
GET /fee-accounting/reports/general-ledger?periodId=2 -> 200 {"items":[],"totalCount":0}
GET /fee-accounting/reports/income-expenditure?periodId=2 -> 200 {"periodId":2,"hasPostings":true,"currencyCode":"INR","periodState":"APPROVED"}
GET /fee-accounting/reports/trial-balance?periodId=2 -> 200 {"periodId":2,"hasPostings":true,"currencyCode":"INR","periodState":"APPROVED"}
GET /fee-accounting/workflows -> 200 {"items":[{"id":21,"state":"APPROVED","revision":5,"creator":90}]}
GET /fee-collection/dashboard -> 200 {"totalCollected":0.0,"totalPending":500.0,"totalAssigned":500.0,"totalConcession":0.0}
GET /fee-collection/fines?pendingOnly=true -> 200 {"items":[{"status":"ACTIVE","pendingAmount":10.0,"amount":10.0,"waivedAmount":0.0}],"totalCount":1}
GET /fee-collection/history?paymentMode=UPI -> 200 {"items":[{"paymentId":1,"receiptId":1,"totalAmount":100.0,"paymentCode":"PAY-20261219-ccc29e6cfbae11f19677842afdcab8d2"}],"totalCount":1}
GET /fee-collection/payments/1/receipt -> 200 {"paymentId":1,"receiptId":1,"totalAmount":100.0,"receiptNumber":"REC-20261219-00000001"}
GET /fee-collection/pending -> 200 {"items":[{"balanceAmount":400.0,"studentFeeId":1,"studentId":1,"studentCode":"S1"}],"totalCount":1}
GET /fee-collection/receipts/1 -> 200 {"paymentId":1,"receiptId":1,"totalAmount":100.0,"receiptNumber":"REC-20261219-00000001"}
GET /fee-finance/document-references?page=1&pageSize=25 -> 200 {"items":[],"totalCount":0}
GET /fee-finance/expense-requests/9 -> 200 {"status":"REQUESTED","amount":10.0,"expenseRequestId":9,"collegeId":118}
GET /fee-finance/request-audit -> 200 {"items":[{"source":"CLAIM","eventId":1,"recordCode":"SFR-4afeedc201bf440bad14dbcb75c407a8","recordedAt":"2026-12-19T18:49:23"}],"totalCount":4}
GET /fee-refunds?paymentId=1 -> 200 {"items":[{"status":"REQUESTED","paymentId":1,"refundRequestId":2,"refundRequestCode":"FRQ-cd2da9fcfbae11f19677842afdcab8d2"}],"totalCount":2}
GET /fee-refunds/2 -> 200 {"status":"REQUESTED","paymentId":1,"history":[{"refundRequestHistoryId":2,"fromStatus":null,"toStatus":"REQUESTED","action":"REQUEST_CREATED"}],"refundRequestId":2}
GET /fee-refunds/payments/1/request-limit -> 200 {"paymentId":1,"originalPaymentAmount":100.0,"openRequestedAmount":10.0,"remainingRequestAmount":90.0}
GET /fee-students/1/ledger -> 200 [{"amount":500.0,"balance":400.0,"studentFeeId":1,"feeAssignmentId":1}]
POST /faculty-attendance/self/check-in -> 200 null
POST /faculty-leave/requests?self=true {"facultyId":5,"policyId":"P1","leaveTypeId":"AL","fromDate":"2026-02-02","toDate":"2026-02-02","reason":"Personal"} -> 201 {"id":1,"requestId":"FL-2026-1219131925476"}
POST /faculty-payroll/1/confirm-payment {"revisionNo":4,"paymentReference":"TEST-01"} -> 200 {"id":1,"status":"Paid","revisionNo":5,"netSalary":4900.0}
POST /faculty-payroll/1/process {"revisionNo":1} -> 200 {"id":1,"status":"Processed","revisionNo":2,"netSalary":4900.0}
POST /faculty-payroll/salary-records {"collegeId":118,"facultyId":5,"payrollMonth":"2026-01","payDate":"2026-01-31","grossSalary":5000,"deductions":100} -> 201 {"id":1,"status":"Draft","revisionNo":1,"netSalary":4900.0}
POST /fee-accounting/accounts {"code":"BANK","description":"Bank","category":"ASSET","isCash":true} -> 201 {"id":5,"state":"SUBMITTED","version":3}
POST /fee-accounting/budgets {"code":"B1","description":"Allocation","periodId":2,"fundId":8,"accountId":7,"allocation":100} -> 201 {"id":10,"state":"SUBMITTED","version":11}
POST /fee-accounting/files {"workflowId":1,"filename":"proof.pdf","content":"JVBERi0xLjQKJSVFT0Y="} -> 200 {"id":1}
POST /fee-accounting/funds {"code":"OPS","description":"Operations"} -> 201 {"id":8,"state":"SUBMITTED","version":9}
POST /fee-accounting/investments {"code":"FD","description":"Certificate","institution":"Test","instrument":"FIXED_DEPOSIT","principal":100,"startsOn":"2026-01-02","maturesOn":"2027-01-02"} -> 201 {"id":12,"state":"SUBMITTED","version":13}
POST /fee-accounting/journals {"code":"REJECT","description":"Receipt","periodId":2,"entryDate":"2026-01-05","lines":[{"accountId":5,"debit":125.25,"flowClass":"OPERATING"},{"accountId":6,"credit":125.25}]} -> 201 {"id":20,"state":"SUBMITTED","version":19}
POST /fee-accounting/observations {"code":"A1","description":"Review","ownerId":90,"dueOn":"2026-01-30","evidenceRef":"DOC"} -> 201 {"id":13,"state":"SUBMITTED","version":15}
POST /fee-accounting/periods {"code":"P1","description":"First","startsOn":"2026-01-01","endsOn":"2026-01-31"} -> 201 {"id":2,"state":"SUBMITTED","version":1}
POST /fee-accounting/workflows {"entry":{"kind":"Asset","code":"W1","description":"test","date":"2026-02-15","end":"2026-03-31","period":24,"debit":7,"credit":5,"amount":10,"parent":0,"link":0,"life":2,"rate":5,"reference":"STRAIGHT_LINE","category":"OPERATING"}} -> 200 {"id":1,"state":"DRAFT","revision":1,"journal":null}
POST /fee-collection/fines {"studentFeeId":1,"amount":10,"reason":"Late fee"} -> 201 {"status":"ACTIVE","pendingAmount":10.0,"amount":10.0,"waivedAmount":0.0}
POST /fee-collection/fines/1/waive {"waivedAmount":10,"reason":"Review"} -> 200 {"status":"ACTIVE","pendingAmount":0.0,"amount":10.0,"waivedAmount":10.0}
POST /fee-collection/payments {"studentFeeId":1,"feeAmount":100,"paymentMode":"UPI","transactionReference":"API-001"} -> 201 {"paymentId":1,"receiptId":1,"totalAmount":100.0,"paymentCode":"PAY-20261219-ccc29e6cfbae11f19677842afdcab8d2"}
POST /fee-finance/expense-requests {"category":"Office","description":"Supplies","amount":10,"supportingDocuments":[{"label":"Invoice","documentType":"Bill","referenceCode":"INV-1"}]} -> 201 {"status":"REQUESTED","amount":10.0,"expenseRequestId":9,"collegeId":118}
POST /fee-finance/staff-requests {"requestType":"CLAIM","category":"Travel","description":"Travel","amount":10,"supportingDocuments":[{"label":"Ticket"}]} -> 201 {"status":"REQUESTED","amount":10.0,"requestId":9,"collegeId":118}
POST /fee-refunds {"paymentId":1,"requestedAmount":30,"reason":"Duplicate payment reported"} -> 201 {"status":"REQUESTED","paymentId":1,"refundRequestId":2,"refundRequestCode":"FRQ-cd2da9fcfbae11f19677842afdcab8d2"}
PUT /faculty-attendance/self/check-out -> 200 null
PUT /faculty-leave/self/cancel {"leaveRequestId":1} -> 200 null
PUT /faculty-payroll/1/hold {"revisionNo":2,"reason":"Review"} -> 200 {"id":1,"status":"Hold","revisionNo":3,"netSalary":4900.0}
PUT /faculty-payroll/1/release-hold {"revisionNo":3} -> 200 {"id":1,"status":"Processed","revisionNo":4,"netSalary":4900.0}
PUT /fee-accounting/records/2/decision {"action":"APPROVE","version":1,"note":"Reviewed evidence"} -> 200 {"id":2,"state":"APPROVED","version":2}
PUT /fee-accounting/workflows {"id":1,"revision":1,"action":"SAVE","entry":{"kind":"Asset","code":"W1","description":"test","date":"2026-02-15","end":"2026-03-31","period":24,"debit":7,"credit":5,"amount":10,"parent":0,"link":0,"life":2,"rate":5,"reference":"STRAIGHT_LINE","category":"OPERATING"}} -> 200 {"id":1,"state":"DRAFT","revision":2,"journal":null}
~~~

## Additional contract examples from the earlier checkpoint

Same prefix and headers. Expected fields abbreviated. GET pages include items and totalCount where paginated.

~~~text
GET /fee-accounting/funds?page=1&pageSize=25 OR /fee-accounting/observations?page=1&pageSize=25 -> 200 page of id,version,state
GET /students?collegeId=118&pageNumber=1&pageSize=100 -> 200 students with studentId (directory permission)
GET /academic-fee-plans?collegeId=118&page=1&pageSize=100 -> 200 plans with feeStructureId,status
POST /academic-fee-plans/7/approve?collegeId=118 {"expectedRevision":1} -> 200 approved plan
GET /fee-assignments/concessions?page=1&pageSize=25 -> 200 concession page
GET /fee-finance/vendors?status=ACTIVE -> 200 vendor page
GET /fee-finance/vendors/1 -> 200 vendorId,vendorName
POST /fee-finance/vendors {"vendorCode":"V01","vendorName":"Campus Paper","status":"ACTIVE"} -> 201 vendorId
PUT /fee-finance/vendors/1 {"vendorCode":"V01","vendorName":"Campus Paper Ltd","status":"ACTIVE"} -> 200 updated vendor
GET /fee-finance/expense-requests?page=1&pageSize=25 -> 200 expense page
GET /fee-finance/staff-requests?page=1&pageSize=25 -> 200 request page
GET /fee-finance/staff-requests/9 -> 200 requestId,status
GET /fee-finance/{expense-requests|staff-requests}/9/history -> 200 history array
GET /faculty-payroll?month=2026-01 -> 200 payroll register
GET /faculty-payroll/employees -> 200 employees with facultyId
GET /faculty-payroll/salary-records?month=2026-01 -> 200 salary rows
PUT /faculty-payroll/1/salary {"collegeId":118,"facultyId":5,"payrollMonth":"2026-01","payDate":"2026-01-31","grossSalary":5100,"deductions":100,"revisionNo":1} -> 200 Draft revisionNo 2
GET /faculty-payroll/payslips?month=2026-01&management=true -> 200 released rows with management permission
GET /faculty-payroll/export?month=2026-01 -> 200 XLSX
~~~
