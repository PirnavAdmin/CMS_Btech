# Accountant cleanup and verification

**Delivery review on main at 6936e923** The post-pull checkout had 40 pending paths. The added Accountant salary hold guard brings the total to 41. There are 19 previously staged paths, including three with further edits, three other unstaged tracked files and 19 untracked files. Exclude Backend/appsettings.json, Frontend/.env and all ignored AccountantEvidence content. The 39 review paths comprise six backend files, 25 frontend files, seven documents and .gitignore. The stash comparison accounted for all 19 untracked backup files and 19 non-configuration tracked changes. The only missing original added lines are the rewritten hold request and shared payroll loading and payslip controls. The merged versions retain revision forwarding, payroll-only loading and the payslip release guard. No files were removed in the delivery pass. The original stash remains in place.

## Historical cleanup

Reviewed on main at d9a102d4. The original count used individual files, including every untracked file. The acceptance report's embedded status is a historical snapshot.

| Original change group | Count | Disposition |
|---|---:|---|
| Backend including master bootstrap, examples and two test files | 5 | Retain |
| Frontend including five regression files | 26 | Retain |
| Acceptance, implementation and migration handover | 3 | Retain |
| Local settings | 2 | Preserve outside commit |
| Unique generated evidence | 172 | Keep locally under AccountantEvidence, ignored |
| Identical copies | 7 | Removed after comparing SHA-256 |
| Total | 215 | 21 modified and 194 untracked |

**208 original files retained** including 172 ignored files and both local settings. The 36 visible originals plus four requested documents and one modified ignore file produce **41 pending files**, 22 modified and 19 untracked. Exclude the two tracked settings for a **39-file review set**. No staging, commits, branch changes or database operations.

Automatic approval review rejected archiving and removing the whole folder because acceptance evidence might be required. No external archive was created. The root-only ignore rule follows the existing acceptance report. It does not protect tracked settings. Avoid bulk staging. Preserve the local evidence securely, especially payroll exports and network logs. Classification used file paths, formats, hashes and repository references. Screenshots were not independently visually recertified.

## Duplicates

Paths relative to AccountantEvidence. The surviving file contains the same bytes. The names alone cannot establish a distinct screen state.

| Removed | Retained |
|---|---|
| admin-payroll-Release.png | admin-payroll-Process.png |
| cashbook-fixed-deposits.png | cashbook-bank.png |
| funds-grants-utilization-certificates.png | funds-grants-grant.png |
| student-Student-ledger.png | ledger-relogin.png |
| payroll-Release.png | payroll-Process.png |
| payslips/payslip.pdf | payslip.pdf |
| receipts-relogin.png | receipts-refresh.png |

## Deployment and test scope

Keep the modified master bootstrap for clean installs. It removes only the duplicate organizations.deleted_at declaration. No new tenant delta. Keep DeployAccountant.ps1 and the four tracked AccountantLedger migrations in [deployment order](ACCOUNTANT_MIGRATION_COMMANDS.md), including journal checks, balance reporting and refund-limit procedures. Also retain the existing expense, staff request and refund prerequisite scripts. Existing controllers, services, repositories and DTOs remain tracked unchanged. No test fixture installation.

- Backend succeeded with `dotnet build Backend/BTech.csproj --no-restore -o (Join-Path $env:TEMP 'cms-acct-check-281226')`. Normal output was locked by the running API. No process was stopped.
- Frontend production build passed with `npm.cmd run build` in Frontend. All four migration hashes passed DeployAccountant.ps1 -VerifyOnly.
- Initial combined frontend test command returned nonzero without useful diagnostics. Isolated Node permission tests passed 3/3. Single-worker Vitest accountant filter passed 63/63 across four files including Admin mapping. Test environment emitted scrollTo and localStorage warnings.
- Additional single-worker filters studentFee, feeReports, VerifiedFeeCollection and academicFeePlan passed 56/56 across six files.
- See [prior acceptance](ACCOUNTANT_FINAL_REPORT.md) for 757 API checks, 23 matching same-college Admin reads, budget status parity, cross-college denial tests and known broader baseline failures. No fresh authenticated browser, full-suite, fixture or tenant replay. Passing targeted checks do not establish zero regressions elsewhere.

## File-by-file disposition

The seven test files are included in their respective backend and frontend counts. The seven root documents include the four new deliverables. Backend examples are counted under backend.

| Git | Path | Review |
|---|---|---|
| M | `.gitignore` | Local evidence exclusion |
| M | `Backend/Database/MultiTenancy/BTech_MultiTenant_Complete.sql` | Master bootstrap |
| M | `Backend/Documentation/AccountantExamples.json` | API examples |
| M | `Backend/Middleware/ModulePermissionMiddleware.cs` | Admin read authorization |
| M | `Backend/Tests/AccountantApi/Program.cs` | Regression test |
| M | `Backend/Tests/AccountantApi/run.py` | Regression test |
| M | `Backend/appsettings.json` | Exclude local settings |
| M | `Frontend/.env` | Exclude local settings |
| M | `Frontend/src/api/apiEndpoints.js` | Frontend integration |
| M | `Frontend/src/auth/auth.js` | Frontend integration |
| M | `Frontend/src/auth/screenPermissions.js` | Frontend integration |
| M | `Frontend/src/pages/faculty/PayrollWorkspace.jsx` | Frontend integration |
| M | `Frontend/src/pages/fees/FeeManagement.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/AccountantAttendanceHub.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/AccountantWorkspace.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/StaffAttendanceLeave.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/StaffPayroll.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/StaffPortal.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/StaffPortalLayout.jsx` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/accountant-attendance-hub.css` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/accountant-workspace.css` | Frontend integration |
| M | `Frontend/src/pages/staff-portal/staffPortalConfig.js` | Frontend integration |
| ?? | `ACCOUNTANT_CLEANUP_SUMMARY.md` | Documentation |
| ?? | `ACCOUNTANT_COMPLETE_WORKFLOW.md` | Documentation |
| ?? | `ACCOUNTANT_FIELD_MAPPING.csv` | Documentation |
| ?? | `ACCOUNTANT_FINAL_REPORT.md` | Documentation |
| ?? | `ACCOUNTANT_IMPLEMENTATION.md` | Documentation |
| ?? | `ACCOUNTANT_MIGRATION_COMMANDS.md` | Documentation |
| ?? | `ACCOUNTANT_MIGRATION_HANDOVER.md` | Documentation |
| ?? | `Frontend/src/auth/accountantAccess.vitest.test.jsx` | Regression test |
| ?? | `Frontend/src/auth/accountantPayroll.vitest.test.jsx` | Regression test |
| ?? | `Frontend/src/pages/fees/accountantAdmin.vitest.test.jsx` | Regression test |
| ?? | `Frontend/src/pages/staff-portal/AccountantAttendanceHub.vitest.test.jsx` | Regression test |
| ?? | `Frontend/src/pages/staff-portal/AccountantPayroll.jsx` | Frontend integration |
| ?? | `Frontend/src/pages/staff-portal/AccountantReport.jsx` | Frontend integration |
| ?? | `Frontend/src/pages/staff-portal/AccountingPanel.jsx` | Frontend integration |
| ?? | `Frontend/src/pages/staff-portal/FinanceWorkflows.jsx` | Frontend integration |
| ?? | `Frontend/src/pages/staff-portal/accountantApi.js` | Frontend integration |
| ?? | `Frontend/src/pages/staff-portal/accountantPermissions.js` | Frontend integration |
| ?? | `Frontend/src/pages/staff-portal/accountantPermissions.test.js` | Regression test |
| ?? | `Frontend/src/pages/staff-portal/accounting-panel.css` | Frontend integration |

## Local evidence inventory

All paths below remain excluded. PNGs are browser captures. PDF, XLSX and CSV files are sample downloads. TSV files are database comparisons. Logs and JSONL files record requests and screen observations.

- `AccountantEvidence/admin-asset.png`
- `AccountantEvidence/admin-audit.png`
- `AccountantEvidence/admin-bank.png`
- `AccountantEvidence/admin-budget.png`
- `AccountantEvidence/admin-Budgets.png`
- `AccountantEvidence/admin-Cash.png`
- `AccountantEvidence/admin-claims.png`
- `AccountantEvidence/admin-deposit.png`
- `AccountantEvidence/admin-expenses.png`
- `AccountantEvidence/admin-faculty-payroll.png`
- `AccountantEvidence/admin-fees-students-receipts.png`
- `AccountantEvidence/admin-fees-students.png`
- `AccountantEvidence/admin-Financial.png`
- `AccountantEvidence/admin-fines.png`
- `AccountantEvidence/admin-Fixed.png`
- `AccountantEvidence/admin-General.png`
- `AccountantEvidence/admin-grant.png`
- `AccountantEvidence/admin-payroll-Confirm.png`
- `AccountantEvidence/admin-payroll-draft.png`
- `AccountantEvidence/admin-payroll-Edit.png`
- `AccountantEvidence/admin-payroll-Hold.png`
- `AccountantEvidence/admin-payroll-Process.png`
- `AccountantEvidence/admin-receipt-detail.png`
- `AccountantEvidence/admin-refunds.png`
- `AccountantEvidence/admin-registers.png`
- `AccountantEvidence/admin-released.pdf`
- `AccountantEvidence/admin-released.png`
- `AccountantEvidence/admin-Reports.png`
- `AccountantEvidence/admin-slip.png`
- `AccountantEvidence/admin-statement-Balance.png`
- `AccountantEvidence/admin-statement-Cash.png`
- `AccountantEvidence/admin-statement-Income.png`
- `AccountantEvidence/admin-tax.png`
- `AccountantEvidence/admin-vendor-update.png`
- `AccountantEvidence/admin-vendors.png`
- `AccountantEvidence/ADVANCE.png`
- `AccountantEvidence/approval-E91.png`
- `AccountantEvidence/approval-E990.png`
- `AccountantEvidence/approval-request.png`
- `AccountantEvidence/approved-Asset.png`
- `AccountantEvidence/approved-Bank.png`
- `AccountantEvidence/approved-Deadline.png`
- `AccountantEvidence/approved-Deposit.png`
- `AccountantEvidence/approved-Depreciation.png`
- `AccountantEvidence/approved-Disposal.png`
- `AccountantEvidence/approved-Grant.png`
- `AccountantEvidence/approved-Release.png`
- `AccountantEvidence/approved-Statement.png`
- `AccountantEvidence/approved-Transaction.png`
- `AccountantEvidence/attendance-leave.png`
- `AccountantEvidence/author-approved.png`
- `AccountantEvidence/balance-sheet-P2.png`
- `AccountantEvidence/bank-upi.png`
- `AccountantEvidence/cash-flow-P2.png`
- `AccountantEvidence/cashbook-bank.png`
- `AccountantEvidence/cashbook-deposit.png`
- `AccountantEvidence/cashbook-P2.png`
- `AccountantEvidence/cashbook-period0.png`
- `AccountantEvidence/cashbook.png`
- `AccountantEvidence/checkin.png`
- `AccountantEvidence/checkout.png`
- `AccountantEvidence/CLAIM.png`
- `AccountantEvidence/dashboard-relogin.png`
- `AccountantEvidence/dashboard.png`
- `AccountantEvidence/document-register.png`
- `AccountantEvidence/draft-Asset.png`
- `AccountantEvidence/draft-Expense.png`
- `AccountantEvidence/draft-Grant.png`
- `AccountantEvidence/draft-Statement.png`
- `AccountantEvidence/expense-entry.png`
- `AccountantEvidence/expense-refresh.png`
- `AccountantEvidence/expense-relogin.png`
- `AccountantEvidence/expense-submitted.png`
- `AccountantEvidence/expenses-my-staff-account.png`
- `AccountantEvidence/expenses-staff-claims.png`
- `AccountantEvidence/expenses-vendors.png`
- `AccountantEvidence/expenses.png`
- `AccountantEvidence/fee-history.csv`
- `AccountantEvidence/fee-reports-audit-observations.png`
- `AccountantEvidence/fee-reports-finance-documents.png`
- `AccountantEvidence/fee-reports.png`
- `AccountantEvidence/financial-statements-balance-sheet.png`
- `AccountantEvidence/financial-statements-cash-flow.png`
- `AccountantEvidence/financial-statements-period0.png`
- `AccountantEvidence/financial-statements-period1.png`
- `AccountantEvidence/financial-statements-period2.png`
- `AccountantEvidence/financial-statements.png`
- `AccountantEvidence/fine-assessed.png`
- `AccountantEvidence/fine-waived.png`
- `AccountantEvidence/first-expense.tsv`
- `AccountantEvidence/funds-grants-grant.png`
- `AccountantEvidence/funds-grants-release.png`
- `AccountantEvidence/funds-grants-utilization.png`
- `AccountantEvidence/funds-grants.png`
- `AccountantEvidence/general-ledger-P2.png`
- `AccountantEvidence/general-ledger-period0.png`
- `AccountantEvidence/history-audit-findings.png`
- `AccountantEvidence/history-budgets.png`
- `AccountantEvidence/history-funds-grants.png`
- `AccountantEvidence/history-investments.png`
- `AccountantEvidence/http.log`
- `AccountantEvidence/income-expenditure-P2.png`
- `AccountantEvidence/leave-cancelled.png`
- `AccountantEvidence/leave-submitted.png`
- `AccountantEvidence/Leave.png`
- `AccountantEvidence/ledger-relogin.png`
- `AccountantEvidence/ledger-student1.png`
- `AccountantEvidence/mobile-dashboard.png`
- `AccountantEvidence/mysql-browser.tsv`
- `AccountantEvidence/mysql-final.tsv`
- `AccountantEvidence/mysql-review.tsv`
- `AccountantEvidence/new-audit-findings.png`
- `AccountantEvidence/new-budgets.png`
- `AccountantEvidence/new-funds-grants.png`
- `AccountantEvidence/new-investments.png`
- `AccountantEvidence/payment-entry.png`
- `AccountantEvidence/payment-result.png`
- `AccountantEvidence/payroll-Confirm.png`
- `AccountantEvidence/payroll-Edit.png`
- `AccountantEvidence/payroll-entry.png`
- `AccountantEvidence/payroll-Hold.png`
- `AccountantEvidence/payroll-Process.png`
- `AccountantEvidence/payslip-details.png`
- `AccountantEvidence/payslip-released.png`
- `AccountantEvidence/payslip.pdf`
- `AccountantEvidence/Payslip.png`
- `AccountantEvidence/payslips/empty-payslip.png`
- `AccountantEvidence/payslips/http.log`
- `AccountantEvidence/payslips/payslip-details.png`
- `AccountantEvidence/payslips/payslip-released.png`
- `AccountantEvidence/payslips/released.png`
- `AccountantEvidence/payslips/released.xlsx`
- `AccountantEvidence/payslips/screens.jsonl`
- `AccountantEvidence/receipts-refresh.png`
- `AccountantEvidence/reconciliation.png`
- `AccountantEvidence/refund-created.png`
- `AccountantEvidence/refund-entry.png`
- `AccountantEvidence/released.png`
- `AccountantEvidence/released.xlsx`
- `AccountantEvidence/review-tax-draft.png`
- `AccountantEvidence/review-tax-submitted.png`
- `AccountantEvidence/reviewer-approved.png`
- `AccountantEvidence/reviewer-budget.png`
- `AccountantEvidence/salary-draft.png`
- `AccountantEvidence/screens.jsonl`
- `AccountantEvidence/staff-accounts-payroll-register.png`
- `AccountantEvidence/staff-accounts.png`
- `AccountantEvidence/student-accounts.png`
- `AccountantEvidence/student-Fee-plans.png`
- `AccountantEvidence/student-Instalments.png`
- `AccountantEvidence/student-Outstanding-fines.png`
- `AccountantEvidence/student-Receipts.png`
- `AccountantEvidence/student-Record-payment.png`
- `AccountantEvidence/student-Refunds.png`
- `AccountantEvidence/student-Scholarships.png`
- `AccountantEvidence/submitted-Asset.png`
- `AccountantEvidence/submitted-Expense.png`
- `AccountantEvidence/submitted-Grant.png`
- `AccountantEvidence/submitted-Statement.png`
- `AccountantEvidence/tax-admin-history.png`
- `AccountantEvidence/tax-APPROVE.png`
- `AccountantEvidence/tax-author-history.png`
- `AccountantEvidence/tax-compliance.png`
- `AccountantEvidence/tax-draft.png`
- `AccountantEvidence/tax-REVIEW.png`
- `AccountantEvidence/tax-submitted.png`
- `AccountantEvidence/trial-balance-P2.png`
- `AccountantEvidence/trial-balance-period0.png`
- `AccountantEvidence/vendor-created.png`
- `AccountantEvidence/vendor-form.png`
- `AccountantEvidence/vendor-search.png`
- `AccountantEvidence/vendor-update.png`
