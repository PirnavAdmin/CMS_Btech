# Non-Teaching Accountant backend audit

21 December 2026 · feature/accountant-workspace · base HEAD 6708c992 plus working tree

## Scope and evidence

[API inventory](ACCOUNTANT_API_INVENTORY.csv) lists 85 exercised operations and eight adjacent routes outside the Accountant flow. The workspace set includes 54 GET, 23 POST and eight PUT operations. It includes supporting detail/history reads and the alternate payment receipt lookup. The inventory distinguishes branch additions, modified controllers and reused endpoints against the merge base with main. Swagger documentation changes in this pass apply to all 85. A status in the CSV is an observed HTTP result. Empty coverage for an adjacent endpoint means it was excluded, never a pass.

The route trace starts in StaffPortalLayout, AccountantWorkspace, accountantApi.js, AccountantAttendanceHub, AccountingPanel, FinanceWorkflows, the shared authentication and payroll clients and apiEndpoints.js. MVC API Explorer supplies the route templates, controller actions, binding sources and request types. Response entries name DTOs where identified or describe the observed data shape for anonymous/dynamic results. SQL dependencies are grouped by module with action-specific procedures. Shared dependencies include users, role assignments, active designations and staff access profiles, role and individual grants, and the selected tenant. The inventory is a snapshot, not a generated client library.

The supplied attachment ends at the heading for Phase 8. Automated Swagger verification follows its Phase 3 requirements.

## Fresh results

**726/726 API requests met their assertions on 85 operations.** The final runner exited 0. The 259 successes include 231 HTTP 200 and 28 HTTP 201 responses. The 467 expected negative responses include 61 HTTP 400, 170 HTTP 401, 172 HTTP 403, 21 HTTP 404 and 43 HTTP 409. All 85 primary examples matched. HTTP 400 was exercised on 34 operations, 404 on 17 and 409 on 17. These counts describe concrete cases, not exhaustive validation of all possible inputs. The full backend rebuild reported 27 warnings and zero errors. The final incremental build passed.

SQL confirmed 21 approved workflows at revision 5 with independent reviewers, one rejected expense with no journal, 108 state events and six balanced posted workflow journals. Two PDF records had matching database checksums. The second download used a file ID different from the parent workflow ID. Late upload after approval was denied.

The API run uses ASP.NET Core in process, real MVC binding, JWT validation, tenant and module middleware, disabled campus mode, foreign-record checks, EF Core, Dapper and private MySQL 8.0.46. It includes a real fixture password login and a dashboard read with its issued bearer token. Other requests use ephemeral signed identities. The test catalog resolves only synthetic college 118 to api_fixture. Actor 90 submits, 92 reviews and 93 independently authorizes payments. A separate synthetic college 119 supplies foreign records. No shared tenant is involved in writes. Unused provisioning and outbound dependencies throw if invoked.

The test host checks every protected operation with no token, a token signed incorrectly and a wrong college header. Each JSON body operation also rejects an invalid scalar. The per-route CSV shows the actual validation, not-found and conflict coverage. Domain tests add selected permission denials, stale revisions, missing resources, duplicate payments, over-limit requests and posting integrity. These are separate from testing every possible role, all invalid values, every failure injection or concurrent requests. Real catalog failover, two live physical tenants, the enabled campus workspace, Kestrel request-size enforcement, browser rendering and production configuration remain outside this run. A dashboard request with X-Campus-Id returned 409 in disabled mode.

Additional fresh checks passed separately.

| Suite | Result |
|---|---:|
| AcademicFeePlans including clean-template MySQL | 107 |
| FinanceOperations | 51 |
| FeeRefundManagement | 80 |
| FeeConcessions | 15 |
| FeePaymentPermission (in-memory SQLite) | 18 |

The 107 includes the 60 rules, counted once. The academic runner deliberately clears external HTTP overrides. Its optional administrator repair POST and external pending GET are not part of that result. The Accountant suite exercises pending and ledger reads independently. No email was sent.

## Workflow findings

| Area | Evidence and limits |
|---|---|
| Authentication and dashboard | Incorrect password 401, successful login, access, profile, student directory and dashboard. Cross-college headers rejected. Directory and access checks use scoped fixture accounts. |
| Student finance | Starting charge 500, payment 100, receipt by payment and receipt ID, history, dashboard and ledger balance 400. Reusing the reference produced 409 and one payment and receipt. A fine of 10 was assessed and waived. Refund reservations of 10 and 30 left capacity 60 without changing collections. A refund request does not pay out funds. Checked ledger switches between assigned and unassigned students, a foreign ID, concessions and plan approval with audit and stale revision. |
| Expenses and claims | Created and edited a vendor. Created expense and claim through APIs, read list, detail, history, document references and audit. Separate accounting workflows decide requests and post settlements. A 15 authorization with a 10 payment leaves 5 payable. A further 10 failed. Advances have request support. No independent advance liquidation or external transfer was established. |
| Payroll | Employee lookup, draft/edit with revision conflict, process, hold, release, pay, retry and conflict. Personal and management scopes, summary, audit and XLSX workbook checked. Five audit entries for the original salary before a separate edit case. No bank payment initiated. |
| Attendance and leave | Linked employee, controlled clock, duplicate punches, history, day boundaries, policy activation, invalid dates, pending balance, cancel and duplicate cancel. |
| Accounting | Fiscal period open and close, accounts, funds, budgets, investments, observations and evidence history. Rejected invalid and unbalanced journals before posting. Checked lines, four ledger entries, equal trial sides 145.50, surplus and assets 105, cash movement 105 and next-period opening 105. Journal submission and versioned decisions are supported. No general journal edit endpoint was found. Journal approval posts the journal. |
| Workflows | Asset, depreciation, disposal, tax, deadline, transaction, bank, deposit, reversal, statement, match, duplicate match, unmatch, rematch, payable, payment, grant, release and utilization exercise the shared draft and transition endpoints. CSV parsing happens in FinanceWorkflows.jsx, then each row posts a Statement draft separately. No server CSV batch transaction, bank feed, statutory filing, certified grant submission or bank reconciliation certification was tested. |
| Files | An owned draft accepts a Base64 PDF. Invalid strings, data URLs, bad signatures, uppercase extensions and another user's upload were denied. File retrieval compared the bytes, name and workflow. A missing file returned 404. |
| Reporting | MIS reuses fee dashboard/history. Cash book uses fee receipts and ledger reports. The accounting statements use posted journals. No automatic fee-to-journal transfer was demonstrated. Request audit, supporting metadata and payroll audit have separate read endpoints. |

## College 118 read-only ledger recheck

The master catalog identified active cms_btech_college_118. A left join across students, admission snapshots, all assignments, installments and payments found the following. Each student was undeleted. No status predicate removed inactive financial rows from this diagnostic.

| Student | Student ID | Admission | Snapshot plan | Assignment, charge and payment | Outstanding |
|---|---:|---:|---:|---|---:|
| Poorna Sai · ADM2026088 | 25 | 88 | 19 | Active assignment 6 and charge 6 for 90,000, payment 4 for 100, no fines | 89,900 |
| Suresh yanamala · ADM2026087 | 24 | 87 | 18 | None | Unassigned |
| Surya vamsi · REG-2026-125193 | 23 | 85 | None | None | Unassigned |
| naidu bangaru · REG-2026-530868 | 22 | 83 | 16 | None | Unassigned |
| Pravallika Chinnaluru · REG-2026-633933 | 19 | 80 | 9 | None | Unassigned |

The ledger joins active fee_assignments and student_fees after validating the scoped student. Saved admission plans alone create no outstanding amount. The four empty results follow from absent charges. The historical reason those rows were absent remains unknown. The fresh full-template test created an installment from an approved snapshot and verified that a second approval introduced no duplicate. An administrator can review admissions 87, 83 and 80 for the existing fee-ledger materialization action. Admission 85 needs a plan decision first. No repair or student financial write was made in college 118.

## Swagger and compatibility

[Examples](Backend/Documentation/AccountantExamples.json) and [operation filter](Backend/Documentation/AccountantOperationFilter.cs) supply fixture paths, query examples, request bodies, role guidance, scope headers, successful status and response shape. The [file schema filter](Backend/Controllers/V1/FinanceFileSchemaFilter.cs) preserves the byte-array contract. Send application/json, raw standard Base64 of PDF bytes starting with %PDF-, 9 bytes to 2 MiB decoded, 3,000,000 bytes maximum request, simple filename ending in lowercase .pdf. Upload to an owned DRAFT workflow. Retrieve using the returned file ID. The placeholder string fails deserialization before the controller. No input wrapper is required.

Examples are snapshots from distinct stages, including changing permissions and revisions. Never replay them as a batch against a shared college. Use the authenticated college, the current studentFeeId from pending, paymentId from history, receiptId from payment or history, and a new transaction reference. Read the latest register for record ID and version, retrieve a draft and revision for workflow edits, and select an eligible period and approved accounts for reports and journals. Use a different eligible reviewer for decisions. Payroll uses yyyy-MM and current revisionNo. Personal payslips omit management while management requests use management=true. Use the employee's current policy and dates for leave. Fixed fixture dates and IDs do not travel across databases.

The tests compare the generated document with the actual method, successful request examples, supplied path and query values, observed status codes and top-level data fields or array shape. They also check selected nested values and SQL independently. Dynamic nested response types, every optional query combination and every error envelope are not exhaustively schema-validated. The application needs to load the rebuilt backend to serve the updated Swagger document.

## Reproduction and isolation

From the repository root on Windows with .NET 8, Python, Node with node:sqlite and MySQL 8 binaries available through MYSQL_BIN or the default installation directory, run the following.

~~~powershell
python Backend/Tests/AccountantApi/run.py
python Backend/Tests/AcademicFeePlans/run_isolated.py
node --test Backend/Tests/FeePaymentPermission/grant.test.mjs
foreach ($suite in 'FinanceOperations','FeeRefundManagement','FeeConcessions') {
    dotnet run --project "Backend/Tests/$suite" -p:NuGetAudit=false -p:UseAppHost=false
    if ($LASTEXITCODE) { throw "Failed $suite" }
}
~~~

Both Python runners use random private named pipes, disabled TCP, a verified temporary data directory and automatic shutdown. The Accountant runner extracts selected clean-template definitions, enables foreign keys before seeding and replays the four AccountantLedger migrations twice. It writes routes.json, workspace.json and requests.json under Backend/Tests/AccountantApi/bin. The second runner imports the full clean template into academic_test. No tenant deployment, database upgrade certification or manual Swagger work is required to run these tests.

Fixture corrections added missing access, academic and profile dependencies, moved refund creation after actual payment, and separated the draft edit from a conflicting published semester. Overlap is now explicitly tested as 409. Application changes are documentation only. No frontend or business-rule changes were made in this audit.
