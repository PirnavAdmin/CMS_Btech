param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-zA-Z0-9_]+$')]
    [string]$DatabaseName,
    [string]$MySqlUser = "root",
    [string]$MySqlPassword = "root",
    [string]$MySqlHost = "localhost",
    [int]$MySqlPort = 3306,
    [string]$MySqlBinDir = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
)

$ErrorActionPreference = "Stop"
$mysql = Join-Path $MySqlBinDir "mysql.exe"
if (-not (Test-Path $mysql)) {
    throw "mysql.exe not found at $mysql"
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$templateFile = Join-Path $scriptDir "cms_btech_clean_template.sql"
if (-not (Test-Path $templateFile)) {
    throw "Template file not found: $templateFile. Run export_clean_template.ps1 first."
}

Write-Host "Creating database '$DatabaseName' if it does not exist..."
$createSql = 'CREATE DATABASE IF NOT EXISTS `' + $DatabaseName + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
& $mysql -h $MySqlHost -P $MySqlPort -u $MySqlUser "--password=$MySqlPassword" -e $createSql
if ($LASTEXITCODE -ne 0) { throw "Failed creating database '$DatabaseName'." }

Write-Host "Importing clean schema, stored procedures, and system seeds into '$DatabaseName'..."
cmd /c "`"$mysql`" -h $MySqlHost -P $MySqlPort -u $MySqlUser `"--password=$MySqlPassword`" $DatabaseName < `"$templateFile`""
if ($LASTEXITCODE -ne 0) { throw "Failed importing clean template into '$DatabaseName'." }

Write-Host ""
Write-Host "Organization database '$DatabaseName' provisioned cleanly!"
Write-Host "Backend appsettings.json ConnectionString:"
Write-Host "  server=$MySqlHost;port=$MySqlPort;database=$DatabaseName;user=$MySqlUser;password=$MySqlPassword;"
