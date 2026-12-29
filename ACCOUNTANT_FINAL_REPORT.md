# Accountant acceptance report

## 28 December delivery decision

**NOT READY.** Main is at 6936e923. The browser integration copy included c97ef927. The remote subsequently reached e7d4d978, twelve commits ahead of the checkout. A second isolated copy combines that revision with the Accountant work. The latest remote was not merged into this working tree. No commit or push. Do not publish the existing index on its own. It omits later fixes and all untracked source files. Preserve the named backup, both local settings and ignored evidence.

### Final remote comparison

On 28 December origin/main advanced to e7d4d978. The isolated three-way integration retained the HOD and elective middleware additions and the Accountant changes. Backend build succeeded with 29 warnings and no errors. The frontend production build passed. A new disposable MySQL run passed 757 requests across 87 operations. The focused frontend repeat had the same 102 passes and five failures, including all 65 Accountant and 14 Payroll cases passing. Do not add the two contract run counts together as unique coverage. Full browser, Admin and deployment evidence predates this final fetch. The two new commits did not modify the Accountant wrapper or four manifest files. The actual checkout remains on 6936e923.

### What was exercised

These are fresh results for the integration copy. The fixture used test users, a controlled clock, real controllers and disposable MySQL 8.0.46 databases. It is a test host with scoped dependencies. Production infrastructure, live money movement, external notifications and every possible configuration were outside this run.

| Demonstration | Result and evidence boundary |
|---|---|
| Authentication and dashboard | Browser staff login, profile, logout, repeat login and finance overview. The automated router assertion for Fee collection overview remains red on clean upstream and the candidate. |
| Student finance | Collected 125.50 UPI with ACCEPT-UPI-39802. Payment 4 and its receipt appeared in Admin. Assessed 20, waived 5, verified 15 net and requested a 25.50 refund. The request was REQUESTED. This example does not demonstrate disbursement. |
| Plans and concessions | Approved the prepared LAB-PLAN and viewed instalments. The approved plan was unpublished. A separate 35.25 concession was seeded after the first balance comparison. Verified filtering, refresh, login and Admin display. No scholarship award or concession creation is implied. |
| Vendors and staff | Created vendor, expense and staff requests. Initial expense 1845.50 and claim 375 were settled using authenticated API calls. UI submitted the advance request. Later UI approvals covered the 675.50 vendor payment, 120 reimbursement and grant utilization. The document-reference checks found INV-330 and REF-109. |
| Payroll and self service | UI created, edited, processed, held, released and confirmed salary 4. SQL revision 6 and Admin showed gross 48650, deductions 2200 and net 46450. XLSX integrity and net amount checked. Personal PDF header and end marker checked. Attendance check-in and checkout, leave application and cancellation ran through the browser. |
| Accounting | UI submitted period, account, journal, investments, budget and fund. Rejected a 125 versus 126 imbalance in the form. Balanced LAB-JOURNAL posted after review through the API. Budget 46 for 2300 appeared SUBMITTED and APPROVED in both UIs. The independent decision used the reviewer session. API steps covered return and close of P2 and SPRING-26, rejection of a fund and a deadline, resolution and closure of the audit observation. |
| Assets, tax, grants and banking | UI approved asset, depreciation, disposal, tax transaction, deadline, grant, release, bank, deposit and statement. The edited April deadline retained 2026-04-15 on reopening, after save, reload, new login and Admin review. First match, unmatch and reversal used API calls. |
| Reports and security | Compared 29 data payloads at initial read, refresh and repeat login, 23 Admin payloads and four reads of the separate tenant. Excluded role access metadata and newly generated download events from the comparison. Matched 44 workflow rows. No evidence of duplicate journal references or unbalanced journals in the checked data. Six foreign writes returned 403 and three foreign record reads returned 404. Further header and query overrides returned 403. |

In the supplemental run the preparer attached a payslip PDF to deadline 52. The original, returned download and stored blob had the same SHA-256 digest. Reopening and submitting the draft allowed independent approval. A second deadline was rejected. The browser approved a deposit of 85, imported the matching statement line by CSV, matched and unmatched it, then reversed deposit 54 in period 48 with journal 52. The initial reversal selector timed out. A fresh selection by verified database ID succeeded.

**Separate source and posting states.** The 675.50 expense and 120 staff claim remained REQUESTED in their source registers even after approved linked payments. The workflow service in Backend/Services/Fees/FinanceWorkflows.cs validates source links and tracks settlement separately. Both sessions agreed on the source status. Do not report these source rows as Paid. Confirm with the finance owner whether a separate paid indicator in the source register is required before introducing synchronization.

The first snapshot reconciled collected 225.50, pending 339.50, trial debit and credit 4180.50 each, income 125, expenditure 3845.50, net cash movement -2115.50, assets -3615.50 and closing cash -2010.50. These are fixture values for the tested filters. Negative balances are not a business sign-off. No complete field-by-field parity claim is made. The browser found 38 expected Accountant markers and ten Admin register markers. A text match alone does not prove the full row. The precise comparison and SQL logs are in ignored AccountantEvidence/delivery6936.

After the reversal, the separate April run matched 32 responses on refresh and repeat login, 26 Admin responses and eight general ledger lines against MySQL. Debit and credit were both 965.50. The April cash change was -795.50. The 85 deposit and reversal netted to zero. These comparisons exclude role access metadata and download events as above.

### Counting the evidence

The browser session logs contain 2,966 HTTP responses including retries, background traffic and direct requests. Of these, 2,554 were 2xx, 399 were 403, three were 404, nine were 502 and one was 503. The ten server or proxy errors were in the interrupted supplemental run. The logs include 62 successful login requests. Among 213 successful non-GET calls excluding login, 66 came from direct API steps in complete, decide and period. The other 147 were logged in UI-driven scripts. Counts include repeated actions across test environments. They are not counts of distinct persisted transactions. The CSV records HTTP observations for 80 of the 87 contract operations in browser sessions. Seven have direct contract evidence only. The 1,336 field and action entries are a reference, not 1,336 passed tests.

### Regression disposition

- The focused candidate run passed 102 of 107 Vitest cases, including 65 Accountant and 14 shared Payroll cases. The three additional Accountant Node checks passed. Shared Payroll was 13/14 before correction and 14/14 on clean 6936e923. The failed test was “payslip release requires Paid status”. The corrected fallback covers paid legacy data without date or release metadata. Explicit release denials and future dates remain guarded.
- The original 75 failures were recorded by file. Rerunning the 30 other failing suites gave 74 failures on clean 6936e923 and 76 on the working checkout. Two additional assignment tests failed in that run. A separate clean c97ef927 versus candidate comparison of assignments, routing, Staff Portal configuration and Placement produced 29 passes and the same six failures on each side. No new persistent failure was isolated in that comparison. The complete suite was not rerun on the integrated copy. Both latest Node runs had the same 32 failures, with 455 upstream and 458 candidate passes.
- Backend and frontend production builds succeeded. Of 17 other backend projects, eleven passed initially. AcademicFeePlans passed 107 checks on a second new catalog after applying 20261222_StudentCampusScope.sql. Its optional HTTP ledger tests did not run. This campus prerequisite is separate from the four Accountant migrations. Five backend failures reproduced on clean c97ef927. FeeRefundManagement uses an outdated reflection signature, FacultyAccountResolution fails the anonymous denial assertion, and AccountInvitationMySql, MarksRemoval and ResetPasswordRoute have obsolete constructor or dependency usage. Route these to their owners and investigate the anonymous denial before release. A failed assertion does not establish unauthorized access.
- The financial contract runner passed 757 expected responses across 87 documented operations including 355 authentication or permission denials. This covers the contracted endpoints in this suite. It does not establish complete UI coverage. Earlier missing payroll advance schema and response contract drift were addressed without relaxing the contract checks. Browser logs also contain forbidden background requests such as campus status and logos. Review their grants and calling conditions. Do not grant additional access just to clear the logs.
- The first test server reached its fixed lifetime during supplemental checks. Treat failed requests around shutdown separately. The follow-up environment restored only a private snapshot from this run. No existing college database was used. Earlier browser attempts with stale logout labels or blocked navigation are retained for diagnosis. Successful retries used the current Sign out control and reopened Finance documents.

### Release conditions still open

The original acceptance standard requires every applicable field, operation and mapping. The evidence establishes the transactions listed above and does not cover every combination of buttons, filters, rejected inputs, print dialogs, financial roles or Admin fields. Resolve or formally assess the outstanding regressions, verify remaining controls and integrate the latest remote changes in a reviewed checkout before publication. Use [the migration runbook](ACCOUNTANT_MIGRATION_COMMANDS.md) after publication.

## Historical report from 26 December, superseded for release decisions


26 December 2026 | main at d9a102d4 | **READY FOR REVIEW WITH DOCUMENTED BUSINESS LIMITATIONS**

## Decision

The supported Accountant workflows passed the targeted acceptance checks against disposable MySQL 8.0.46. No discrepancy requiring an Accountant service, permission or UI change was found. The only implementation change during this follow-up removed the second declaration of organizations.deleted_at from the master bootstrap SQL. There is no live catalog upgrade for that fix.

[Migration commands, execution order and checks](ACCOUNTANT_MIGRATION_HANDOVER.md) are for provisioned CMS tenants. Keep the local settings and evidence exclusions below. No branch changes, staging, commits, pushes, resets or stashes were performed.

## Verification record

| Status | Check | Result |
|---|---|---|
| PASS | Backend | The running local API locked the standard executable. A separate copy built from the working sources with 0 errors and 30 warnings. The normal in-place attempt failed on that lock. |
| PASS | Frontend | Production build completed with a bundle size warning. No frontend changes in this follow-up. |
| PASS | Fixture and API contract | Preparing the disposable prerequisite records through the existing harness also ran its 757 checks across 87 operations. Counts include intentional denials. No second standalone contract run. |
| PASS | Master and physical tenant migrations | The original clean initializer failed on duplicate deleted_at. Corrected SQL initialized a fresh catalog twice. Two distinct tenant databases passed preview, apply, repeat and postflight. See the handover for exact results. |
| PASS | Chrome round trip | 29 authenticated GET responses at each of three checkpoints, before refresh, after reload and after explicit sign-out and new login. All 87 returned HTTP 200 and matched on business data. |
| PASS | Admin | 23 same-college GET responses matched Accountant data. Four reads by the other college returned its own data. Both users saw the same budget move from SUBMITTED to APPROVED. |
| PASS | Isolation | 28 cross-college read attempts and 6 cross-college POST probes returned 403. Three direct lookups of the other college's expense ID returned 404. |
| PASS | Prior focused UI regression | 87/87 Vitest and 3/3 Node permission checks in the preceding run. NOT RUN again because no JS or React code changed. |
| PRE-EXISTING FAILURE | Prior wider regression | 105/108 Vitest and 9/14 Node. Baseline also failed on the Lab Incharge my-payroll expectation, two payroll expectations concerning the Faculty Directory heading and three-tab navigation, and five screen permission cases covering employee workspace, assigned roles, empty policies, combined access and personal attendance. Unrelated code was left intact. |
| NOT RUN | Outside acceptance scope | Full repository regression, actual college credentials, external filing or bank integrations, production DB service-account grant verification and exhaustive pixel comparison. |

## Test conditions and evidence

Chrome used Playwright with the Vite proxy and a loopback test host built from the repository test harness. The host used actual login, JWT authorization, tenant resolution, tenant catalog service, master and tenant connection factories, application controllers and stored procedures. Test-only configuration set an attendance clock and isolated credentials. The browser driver restricted requests to loopback. It supplied no fabricated success responses.

The existing API harness first created the fixture on a private MySQL process with networking disabled. A disposable master mapped 118 and 119 to separate cms_btech_college_118 and cms_btech_college_119 databases. Both started with the same prerequisite fixture, including foreign rows for filtering checks. New financial writes occurred through the application in 118. College 119 retained its original expense and had no 118 browser payment, new expense, journals or workflows visible. Physical separation was checked alongside college filters. The MySQL test process shut down normally.

**Browser coverage.** The operator scripts used visible forms for collection, fines, waivers, refund, plan approval, vendor and expense entry, claims, advances, payroll, self service, accounting submissions and selected workflow approvals. Financial register steps including remaining ledger entries, approvals, reversals, settlement and close decisions also used the application's accountingApi from authenticated Chrome pages. This covers the real browser client and server. It does not establish a separate mouse-driven replay of every button. The final read checks used authenticated browser fetches in each session. Comparison excluded per-user access flags and new DOWNLOAD-3 audit events generated by reading the PDF. The resulting register data and other events matched.

The screen audit found 37 expected markers. A receipt search initially targeted the transaction reference, which the Accountant list does not display. A follow-up found the actual receipt number on that screen and opened its detail in Admin using the payment reference. The mobile drawer and navigation evidence from the preceding run remains applicable. Admin matched all ten additional screen checks for fines, refunds, claims, budget, asset, grant, deposit, bank, tax and audit.

### Financial write evidence

IDs below belong only to the disposable run. All amounts are INR. The references correspond to rows, linked GET responses and browser checks. Receipt and reference numbers are omitted from this handover.

| Workflow | Persistence and retrieval evidence |
|---|---|
| Student collection and ledger | Payment 4 returned 201 for 125.50 by UPI. Receipt 2 linked once to payment 4. Student fee 1 showed 225.50 received, 274.50 fee balance and 15.00 fine balance. |
| Fine and waiver | Fine 2 assessed at 20.00, waived 5.00 and stored net 15.00. The outstanding screen showed the reason. |
| Refund | Request 3 for 25.50 against payment 4 persisted as REQUESTED. No payout or reduction to the ledger. |
| Academic plan | Seeded a submitted plan using the fixture's academic scope. E90 approved plan 3 created by E92. Revision 3 was APPROVED after reload and login. Publication is separate. Existing scholarship, concession and instalment views retain their read scope. |
| Vendors and expenses | Vendor 2 created and contact updated. Expense 5 requested 1845.50. Expense workflow 37 approved and payment 39 posted as journal 44. The original request remains REQUESTED while the separate settlement shows the payment. |
| Claims and advances | Claim 4 for 375.00 and advance 5 for 850.00 persisted. Workflow 38 approved the claim. A separate authorizer E93 approved reimbursement 41, journal 45. E93 already had reviewer rights in the fixture. No extra permission grant was added. |
| Payroll | Salary 4 created, edited, processed, held, released and paid at revision 6. Gross 48650.00 less 2200.00 gave 46450.00. Personal payslip returned the same record. Verified the downloaded workbook structure and PDF signature. |
| Attendance and leave | Faculty 5 punched in and out on 5 February 2026. The fixed clock recorded both at 10:30. Leave request 2 was submitted and cancelled. Duration under a moving clock was not tested. |
| Period, account and journal | Period 38 and income account 39 approved. Journal 40 posted equal debit and credit of 125.00. Out-of-order closing returned 409. Periods 24 then 38 passed request, return, re-request and close. Both showed CLOSED after refresh and repeated login. |
| Budgets, funds and investment | Budget 34, investment 35 and fund 37 approved. Budget 46 for 2300.00 appeared in both screens before and after the independent approval. Fund 47 was rejected. |
| Assets | Workflow 23 approved the asset. Depreciation 29 posted 1600.00 to journal 41. Disposal 30 approved. |
| Banking | Bank 26, deposit 27 and statement 28 approved. Match 34, unmatch 35 and reversal 36 persisted. Journals 42 and 43 reversed the 80.00 transfer. |
| Tax and compliance | Tax 31, deadline 32 and transaction 33 approved. Supporting deadline 42 edited and approved. Deadline 43 rejected. Approved tax JSON exported successfully. |
| Grants and utilization | Grant 24 for 6200.00, release 25 for 3800.00 and utilization 40 linked to payment 39. Browser downloaded the non-statutory certificate draft JSON. |
| Observations and files | Observation 36 progressed through resolve, return, resolve and close. PDF 3 attached to workflow 42. Retrieved bytes matched the uploaded PDF and MySQL SHA-256. |
| Statements and reports | Compare the period totals below. Earlier tests also covered duplicate references, partial posting prevention, invalid inputs, validation, receipt retrieval and export access. |

## Admin reconciliation and isolation

The same-college reads at /fees/registers used the existing fee and accounting records. The comparison checked all 43 workflow IDs, codes, states, revisions and journal links, plus register IDs and states, receipt associations, payment amounts and expense and staff request amounts. Only the fixture's separate payroll permission allowed Admin payroll reads. No Admin copy or synchronization job was introduced.

| Measure | SQL and API result |
|---|---:|
| 2 payments with 2 receipts | 225.50 collected |
| Open instalments plus fines less payments | 550.00 + 15.00 - 225.50 = 339.50 |
| 3 expense requests | 1875.50 |
| 5 staff requests | 1275.00 |
| Period 24 posted debit and credit | 4180.50 each |
| Income less expenditure | 125.00 - 3845.50 = -3720.50 |
| Cash movement and closing cash | -2115.50 and -2010.50 |
| Cumulative assets | -3615.50 |

Negative balances reflect the disposable fixture's postings. The independent SQL aggregation used posted journal lines and account categories. The pending instalment total includes a separate 50.00 fixture instalment. Request totals and ledger postings represent different stages and were not summed together.

The final probes used a saved copy of each login's original headers. An early diagnostic accidentally reused a foreign header and was discarded. E90 and E990 each tried the opposite college by header and query on history, expenses, journals, workflow register and journal lines. E91 tried the reverse on the first four resources. All 14 pairs were denied. Each identity also tried a foreign vendor and journal POST with an empty body and received the explicit tenant denial before validation. E90 and E990 could not read expense 2 in 119, and E91 could not read expense 5 in 118.

## Original 14 HTTP 403 responses

All were expected denials for these test assignments. The check used ModulePermissionMiddleware route resolution, module registration, active role grants and user overrides. E90 had fees, faculty_payroll, faculty_attendance, faculty_leaves, student_profiles and my_profile. E990 had fees and faculty_payroll. None of the four other module keys below were active in the fixture, neither role had their view grants and user_module_permissions was empty. The logo and campus paths are outside the narrow numeric college metadata exception.

| Original requests | Actor | GET path | Required view permission | Actual permission and impact |
|---|---|---|---|---|
| 4 | E990 | /api/College/logo/118 | colleges | Absent. Logo unavailable. |
| 2 | E990 | /api/v1/campus-workspace/status | colleges | Absent. Campus status unavailable. |
| 2 | E990 | /api/v1/announcements | notifications | Absent. Admin announcement feed unavailable. |
| 1 | E90 | /api/v1/announcements | notifications | Absent. Staff announcement feed unavailable. |
| 3 | E90 | /api/v1/departments | departments | Absent. Broad department lookup unavailable on profile. |
| 2 | E90 | /api/v1/access-governance/bootstrap | roles_permissions | Absent. Governance bootstrap unavailable on profile. |

Shared shell calls still produce console noise. No finance workflow required these privileges. No authorization rule was relaxed. Optional request suppression belongs to the shared shell owner. The deliberate isolation probes above are separate from these 14 responses.

## Business decisions outstanding

- **Scholarships** — Existing concessions and schedules are visible. Who is eligible, which documents and funding caps apply, how are overlapping awards prioritized, who reviews appeals and who authorizes posting, renewal or reversal of an award?
- **Refunds** — Requests and remaining limits are supported. Who approves partial or full payouts, how is the beneficiary verified, which payment rail and reference establish settlement, and what entries, notifications, retries and reversals are required on failure?
- **Statutory filing** — The workspace records configurations, deadlines and entered transactions and exports internal reports. Which jurisdiction, registration, tax bases, rates, rounding, forms, reporting periods and signing authority apply? Which submission channel, acknowledgment, correction and retention requirements are mandatory? Is a separately signed grant utilization certificate required?

No new adjudication, bank transfer or statutory filing rules were assumed.

## API inventory

Each entry gives the actual harness route and observed HTTP status counts. The inventory covers the scoped contract suite. It excludes unrelated application shell endpoints.

~~~text
GET /api/auth/me/access    200 x 1, 401 x 2, 403 x 1
GET /api/v1/academic-fee-plans    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-attendance/self    200 x 3, 401 x 2, 403 x 2, 409 x 1
GET /api/v1/faculty-leave/balances    200 x 4, 401 x 2, 403 x 1
GET /api/v1/faculty-leave/requests    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-leave/types    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll/audit    200 x 2, 400 x 1, 401 x 2, 403 x 6
GET /api/v1/faculty-payroll/employees    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll/export    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll/my-payslips/{payrollId}    200 x 1, 401 x 2, 403 x 2, 404 x 3
GET /api/v1/faculty-payroll/my-summary    200 x 2, 400 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll/payslips    200 x 2, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll/salary-records    200 x 1, 401 x 2, 403 x 1
GET /api/v1/faculty-payroll/staff-bank-details    200 x 2, 400 x 1, 401 x 2, 403 x 4
GET /api/v1/faculty-payroll/{payrollId}    200 x 2, 401 x 2, 403 x 2, 404 x 2
GET /api/v1/fee-accounting/accounts    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/budgets    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/files/{id}    200 x 2, 401 x 2, 403 x 2, 404 x 1
GET /api/v1/fee-accounting/funds    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/investments    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/journals    200 x 2, 401 x 2, 403 x 4
GET /api/v1/fee-accounting/journals/{id}/lines    200 x 10, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-accounting/observations    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/periods    200 x 2, 400 x 1, 401 x 3, 403 x 4
GET /api/v1/fee-accounting/records/{id}/history    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-accounting/reports/balance-sheet    200 x 1, 401 x 2, 403 x 2
GET /api/v1/fee-accounting/reports/cash-flow    200 x 3, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/reports/general-ledger    200 x 2, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-accounting/reports/income-expenditure    200 x 2, 401 x 2, 403 x 1
GET /api/v1/fee-accounting/reports/trial-balance    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-accounting/workflows    200 x 2, 401 x 2, 403 x 2
GET /api/v1/fee-assignments/concessions    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-collection/dashboard    200 x 4, 401 x 2, 403 x 2, 409 x 1
GET /api/v1/fee-collection/fines    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-collection/history    200 x 4, 401 x 2, 403 x 1
GET /api/v1/fee-collection/installment-plans    200 x 2, 400 x 1, 401 x 2, 403 x 2
GET /api/v1/fee-collection/payments/{paymentId}/receipt    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-collection/pending    200 x 3, 401 x 2, 403 x 1
GET /api/v1/fee-collection/receipts/{receiptId}    200 x 2, 401 x 2, 403 x 2, 404 x 1
GET /api/v1/fee-finance/document-references    200 x 4, 400 x 1, 401 x 2, 403 x 5
GET /api/v1/fee-finance/expense-requests    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-finance/expense-requests/{requestId}    200 x 2, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-finance/expense-requests/{requestId}/history    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-finance/request-audit    200 x 4, 400 x 1, 401 x 2, 403 x 5
GET /api/v1/fee-finance/staff-requests    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-finance/staff-requests/{requestId}    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-finance/staff-requests/{requestId}/history    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-finance/vendors    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-finance/vendors/{vendorId}    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-refunds    200 x 1, 401 x 2, 403 x 1
GET /api/v1/fee-refunds/payments/{paymentId}/request-limit    200 x 2, 401 x 2, 403 x 2, 404 x 1
GET /api/v1/fee-refunds/{refundRequestId}    200 x 1, 401 x 2, 403 x 1, 404 x 1
GET /api/v1/fee-students/{studentId}/ledger    200 x 4, 401 x 2, 403 x 2, 404 x 2
GET /api/v1/profile    200 x 1, 401 x 2, 403 x 1
GET /api/v1/students    200 x 1, 401 x 2, 403 x 1
POST /api/v1/academic-fee-plans/{feeStructureId}/approve    200 x 1, 400 x 1, 401 x 2, 403 x 1, 409 x 1
POST /api/v1/auth/login    200 x 1, 400 x 1, 401 x 1
POST /api/v1/faculty-attendance/self/check-in    200 x 2, 401 x 2, 403 x 1, 409 x 1
POST /api/v1/faculty-leave/requests    201 x 1, 400 x 3, 401 x 2, 403 x 1
POST /api/v1/faculty-payroll/salary-records    201 x 2, 400 x 3, 401 x 2, 403 x 5, 409 x 1
POST /api/v1/faculty-payroll/{payrollId}/confirm-payment    200 x 2, 400 x 2, 401 x 2, 403 x 4, 409 x 2
POST /api/v1/faculty-payroll/{payrollId}/process    200 x 1, 400 x 1, 401 x 2, 403 x 5, 409 x 1
POST /api/v1/fee-accounting/accounts    201 x 5, 400 x 1, 401 x 2, 403 x 1
POST /api/v1/fee-accounting/budgets    201 x 1, 400 x 2, 401 x 2, 403 x 1
POST /api/v1/fee-accounting/files    200 x 2, 400 x 5, 401 x 2, 403 x 3
POST /api/v1/fee-accounting/funds    201 x 1, 400 x 1, 401 x 2, 403 x 1, 409 x 1
POST /api/v1/fee-accounting/investments    201 x 1, 400 x 2, 401 x 2, 403 x 1
POST /api/v1/fee-accounting/journals    201 x 4, 400 x 7, 401 x 2, 403 x 1, 409 x 1
POST /api/v1/fee-accounting/observations    201 x 1, 400 x 1, 401 x 2, 403 x 1
POST /api/v1/fee-accounting/periods    201 x 2, 400 x 1, 401 x 2, 403 x 2, 409 x 2
POST /api/v1/fee-accounting/workflows    200 x 22, 400 x 1, 401 x 2, 403 x 1, 409 x 3
POST /api/v1/fee-collection/fines    201 x 1, 400 x 3, 401 x 2, 403 x 6
POST /api/v1/fee-collection/fines/{fineId}/waive    200 x 1, 400 x 3, 401 x 2, 403 x 4
POST /api/v1/fee-collection/payments    201 x 1, 400 x 5, 401 x 2, 403 x 6, 409 x 2
POST /api/v1/fee-finance/expense-requests    201 x 2, 400 x 1, 401 x 2, 403 x 2
POST /api/v1/fee-finance/staff-requests    201 x 3, 400 x 1, 401 x 2, 403 x 2
POST /api/v1/fee-finance/vendors    201 x 1, 400 x 1, 401 x 2, 403 x 1
POST /api/v1/fee-refunds    201 x 2, 400 x 2, 401 x 2, 403 x 3
PUT /api/v1/faculty-attendance/self/check-out    200 x 1, 401 x 2, 403 x 1, 409 x 1
PUT /api/v1/faculty-leave/self/cancel    200 x 1, 400 x 1, 401 x 2, 403 x 1, 409 x 1
PUT /api/v1/faculty-payroll/{payrollId}/hold    200 x 1, 400 x 2, 401 x 2, 403 x 4
PUT /api/v1/faculty-payroll/{payrollId}/release-hold    200 x 1, 400 x 1, 401 x 2, 403 x 4
PUT /api/v1/faculty-payroll/{payrollId}/salary    200 x 1, 400 x 1, 401 x 2, 403 x 1, 409 x 1
PUT /api/v1/fee-accounting/records/{id}/decision    200 x 19, 400 x 1, 401 x 2, 403 x 3, 409 x 2
PUT /api/v1/fee-accounting/workflows    200 x 86, 400 x 1, 401 x 2, 403 x 24, 409 x 21
PUT /api/v1/fee-finance/vendors/{vendorId}    200 x 1, 400 x 1, 401 x 2, 403 x 1
~~~


## Files recommended for staging after review

The list is restricted to the existing Accountant work, prerequisite fix, tests and handover documents. Review shared-file diffs before staging. The earlier implementation note is historical and this report supersedes its test totals.

~~~text
Backend/Database/MultiTenancy/BTech_MultiTenant_Complete.sql
Backend/Documentation/AccountantExamples.json
Backend/Middleware/ModulePermissionMiddleware.cs
Backend/Tests/AccountantApi/Program.cs
Backend/Tests/AccountantApi/run.py
Frontend/src/api/apiEndpoints.js
Frontend/src/auth/auth.js
Frontend/src/auth/screenPermissions.js
Frontend/src/pages/faculty/PayrollWorkspace.jsx
Frontend/src/pages/fees/FeeManagement.jsx
Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx
Frontend/src/pages/staff-portal/AccountantWorkspace.jsx
Frontend/src/pages/staff-portal/StaffAttendanceLeave.jsx
Frontend/src/pages/staff-portal/StaffPayroll.jsx
Frontend/src/pages/staff-portal/StaffPortal.jsx
Frontend/src/pages/staff-portal/StaffPortalLayout.jsx
Frontend/src/pages/staff-portal/accountant-attendance-hub.css
Frontend/src/pages/staff-portal/accountant-workspace.css
Frontend/src/pages/staff-portal/staffPortalConfig.js
ACCOUNTANT_FINAL_REPORT.md
ACCOUNTANT_IMPLEMENTATION.md
ACCOUNTANT_MIGRATION_HANDOVER.md
Frontend/src/auth/accountantAccess.vitest.test.jsx
Frontend/src/auth/accountantPayroll.vitest.test.jsx
Frontend/src/pages/fees/accountantAdmin.vitest.test.jsx
Frontend/src/pages/staff-portal/AccountantAttendanceHub.vitest.test.jsx
Frontend/src/pages/staff-portal/AccountantPayroll.jsx
Frontend/src/pages/staff-portal/AccountantReport.jsx
Frontend/src/pages/staff-portal/AccountingPanel.jsx
Frontend/src/pages/staff-portal/FinanceWorkflows.jsx
Frontend/src/pages/staff-portal/accountantApi.js
Frontend/src/pages/staff-portal/accountantPermissions.js
Frontend/src/pages/staff-portal/accountantPermissions.test.js
Frontend/src/pages/staff-portal/accounting-panel.css
~~~

**Exclude** Backend/appsettings.json and Frontend/.env, which were already modified locally. Exclude AccountantEvidence/ in full, including screenshots, requests, SQL extracts, payslips and workbooks. Keep %TEMP%/cms-accept/ outside Git, including physical/, isolated builds, browser scripts, logins, session files, key material, response bodies and temporary migration copies. Exclude bin/, obj/, dist/, node_modules/ and generated test evidence. Do not stage the repository wholesale.

For local review, the private run files under %TEMP%/cms-accept/physical include the deployment logs, cms-accept/FinalRead, cms-accept/last.log, scope.log, period.log, approval2.log, screen.log and the temporary finalcheck.py comparison. These are machine-local diagnostics. The reports contain the sanitized results.

## Final Git status

~~~text
 M Backend/Database/MultiTenancy/BTech_MultiTenant_Complete.sql
 M Backend/Documentation/AccountantExamples.json
 M Backend/Middleware/ModulePermissionMiddleware.cs
 M Backend/Tests/AccountantApi/Program.cs
 M Backend/Tests/AccountantApi/run.py
 M Backend/appsettings.json
 M Frontend/.env
 M Frontend/src/api/apiEndpoints.js
 M Frontend/src/auth/auth.js
 M Frontend/src/auth/screenPermissions.js
 M Frontend/src/pages/faculty/PayrollWorkspace.jsx
 M Frontend/src/pages/fees/FeeManagement.jsx
 M Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx
 M Frontend/src/pages/staff-portal/AccountantWorkspace.jsx
 M Frontend/src/pages/staff-portal/StaffAttendanceLeave.jsx
 M Frontend/src/pages/staff-portal/StaffPayroll.jsx
 M Frontend/src/pages/staff-portal/StaffPortal.jsx
 M Frontend/src/pages/staff-portal/StaffPortalLayout.jsx
 M Frontend/src/pages/staff-portal/accountant-attendance-hub.css
 M Frontend/src/pages/staff-portal/accountant-workspace.css
 M Frontend/src/pages/staff-portal/staffPortalConfig.js
?? ACCOUNTANT_FINAL_REPORT.md
?? ACCOUNTANT_IMPLEMENTATION.md
?? ACCOUNTANT_MIGRATION_HANDOVER.md
?? AccountantEvidence/
?? Frontend/src/auth/accountantAccess.vitest.test.jsx
?? Frontend/src/auth/accountantPayroll.vitest.test.jsx
?? Frontend/src/pages/fees/accountantAdmin.vitest.test.jsx
?? Frontend/src/pages/staff-portal/AccountantAttendanceHub.vitest.test.jsx
?? Frontend/src/pages/staff-portal/AccountantPayroll.jsx
?? Frontend/src/pages/staff-portal/AccountantReport.jsx
?? Frontend/src/pages/staff-portal/AccountingPanel.jsx
?? Frontend/src/pages/staff-portal/FinanceWorkflows.jsx
?? Frontend/src/pages/staff-portal/accountantApi.js
?? Frontend/src/pages/staff-portal/accountantPermissions.js
?? Frontend/src/pages/staff-portal/accountantPermissions.test.js
?? Frontend/src/pages/staff-portal/accounting-panel.css
~~~
