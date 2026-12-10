param(
    [string]$SourceDatabase = "cms_btech",
    [string]$MySqlUser = "root",
    [string]$MySqlPassword = "root",
    [string]$MySqlHost = "localhost",
    [int]$MySqlPort = 3306,
    [string]$MySqlBinDir = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
)

$ErrorActionPreference = "Stop"
$mysqldump = Join-Path $MySqlBinDir "mysqldump.exe"
if (-not (Test-Path $mysqldump)) {
    throw "mysqldump.exe not found at $mysqldump"
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$outputFile = Join-Path $scriptDir "cms_btech_clean_template.sql"
$tmpSchema = Join-Path $scriptDir "_tmp_schema.sql"
$tmpLookups = Join-Path $scriptDir "_tmp_lookups.sql"
$tmpRbac = Join-Path $scriptDir "_tmp_rbac.sql"
$tmpAdmin = Join-Path $scriptDir "_tmp_admin.sql"

$commonArgs = @(
    "-h", $MySqlHost,
    "-P", $MySqlPort,
    "-u", $MySqlUser,
    "-p$MySqlPassword",
    "--single-transaction",
    "--no-tablespaces",
    "--set-gtid-purged=OFF"
)

Write-Host "1/4 Exporting schema, views, triggers, events, and stored procedures from '$SourceDatabase'..."
& $mysqldump @commonArgs --no-data --routines --triggers --events --result-file="$tmpSchema" $SourceDatabase
if ($LASTEXITCODE -ne 0) { throw "Failed exporting schema & routines." }

Write-Host "2/4 Exporting system lookup tables..."
& $mysqldump @commonArgs --no-create-info --skip-triggers --result-file="$tmpLookups" $SourceDatabase __efmigrationshistory permission_modules academic_levels document_categories rbac_schema_versions
if ($LASTEXITCODE -ne 0) { throw "Failed exporting system lookup tables." }

Write-Host "3/4 Exporting global roles and default permissions..."
& $mysqldump @commonArgs --no-create-info --skip-triggers --where="college_id IS NULL" --result-file="$tmpRbac" $SourceDatabase roles role_permissions
if ($LASTEXITCODE -ne 0) { throw "Failed exporting global RBAC tables." }

Write-Host "4/4 Exporting initial Super Admin account..."
& $mysqldump @commonArgs --no-create-info --skip-triggers --where="user_id=1" --result-file="$tmpAdmin" $SourceDatabase users user_roles
if ($LASTEXITCODE -ne 0) { throw "Failed exporting Super Admin seed." }

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$schemaText = [System.IO.File]::ReadAllText($tmpSchema, $utf8NoBom)
# Strip DEFINER clauses and reset AUTO_INCREMENT counters for a clean portable template
$schemaText = [System.Text.RegularExpressions.Regex]::Replace($schemaText, '/\*!50017\s+DEFINER=`[^`]+`@`[^`]+`\*/', '')
$schemaText = [System.Text.RegularExpressions.Regex]::Replace($schemaText, 'DEFINER=`[^`]+`@`[^`]+`\s*', '')
$schemaText = [System.Text.RegularExpressions.Regex]::Replace($schemaText, '\sAUTO_INCREMENT=\d+', '')

$lookupsText = [System.IO.File]::ReadAllText($tmpLookups, $utf8NoBom)
$rbacText = [System.IO.File]::ReadAllText($tmpRbac, $utf8NoBom)
$adminText = [System.IO.File]::ReadAllText($tmpAdmin, $utf8NoBom)

$header = @"
-- =============================================================================
-- B.Tech CMS - Clean Organization Database Template
-- Generated from: $SourceDatabase
-- Includes: All tables, views, triggers, events, stored procedures + system seeds
-- Excludes: All tenant/college data (0 colleges, 0 students, 0 faculty, 0 logs)
-- =============================================================================
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;
"@

$footer = @"

-- Ensure initial Super Admin is unbound from any sample college row
UPDATE users SET college_id = NULL WHERE user_id = 1;
SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
"@

$combined = $header + "`r`n" + $schemaText + "`r`n" + $lookupsText + "`r`n" + $rbacText + "`r`n" + $adminText + "`r`n" + $footer
[System.IO.File]::WriteAllText($outputFile, $combined, $utf8NoBom)

Remove-Item -Force $tmpSchema, $tmpLookups, $tmpRbac, $tmpAdmin -ErrorAction SilentlyContinue
Write-Host "Clean template created successfully: $outputFile"
