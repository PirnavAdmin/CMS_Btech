# Accountant migration commands after pulling main

Delivery candidate based on 6936e923 with c97ef927 tested in isolation. A later isolated integration included e7d4d978. The four-file wrapper was exercised on the earlier copy. The new HOD and elective scripts are outside its scope. Use only after publication and review of the actual target revision. The earlier verification section is historical.

**Payroll prerequisite** Check the existing tenant for payroll_salary_advances before confirming payment. The shared controller updates this table on payment. Review Database/Migrations/20261218_PayrollRevisionsBonusesAdvances.sql with the payroll owner if missing. The four Accountant scripts do not install it. An incomplete test schema reproduced HTTP 500 at confirm-payment.

**Start services after the checks** From the repository root, start the API with `dotnet run --no-build --project Backend/BTech.csproj` and use `npm.cmd --prefix Frontend run dev` in another terminal. Check the configured API origin, sign in again, select the intended college and open the register. Keep the existing environment settings.

 No new master migration or tenant delta is introduced by the UI and Admin read changes. This procedure assumes an existing provisioned CMS installation. For a new or partial tenant, first confirm the master tenant directory, user mappings and tenant_schema_history are operational. Confirm the fee collection, concession, academic plan, expense_requests, staff_finance_requests, attendance, leave and payroll schemas and procedures in [the workspace guide](Backend/Docs/AccountantWorkspace.md). Payment notifications also need the existing teaching faculty notifications schema. Stop on missing dependencies. Do not load the test fixture.

Use a backup and quiesce financial writers during application because procedures are replaced and DDL may auto-commit. Offline verification needs no outage. The CLI runs independently of the web server. Restart the API and frontend after verification.

Do not include AccountantScreenGaps_REVIEW.sql in this deployment. Its optional report procedures are outside the four-file manifest. The master initializer is only for a new catalog.

## Copy and paste after pulling main

Run from the repository root in Windows PowerShell. Stop your local API first if it holds BTech.exe open. Confirm the backup and target catalog before continuing. The script pauses after preview. Type the college ID again only for an expected pending plan with Success true and no conflicts. Press Enter to skip when all four actions are ALREADY_APPLIED.

~~~powershell
$college = [long](Read-Host 'Target college ID')
if ($college -lt 1) { throw 'Invalid college ID' }
$deploy = 'Backend/Database/DeployAccountant.ps1'
dotnet build Backend/BTech.csproj -p:NuGetAudit=false
if ($LASTEXITCODE) { throw 'Backend build failed' }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -VerifyOnly
if ($LASTEXITCODE) { throw 'Checksum verification failed' }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -CollegeId $college
if ($LASTEXITCODE) { throw 'Preview failed' }
if ((Read-Host 'Verify database, pending plan and backup. Re-enter college ID to apply, Enter to skip') -eq "$college") {
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -CollegeId $college -Apply
    if ($LASTEXITCODE) { throw 'Apply failed. Inspect history and partial DDL before retrying.' }
    powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -CollegeId $college
    if ($LASTEXITCODE) { throw 'Post-apply preview failed' }
}
~~~

Expect four hash lines, a successful preview naming the correct database and four DRY_RUN or ALREADY_APPLIED actions, then APPLIED for pending scripts. After application all four actions should be ALREADY_APPLIED. Complete the SQL checks below and restart the backend and frontend using normal local commands. Repeat for each approved tenant separately. NuGetAudit=false matches the isolated build. It skips package auditing for this build only and can be omitted when the advisory feed is available.

## Tenant order

The versioned scripts, in execution order, are

1. `Backend/Database/Migrations/AccountantLedger/20261218_01_AccountingTables.sql`
2. `Backend/Database/Migrations/AccountantLedger/20261218_02_AccountingProcedures.sql`
3. `Backend/Database/Migrations/AccountantLedger/20261218_03_FinanceWorkflows.sql`
4. `Backend/Database/Migrations/AccountantLedger/20261218_04_RefundRequestLimit.sql`

Before 04, verify fee_refund_requests and fee_refund_request_history exist. For a tenant missing both, preflight the existing request migration from Backend with `dotnet run --no-build -- --deploy-tenant-schema --college-id=118 --script=Database/Migrations/20261216_CreateFeeRefundRequests.sql --dry-run` using the target college ID. Review the plan before repeating without --dry-run. Inspect partial schemas separately. Migration 04 installs the invoker procedure sp_fee_refund_request_limit. Give the API account EXECUTE on it and SELECT on the underlying fee and student tables.

MySQL 8.0.16+ with InnoDB and enforced CHECK constraints is required. Verify the target has colleges (including currency_code) and users with signed BIGINT primary keys, and the existing workspace authorization tables. Check for conflicting acct_* objects and routine names before deployment. The first script uses CREATE TABLE IF NOT EXISTS, so an incompatible pre-existing table requires separate review. The second replaces only sp_acct_check_journal and sp_acct_balances. Both use SQL SECURITY INVOKER. The runner needs DDL and routine privileges. The API needs EXECUTE plus the relevant table access. DDL can commit independently. Back up, test on a disposable clone and verify all four scripts before enabling users.

**Single college.** Run from the repository root with .NET 8, PowerShell and the local development connection settings. Confirm the master catalog maps the selected ID to the expected tenant. Stop your local API before rebuilding if it locks the output. The wrapper stages only the four files directly under Database/Migrations because the CLI rejects subdirectories. It refuses overwrites and cleans up its unchanged copies. Run one deployment at a time.

The wrapper invokes dotnet run --no-build from Backend with --deploy-tenant-schema, --college-id, four ordered --script arguments and, by default, --dry-run. Application runs the same plan without --dry-run. Inspect any partial DDL before retrying.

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

## Checks before reopening access

Use the configured master schema name in the history query if it differs. Set @college to the approved numeric ID in the same MySQL session. Check for 13 tables and the three named routines. Inspect index definitions against scripts 01 and 03, including composite college keys.

~~~sql
SELECT table_name,index_name,non_unique,GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_in_order
FROM information_schema.statistics
WHERE table_schema=DATABASE() AND LEFT(table_name,5)='acct_'
GROUP BY table_name,index_name,non_unique ORDER BY table_name,index_name;
~~~

The four offline output lines must match these values.

~~~text
20261218_01_AccountingTables.sql FB96DEE6E329C0674F25E4C5FC83EC1E31831C0BDF7F77CF66E984B179477FD3
20261218_02_AccountingProcedures.sql 1240A2C9EE6D150DC0CEDF84B24F968A2769C0B65663A2457366DBC293A30D09
20261218_03_FinanceWorkflows.sql 7B8E43ECBA0746230C0BC3FAB2E60BA0700F540642533B9BF6AF22D03B0DB295
20261218_04_RefundRequestLimit.sql 5BFCD6BB021FD6A4386A901DF4DB6E4584622AAAE47EE7D5F0848D622DEFDB62
~~~

Require Success true and DryRun false on application. Repeat the preview and confirm ALREADY_APPLIED. A checksum conflict, wrong tenant name, missing history or SQL error requires DBA review before retrying. For a staging collision inspect the existing file in Database/Migrations and check for a concurrent deployment. Never erase history or replace another operator's files. On 403 verify active assignment, fees view and acct_access for the selected college. Payroll requires separate permissions. Compare a known approved journal and its lines at /fees/registers with the Accountant ledger.

## Verified deployment evidence

PASS on disposable MySQL 8.0.46 with named pipes and networking disabled. The test used a separate backend build directory because the local API locked the normal executable. The CLI and four ledger scripts were unchanged. Process-only connection settings pointed to the private instance. No existing local configuration was edited.

- **Master**  The initial clean bootstrap failed with MySQL duplicate column deleted_at on organizations. Removed one repeated declaration in Backend/Database/MultiTenancy/BTech_MultiTenant_Complete.sql. Verified the corrected initializer twice on a second empty disposable catalog, yielding the same 14 tables and one organizations.deleted_at column. Existing catalogs need no master change. Do not run initialization as an upgrade step. For an empty disposable environment the tested command from Backend was `dotnet run --no-build -- --initialize-master`. It does not provision tenant applications.
- **Tenants**  cms_btech_college_118 and cms_btech_college_119 each returned four DRY_RUN, four APPLIED, then four ALREADY_APPLIED on repeated apply and preview. Master history contained eight matching APPLIED rows, four per college. Existing INSERT rows were compared separately from dump metadata because creation of empty tables changes dump headers. Populated repeat checks preserved tenant row dumps.
- **Schema**  Both databases matched the direct SQL fixture on 86 column definitions and 78 ordered index entries across 41 indexes on 13 tables. Each had 29 foreign keys and the three required SQL SECURITY INVOKER procedures. Successful journal posting, report reads and refund-limit checks exercised routines. Test logins used a private MySQL instance owner for the harness, so independently verify grants for the deployment account and application account. The application role checks used live tenant permission tables. The migrations add no permission grants.
- **Timeout recovery**  An outer test timeout during the second tenant replay left staged SQL copies despite a successful CLI result. After verifying hashes, the test moved only those isolated copies aside and repeated the apply and preview successfully. In a working checkout, wait for the process to exit, compare staged copies with VerifyOnly and review ownership before moving anything. Never remove a different operator's files.

## Fresh isolated deployment result

On 28 December the candidate initialized an empty master twice. Two separate test tenants (118 and 119) started with provisioned CMS tables, procedures and test users. For each tenant, the wrapper verified hashes, previewed four pending actions, applied four scripts and returned four ALREADY_APPLIED actions on both repeat apply and final preview. Each had four APPLIED history rows. Schema comparison covered 86 column entries and 78 index entries. Row comparisons passed before and after application and populated replay. These checks cover the four-file manifest on this fixture. They cannot certify a colleague's existing catalog or grants.

The internal invocation below shows what the wrapper runs from Backend while its checked copies exist. Run the wrapper above in normal use. Calling the CLI after wrapper cleanup will fail because the CLI requires direct children of Migrations.

~~~powershell
dotnet run --no-build -- --deploy-tenant-schema --college-id=$college `
  --script=Database/Migrations/20261218_01_AccountingTables.sql `
  --script=Database/Migrations/20261218_02_AccountingProcedures.sql `
  --script=Database/Migrations/20261218_03_FinanceWorkflows.sql `
  --script=Database/Migrations/20261218_04_RefundRequestLimit.sql --dry-run
~~~

Application uses the same arguments with the final --dry-run removed. Use -Apply on the wrapper for this step.

## Group message for use after publication

Team, once the Accountant revision is on main, preserve local settings and confirm a clean working tree on main. Run the following from the repo root in PowerShell. Stop your local API, back up the target and verify the configured master first. Run one tenant at a time. Check each command succeeds before continuing. Only apply after confirming the preview names the correct tenant with no conflicts. Skip application if all four scripts are already applied.

~~~powershell
git pull --ff-only origin main
dotnet build Backend/BTech.csproj -p:NuGetAudit=false
$college = [long](Read-Host 'Target college ID')
$deploy = 'Backend/Database/DeployAccountant.ps1'
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -VerifyOnly
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -CollegeId $college
~~~

After reviewing the preview, run the following for a pending tenant. Check for four ALREADY_APPLIED actions on the second command before restarting.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -CollegeId $college -Apply
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $deploy -CollegeId $college
dotnet run --no-build --project Backend/BTech.csproj
~~~

Keep local credentials private. Report any mismatch with the college ID and redacted error. Do not copy tables or edit migration history.
