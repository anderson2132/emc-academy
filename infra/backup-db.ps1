<#
  EMC Academy — respaldo de la base de datos de Azure (pg_dump, formato custom).

  Uso (desde la raíz del repo, con `az login` en la cuenta del proyecto):
    powershell -ExecutionPolicy Bypass -File infra\backup-db.ps1 [-Label motivo]

  Guarda el archivo FUERA del repo y de OneDrive (tiene datos personales):
    %LOCALAPPDATA%\emc-academy\backups\emcacademy-<fecha>-<motivo>.dump
  Abre el firewall solo para tu IP mientras dura y lo cierra al final.
  Restaurar (¡reemplaza datos!): pg_restore --clean --if-exists --no-owner --no-privileges -d <url> <archivo>
#>
param(
  [string]$Label = 'manual',
  [string]$ResourceGroup = 'rg-emc-academy',
  [string]$Database = 'emcacademy',
  [string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin'
)
$ErrorActionPreference = 'Continue'   # PS 5.1: avisos en stderr no detienen; se usa $LASTEXITCODE

function Read-EnvFile([string]$path) {
  $map = @{}
  foreach ($line in Get-Content $path -Encoding UTF8) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $map[$Matches[1]] = $Matches[2].Trim().Trim('"') }
  }
  return $map
}
function Invoke-Az { $o = & az @args; if ($LASTEXITCODE -ne 0) { throw "az $($args -join ' ') falló" }; return $o }

$az = Read-EnvFile (Join-Path $PSScriptRoot '.env.azure')
$acct = Invoke-Az account show -o json | ConvertFrom-Json
if ($acct.user.name -ne $az['AZURE_EXPECTED_USER'] -or $acct.id -ne $az['AZURE_SUBSCRIPTION_ID']) { throw "Cuenta/suscripción incorrecta: $($acct.user.name)" }

$server = Invoke-Az postgres flexible-server list -g $ResourceGroup --query '[0].name' -o tsv
$hostName = Invoke-Az postgres flexible-server show -g $ResourceGroup -n $server --query fullyQualifiedDomainName -o tsv
$admin = Invoke-Az postgres flexible-server show -g $ResourceGroup -n $server --query administratorLogin -o tsv
$url = "postgresql://${admin}:$($az['POSTGRES_ADMIN_PASSWORD'])@${hostName}:5432/${Database}?sslmode=require"

$dir = Join-Path $env:LOCALAPPDATA 'emc-academy\backups'
New-Item -ItemType Directory -Force $dir | Out-Null
$safe = ($Label -replace '[^a-zA-Z0-9_-]', '-')
$file = Join-Path $dir "emcacademy-$(Get-Date -Format yyyyMMdd-HHmmss)-$safe.dump"

$ip = (Invoke-RestMethod 'https://api.ipify.org' -UseBasicParsing).Trim()
Write-Host "Abriendo firewall de $server para $ip..." -ForegroundColor Cyan
Invoke-Az postgres flexible-server firewall-rule create -g $ResourceGroup --server-name $server --name backup-db --start-ip-address $ip --end-ip-address $ip -o none
try {
  Write-Host 'Respaldando...' -ForegroundColor Cyan
  & "$PgBin\pg_dump.exe" $url -Fc --no-owner --no-privileges -f $file
  if ($LASTEXITCODE -ne 0) { throw 'pg_dump falló' }
  $tables = (& "$PgBin\pg_restore.exe" --list $file | Select-String ' TABLE DATA ').Count
  Write-Host ("Respaldo listo: {0} ({1:N0} KB, {2} tablas con datos)" -f $file, ((Get-Item $file).Length / 1KB), $tables) -ForegroundColor Green
} finally {
  Write-Host 'Cerrando firewall...' -ForegroundColor Cyan
  & az postgres flexible-server firewall-rule delete -g $ResourceGroup --server-name $server --name backup-db --yes -o none
}
