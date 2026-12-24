<#
Proves a backup can be restored, on this computer only: restores it into a new throwaway database, compares the row
counts of the main tables with the .counts.json written by backup-encrypt.ps1, then drops the throwaway database.
Never touches any other database.

  $env:RESTORE_DATABASE_URL = "postgresql://postgres:<password>@localhost:5432/postgres"   # local server, maintenance db
  .\scripts\security\restore-test.ps1 -File backups\onespot-<host>-<time>.dump.gpg
  Remove-Item Env:RESTORE_DATABASE_URL

Needs psql, pg_restore and (for .gpg files) gpg in PATH.
#>
param([Parameter(Mandatory = $true)][string]$File)
$ErrorActionPreference = "Stop"

foreach ($tool in "psql", "pg_restore") {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool was not found in PATH." }
}
if (-not (Test-Path $File)) { throw "$File not found." }
$url = $env:RESTORE_DATABASE_URL
if (-not $url) { throw "Set RESTORE_DATABASE_URL to your LOCAL PostgreSQL server first." }
$uri = [Uri]$url
if (@("localhost", "127.0.0.1", "[::1]", "::1") -notcontains $uri.Host) { throw "Refusing: restore tests run only against a database server on this computer." }
$userInfo = $uri.UserInfo.Split(":", 2)
$pg = @{
  PGHOST     = $uri.Host
  PGPORT     = $(if ($uri.Port -gt 0) { "$($uri.Port)" } else { "5432" })
  PGUSER     = [Uri]::UnescapeDataString($userInfo[0])
  PGPASSWORD = $(if ($userInfo.Count -gt 1) { [Uri]::UnescapeDataString($userInfo[1]) } else { "" })
  PGDATABASE = $(if ($uri.AbsolutePath.TrimStart("/")) { $uri.AbsolutePath.TrimStart("/") } else { "postgres" })
}

$countsFile = ($File -replace "\.gpg$", "") -replace "\.dump$", ".counts.json"
$name = "onespot_restore_test_" + (Get-Date -Format "yyyyMMddHHmmss")
$dump = $File
$tempDump = $null
$tempSql = $null
$created = $false
try {
  foreach ($k in $pg.Keys) { Set-Item "Env:$k" $pg[$k] }
  if ($File -like "*.gpg") {
    $tempDump = Join-Path $env:TEMP "$name.dump"
    & gpg --decrypt --output $tempDump $File
    if ($LASTEXITCODE -ne 0) { throw "gpg could not decrypt $File." }
    $dump = $tempDump
  }

  & psql -X -q -v ON_ERROR_STOP=1 -c "CREATE DATABASE $name"
  if ($LASTEXITCODE -ne 0) { throw "Could not create the throwaway database." }
  $created = $true

  # warnings about roles or extensions that only exist on the hosting service are expected; the counts decide
  $tempSql = Join-Path $env:TEMP "$name.sql"
  & pg_restore --no-owner --no-privileges --file=$tempSql $dump
  if ($LASTEXITCODE -ne 0) { throw "pg_restore could not read the backup." }
  # Neon adds a column setting of its own (pg_attver) that every other PostgreSQL server refuses, together with the table
  $utf8 = New-Object System.Text.UTF8Encoding $false
  $sqlText = [IO.File]::ReadAllText($tempSql, $utf8)
  $sqlText = [regex]::Replace($sqlText, '(?m)^ALTER TABLE ONLY \S+ ALTER COLUMN \S+ SET \(pg_attver=\d+\);\r?\n', "")
  [IO.File]::WriteAllText($tempSql, $sqlText, $utf8)
  & psql -X -q -o NUL -d $name -f $tempSql
  if ($LASTEXITCODE -ne 0) { Write-Warning "The restore reported errors (exit $LASTEXITCODE). Checking the data anyway." }

  $expected = if (Test-Path $countsFile) { Get-Content $countsFile -Raw | ConvertFrom-Json } else { $null }
  if (-not $expected) { Write-Warning "No $countsFile found: only checking that the main tables exist and have rows." }
  $tables = if ($expected) { $expected.PSObject.Properties.Name } else { @("User", "Product", "Category") }
  $sql = ($tables | ForEach-Object { "SELECT '$_', count(*) FROM `"$_`"" }) -join " UNION ALL "
  $rows = $sql | & psql -X -A -t -F "," -d $name -f -   # not -c: Windows PowerShell drops the quotes around the table names
  if ($LASTEXITCODE -ne 0) { throw "A main table is missing from the restored copy." }

  $failed = $false
  foreach ($line in $rows) {
    if (-not $line) { continue }
    $p = $line.Split(",")
    $want = if ($expected) { [int64]$expected.($p[0]) } else { $null }
    $ok = if ($expected) { [int64]$p[1] -eq $want } else { [int64]$p[1] -gt 0 }
    if (-not $ok) { $failed = $true }
    Write-Host ("{0,-20} restored {1,8}   expected {2,8}   {3}" -f $p[0], $p[1], $(if ($expected) { $want } else { ">0" }), $(if ($ok) { "OK" } else { "DIFFERENT" }))
  }
  if ($failed) { throw "The restored copy does not match the backup's row counts." }
  Write-Host "Restore test passed."
} finally {
  if ($created -and $name -like "onespot_restore_test_*") {
    & psql -X -q -c "DROP DATABASE IF EXISTS $name WITH (FORCE)"
  }
  foreach ($f in $tempDump, $tempSql) { if ($f -and (Test-Path $f)) { Remove-Item $f } }
  foreach ($k in $pg.Keys) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
}
