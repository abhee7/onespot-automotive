<#
Encrypted database backup: pg_dump, row counts of the main tables, gpg encryption, and a check that the encrypted copy
decrypts to exactly the same bytes.

  # the connection string goes in an environment variable of this window only, never on the command line
  $env:BACKUP_DATABASE_URL = "<the direct (unpooled) connection string>"
  .\scripts\security\backup-encrypt.ps1                       # passphrase (AES-256), gpg asks for it
  .\scripts\security\backup-encrypt.ps1 -Recipient you@example.com   # to your gpg public key instead
  .\scripts\security\backup-encrypt.ps1 -Schema public               # Supabase: only the shop, not its own schemas
  Remove-Item Env:BACKUP_DATABASE_URL

Supabase signs its certificates itself: point PGSSLROOTCERT at the CA certificate downloaded from its dashboard and use
sslmode=verify-full in the connection string. Sign-in accounts live in Supabase's own "auth" schema and are not included.

Writes backups\onespot-<host>-<time>.dump.gpg and .counts.json (row counts only, no customer data).
Never overwrites or deletes an existing backup. The unencrypted dump made by this run is removed after the check
passes, unless -KeepPlain is given. Needs pg_dump/psql (PostgreSQL client, same or newer major version than the
server) and gpg (Gpg4win) in PATH.
#>
param(
  [string]$OutDir = "backups",
  [string]$Recipient = "",
  [string]$Schema = "",
  [switch]$KeepPlain
)
$ErrorActionPreference = "Stop"

foreach ($tool in "pg_dump", "psql", "gpg") {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool was not found in PATH." }
}
$url = $env:BACKUP_DATABASE_URL
if (-not $url) { throw "Set BACKUP_DATABASE_URL in this window first (see the top of this script)." }

# libpq reads these variables, so the password never appears in a command line or process list
$uri = [Uri]$url
$userInfo = $uri.UserInfo.Split(":", 2)
$query = @{}
foreach ($pair in $uri.Query.TrimStart("?").Split("&")) {
  if ($pair) { $kv = $pair.Split("=", 2); $query[[Uri]::UnescapeDataString($kv[0])] = [Uri]::UnescapeDataString($kv[1]) }
}
$isLocal = @("localhost", "127.0.0.1", "[::1]", "::1") -contains $uri.Host
$pg = @{
  PGHOST     = $uri.Host
  PGPORT     = $(if ($uri.Port -gt 0) { "$($uri.Port)" } else { "5432" })
  PGUSER     = [Uri]::UnescapeDataString($userInfo[0])
  PGPASSWORD = $(if ($userInfo.Count -gt 1) { [Uri]::UnescapeDataString($userInfo[1]) } else { "" })
  PGDATABASE = $uri.AbsolutePath.TrimStart("/")
  PGSSLMODE  = $(if ($query["sslmode"]) { $query["sslmode"] } elseif ($isLocal) { "prefer" } else { "require" })
}
if ($query["channel_binding"]) { $pg["PGCHANNELBINDING"] = $query["channel_binding"] }
# verify-full needs trusted root certificates; "system" uses the operating system's (libpq 16 or newer)
if ($pg["PGSSLMODE"] -eq "verify-full" -and -not $env:PGSSLROOTCERT) { $pg["PGSSLROOTCERT"] = "system" }

$tables = "User", "Customer", "Order", "OrderItem", "Product", "ProductVariant", "ProductImage", "Category", "Brand", "Motorcycle", "InventoryLog", "PriceChangeLog", "PerformanceFitment", "AuditLog"
New-Item -ItemType Directory -Force $OutDir | Out-Null
$safeHost = ($uri.Host -replace "[^A-Za-z0-9.-]", "_")
$base = Join-Path $OutDir ("onespot-{0}-{1}" -f $safeHost, (Get-Date -Format "yyyyMMdd-HHmmss"))
$plain = "$base.dump"
$encrypted = "$plain.gpg"
$check = "$base.check"
foreach ($f in $plain, $encrypted, "$base.counts.json") { if (Test-Path $f) { throw "$f already exists; nothing was changed." } }

try {
  foreach ($k in $pg.Keys) { Set-Item "Env:$k" $pg[$k] }
  Write-Host "Backing up database on host $($uri.Host) ..."
  $only = @(); if ($Schema) { $only = @("--schema=$Schema") }
  & pg_dump --format=custom --no-owner --no-privileges @only --file=$plain
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed (exit $LASTEXITCODE)." }

  # row counts right after the dump, for restore-test.ps1 to compare against
  $sql = ($tables | ForEach-Object { "SELECT '$_', count(*) FROM `"$_`"" }) -join " UNION ALL "
  $rows = $sql | & psql -X -A -t -F "," -f -   # not -c: Windows PowerShell drops the quotes around the table names
  if ($LASTEXITCODE -ne 0) { throw "Counting rows failed (exit $LASTEXITCODE)." }
  $counts = [ordered]@{}
  foreach ($line in $rows) { if ($line) { $p = $line.Split(","); $counts[$p[0]] = [int64]$p[1] } }
  $counts | ConvertTo-Json | Out-File -Encoding utf8 "$base.counts.json"
} finally {
  foreach ($k in $pg.Keys) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
}

if ($Recipient) { & gpg --encrypt --recipient $Recipient --output $encrypted $plain }
else { & gpg --symmetric --cipher-algo AES256 --output $encrypted $plain }
if ($LASTEXITCODE -ne 0) { throw "gpg encryption failed; the unencrypted dump $plain was kept. Encrypt or delete it yourself." }

& gpg --decrypt --output $check $encrypted
$same = ($LASTEXITCODE -eq 0) -and ((Get-FileHash $check).Hash -eq (Get-FileHash $plain).Hash)
if (Test-Path $check) { Remove-Item $check }
if (-not $same) { throw "The encrypted copy did not decrypt to the same file. Kept $plain; do not rely on $encrypted." }

if (-not $KeepPlain) { Remove-Item $plain }
Write-Host "Backup ready: $encrypted (decryption checked). Row counts: $base.counts.json"
Write-Host "Keep the passphrase or private key somewhere other than the backup. Test a restore with restore-test.ps1."
