<#
  EMC Academy — copia los datos de Neon (origen) a Azure PostgreSQL (destino).

  Uso (desde la raíz del repo, con `az login` en la cuenta del proyecto):
    powershell -ExecutionPolicy Bypass -File infra\migrate-data.ps1

  - Origen: DATABASE_URL_UNPOOLED de backend\.env (conexión directa a Neon).
  - Destino: servidor de rg-emc-academy, clave POSTGRES_ADMIN_PASSWORD de infra\.env.azure.
  - Abre el firewall de Azure solo para tu IP mientras dura la copia y lo cierra al final.
  - Reemplaza (--clean) lo que haya en la base de Azure. Neon no se modifica.
#>
param(
  [string]$ResourceGroup = 'rg-emc-academy',
  [string]$Database = 'emcacademy',
  [string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin'
)
# 'Continue': en PS 5.1 el stderr de pg_dump/pg_restore/az (avisos) no debe detener el script;
# los fallos reales se detectan con $LASTEXITCODE y throw.
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent

function Read-EnvFile([string]$path) {
  $map = @{}
  foreach ($line in Get-Content $path -Encoding UTF8) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $map[$Matches[1]] = $Matches[2].Trim().Trim('"') }
  }
  return $map
}
function Invoke-Az { $o = & az @args; if ($LASTEXITCODE -ne 0) { throw "az $($args -join ' ') falló" }; return $o }

$az = Read-EnvFile (Join-Path $PSScriptRoot '.env.azure')
$be = Read-EnvFile (Join-Path $root 'backend\.env')
$source = $be['DATABASE_URL_UNPOOLED']
if (-not $source -or $source -notmatch 'neon\.tech') { throw 'DATABASE_URL_UNPOOLED de backend\.env no apunta a Neon.' }

$acct = Invoke-Az account show -o json | ConvertFrom-Json
if ($acct.user.name -ne $az['AZURE_EXPECTED_USER'] -or $acct.id -ne $az['AZURE_SUBSCRIPTION_ID']) { throw "Cuenta/suscripción incorrecta: $($acct.user.name)" }

$server = Invoke-Az postgres flexible-server list -g $ResourceGroup --query '[0].name' -o tsv
$hostName = Invoke-Az postgres flexible-server show -g $ResourceGroup -n $server --query fullyQualifiedDomainName -o tsv
$admin = Invoke-Az postgres flexible-server show -g $ResourceGroup -n $server --query administratorLogin -o tsv
$target = "postgresql://${admin}:$($az['POSTGRES_ADMIN_PASSWORD'])@${hostName}:5432/${Database}?sslmode=require"

# TLS hacia Neon: verificar con los certificados del sistema; si libpq no puede, usar TLS sin verificar
# (sigue cifrado; aceptable para esta copia puntual).
$sep = if ($source.Contains('?')) { '&' } else { '?' }
$verified = "$source${sep}sslrootcert=system"
& "$PgBin\psql.exe" $verified -At -c 'select 1' 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) { $source = $verified; Write-Host 'Neon: TLS verificado (certificados del sistema).' -ForegroundColor Cyan }
else {
  $source = $source -replace 'sslmode=verify-full', 'sslmode=require'
  & "$PgBin\psql.exe" $source -At -c 'select 1' | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo conectar a Neon.' }
  Write-Host 'Neon: TLS cifrado sin verificación de certificado (sslmode=require).' -ForegroundColor Yellow
}

$ip = (Invoke-RestMethod 'https://api.ipify.org' -UseBasicParsing).Trim()
$dump = Join-Path $env:TEMP "emc-neon-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
Write-Host "Abriendo firewall de $server para $ip..." -ForegroundColor Cyan
Invoke-Az postgres flexible-server firewall-rule create -g $ResourceGroup --server-name $server --name migracion --start-ip-address $ip --end-ip-address $ip -o none
try {
  Write-Host 'Volcando Neon...' -ForegroundColor Cyan
  & "$PgBin\pg_dump.exe" $source -Fc --no-owner --no-privileges -f $dump
  if ($LASTEXITCODE -ne 0) { throw 'pg_dump falló' }

  Write-Host 'Restaurando en Azure (reemplaza lo existente)...' -ForegroundColor Cyan
  & "$PgBin\pg_restore.exe" --no-owner --no-privileges --clean --if-exists --exit-on-error -d $target $dump
  if ($LASTEXITCODE -ne 0) { throw 'pg_restore falló' }

  Write-Host 'Comparando filas por tabla (Neon vs Azure)...' -ForegroundColor Cyan
  $q = "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1"
  $tables = & "$PgBin\psql.exe" $source -At -c $q
  $diff = 0; $rows = @()
  foreach ($t in $tables) {
    $c = "select count(*) from public.$t"   # nombres en minúsculas (@@map): sin comillas
    $a = "$(& "$PgBin\psql.exe" $source -At -c $c)"; $b = "$(& "$PgBin\psql.exe" $target -At -c $c)"
    if ($a -ne $b) { $diff++ }
    $rows += [pscustomobject]@{ Tabla = $t; Neon = $a; Azure = $b; OK = ($a -eq $b) }
  }
  $rows | Format-Table -AutoSize
  if ($diff) { Write-Host "$diff tablas con diferencias" -ForegroundColor Red } else { Write-Host "OK: $($rows.Count) tablas idénticas" -ForegroundColor Green }
} finally {
  Write-Host 'Cerrando firewall y borrando el volcado...' -ForegroundColor Cyan
  & az postgres flexible-server firewall-rule delete -g $ResourceGroup --server-name $server --name migracion --yes -o none
  Remove-Item $dump -ErrorAction SilentlyContinue
}
