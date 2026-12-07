<#
  EMC Academy — deja la base de Azure EN CERO: borra todo, aplica las migraciones y carga
  los datos iniciales (6 cursos + temarios + administrador de ADMIN_EMAIL/ADMIN_PASSWORD).
  Las migraciones las aplica la propia API al reiniciarse.
  Con -TestUsers también crea las cuentas de prueba (contraseñas TEST_*_PASSWORD de backend\.env).

  Uso (desde la raíz del repo, con `az login` en la cuenta del proyecto):
    powershell -ExecutionPolicy Bypass -File infra\reset-db.ps1 -Confirm BORRAR [-TestUsers]

  ¡Destruye todos los datos de la base de Azure! No toca Neon.
#>
param(
  [Parameter(Mandatory)] [string]$Confirm,
  [switch]$TestUsers,
  [string]$ResourceGroup = 'rg-emc-academy',
  [string]$Database = 'emcacademy',
  [string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin',
  [string]$NodeDir = 'C:\Program Files\nodejs'
)
$ErrorActionPreference = 'Continue'   # PS 5.1: los avisos en stderr no detienen; se usa $LASTEXITCODE
if ($Confirm -ne 'BORRAR') { throw 'Para confirmar escribe: -Confirm BORRAR' }
$root = Split-Path $PSScriptRoot -Parent

function Read-EnvFile([string]$path) {
  $map = @{}
  foreach ($line in Get-Content $path -Encoding UTF8) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $map[$Matches[1]] = $Matches[2].Trim().Trim('"') }
  }
  return $map
}
function Invoke-Az { $o = & az @args; if ($LASTEXITCODE -ne 0) { throw "az $($args -join ' ') falló" }; return $o }
function Assert-Ok([string]$what) { if ($LASTEXITCODE -ne 0) { throw "$what falló (código $LASTEXITCODE)" } }

$az = Read-EnvFile (Join-Path $PSScriptRoot '.env.azure')
$be = Read-EnvFile (Join-Path $root 'backend\.env')
$acct = Invoke-Az account show -o json | ConvertFrom-Json
if ($acct.user.name -ne $az['AZURE_EXPECTED_USER'] -or $acct.id -ne $az['AZURE_SUBSCRIPTION_ID']) { throw "Cuenta/suscripción incorrecta: $($acct.user.name)" }

$server = Invoke-Az postgres flexible-server list -g $ResourceGroup --query '[0].name' -o tsv
$hostName = Invoke-Az postgres flexible-server show -g $ResourceGroup -n $server --query fullyQualifiedDomainName -o tsv
$admin = Invoke-Az postgres flexible-server show -g $ResourceGroup -n $server --query administratorLogin -o tsv
$base = "postgresql://${admin}:$($az['POSTGRES_ADMIN_PASSWORD'])@${hostName}:5432/${Database}"
if ($base -match 'neon\.tech') { throw 'El destino no puede ser Neon.' }

$ip = (Invoke-RestMethod 'https://api.ipify.org' -UseBasicParsing).Trim()
Write-Host "Abriendo firewall de $server para $ip..." -ForegroundColor Cyan
Invoke-Az postgres flexible-server firewall-rule create -g $ResourceGroup --server-name $server --name reset-db --start-ip-address $ip --end-ip-address $ip -o none
try {
  Write-Host 'Borrando todo el esquema public de Azure...' -ForegroundColor Yellow
  & "$PgBin\psql.exe" "$base`?sslmode=require" -v ON_ERROR_STOP=1 -q -c 'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;'
  Assert-Ok 'Borrar esquema'

  # Las migraciones las aplica la API al arrancar (prisma migrate deploy en Linux). Desde Windows,
  # el motor de migraciones de Prisma falla de forma intermitente (P1001) contra Azure.
  Write-Host 'Reiniciando la API para que aplique las migraciones...' -ForegroundColor Cyan
  # Entorno "Express": no admite 'revision restart'. Cambiar una variable crea una revisión nueva,
  # que al arrancar aplica las migraciones.
  Invoke-Az containerapp update -g $ResourceGroup -n emcacad-api --set-env-vars "RESET_AT=$(Get-Date -Format yyyyMMddHHmmss)" -o none
  # Con escala a cero, una petición despierta la réplica.
  try { Invoke-WebRequest "https://$(Invoke-Az containerapp show -g $ResourceGroup -n emcacad-api --query properties.configuration.ingress.fqdn -o tsv)/health" -UseBasicParsing -TimeoutSec 120 | Out-Null } catch { }
  $expected = @(Get-ChildItem (Join-Path $root 'backend\prisma\migrations') -Directory).Count
  $applied = 0
  for ($i = 0; $i -lt 40 -and $applied -lt $expected; $i++) {
    Start-Sleep -Seconds 15
    $r = & "$PgBin\psql.exe" "$base`?sslmode=require" -At -c "select count(*) from _prisma_migrations where finished_at is not null" 2>$null
    if ($LASTEXITCODE -eq 0) { $applied = [int]"$r" }
    Write-Host "  migraciones aplicadas: $applied/$expected"
  }
  if ($applied -lt $expected) { throw 'La API no aplicó las migraciones a tiempo (revisa los logs de la Container App).' }

  # Fuerza la base de Azure: estas variables ganan a backend\.env (loadEnvFile no las pisa).
  # sslmode=require: el motor de migraciones de Prisma en Windows no valida la CA de Azure con
  # verify-full (P1001). Sigue cifrado, y node-postgres trata require como verify-full.
  $env:DATABASE_URL = "$base`?sslmode=require"
  $env:DATABASE_URL_UNPOOLED = $env:DATABASE_URL
  foreach ($k in 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'ADMIN_NAME', 'TEST_ADMIN_PASSWORD', 'TEST_TEACHER_PASSWORD', 'TEST_STUDENT_PASSWORD', 'TEST_GUARDIAN_PASSWORD') {
    if ($be[$k]) { Set-Item "env:$k" $be[$k] }
  }
  Remove-Item env:NODE_ENV -ErrorAction SilentlyContinue
  $env:Path = "$NodeDir;$env:Path"

  Push-Location (Join-Path $root 'backend')
  try {
    Write-Host 'Cargando cursos y administrador...' -ForegroundColor Cyan
    & npx tsx prisma/seed.ts; Assert-Ok 'seed'
    if ($TestUsers) {
      foreach ($k in 'TEST_ADMIN_PASSWORD', 'TEST_TEACHER_PASSWORD', 'TEST_STUDENT_PASSWORD', 'TEST_GUARDIAN_PASSWORD') {
        if (-not $be[$k]) { throw "Falta $k en backend\.env (las contraseñas por defecto son públicas)." }
      }
      Write-Host 'Creando cuentas de prueba...' -ForegroundColor Cyan
      & npx tsx prisma/seed-dev.ts; Assert-Ok 'seed-dev'
    }
  } finally { Pop-Location }

  Write-Host 'Resumen:' -ForegroundColor Cyan
  & "$PgBin\psql.exe" "$base`?sslmode=require" -At -c "select 'tablas', count(*) from information_schema.tables where table_schema='public' union all select 'cursos', count(*) from courses union all select 'usuarios', count(*) from users"
} finally {
  Write-Host 'Cerrando firewall...' -ForegroundColor Cyan
  & az postgres flexible-server firewall-rule delete -g $ResourceGroup --server-name $server --name reset-db --yes -o none
  Remove-Item env:DATABASE_URL, env:DATABASE_URL_UNPOOLED -ErrorAction SilentlyContinue
}

Write-Host 'Listo.' -ForegroundColor Green
