[CmdletBinding(DefaultParameterSetName='Single')]
param(
    [Parameter(Mandatory,ParameterSetName='Single')][ValidateRange(1, [long]::MaxValue)][long]$CollegeId,
    [Parameter(Mandatory,ParameterSetName='All')][switch]$AllActive,
    [Parameter(Mandatory,ParameterSetName='Verify')][switch]$VerifyOnly,
    [Parameter(ParameterSetName='Single')][Parameter(Mandatory,ParameterSetName='All')][switch]$Apply
)
$ErrorActionPreference = 'Stop'
$expected = [ordered]@{
    '20261218_01_AccountingTables.sql' = 'FB96DEE6E329C0674F25E4C5FC83EC1E31831C0BDF7F77CF66E984B179477FD3'
    '20261218_02_AccountingProcedures.sql' = '1240A2C9EE6D150DC0CEDF84B24F968A2769C0B65663A2457366DBC293A30D09'
    '20261218_03_FinanceWorkflows.sql' = '7B8E43ECBA0746230C0BC3FAB2E60BA0700F540642533B9BF6AF22D03B0DB295'
    '20261218_04_RefundRequestLimit.sql' = '5BFCD6BB021FD6A4386A901DF4DB6E4584622AAAE47EE7D5F0848D622DEFDB62'
}
Push-Location (Split-Path $PSScriptRoot -Parent)
$copies = @{}
$folder = Join-Path $PSScriptRoot 'Migrations'
$temporary = $null
try {
    # SingleTenantSchemaDeploymentRules only accepts direct children of Migrations.
    $options = @('--deploy-tenant-schema', "--college-id=$CollegeId")
    if ($AllActive) {
        if (!$Apply) { throw 'All-tenant sync has no dry run.' }
        $folder = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
        $temporary = New-Item -Path $folder -ItemType Directory
        $options = @('--sync-tenant-schemas', "--scripts=$folder")
    }
    foreach ($file in $expected.Keys) {
        $source = Join-Path $PSScriptRoot "Migrations/AccountantLedger/$file"
        # Restore the original deployment bytes regardless of Git autocrlf.
        $sql = [IO.File]::ReadAllText($source).Replace("`r`n", "`n")
        if ($file -like '*Tables.sql') {
            $sql = $sql.Replace("`n", "`r`n")
        } elseif ($file -like "*Procedures.sql") {
            $sql = $sql -replace "\n\z", "`r`n"
        }
        $bytes = [Text.Encoding]::UTF8.GetBytes($sql)
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $hash = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '') }
        finally { $sha.Dispose() }
        if ($hash -ne $expected[$file]) { throw "Unexpected SQL content in $file" }
        Write-Host "$file $hash"
        if ($VerifyOnly) { continue }
        $target = Join-Path $folder $file
        $stream = [IO.File]::Open($target, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
        try { $stream.Write($bytes, 0, $bytes.Length) }
        finally { $stream.Dispose() }
        $copies[$target] = $hash
        if (!$AllActive) { $options += "--script=Database/Migrations/$file" }
    }
    if ($VerifyOnly) { return }
    if (!$Apply) { $options += '--dry-run' }
    dotnet run --no-build -- @options
    if ($LASTEXITCODE) { throw "Tenant deployment exited with $LASTEXITCODE" }
} finally {
    Pop-Location
    foreach ($path in $copies.Keys) {
        if ((Get-FileHash -LiteralPath $path).Hash -eq $copies[$path]) {
            Remove-Item -LiteralPath $path
        }
    }
    if ($temporary) { [IO.Directory]::Delete($temporary.FullName, $false) }
}
