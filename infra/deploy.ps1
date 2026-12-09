<#
  EMC Academy — despliegue en Azure.

  Uso (desde la raíz del repo, con `az login` hecho en la cuenta del proyecto):
    powershell -ExecutionPolicy Bypass -File infra\deploy.ps1             # infraestructura + API (portal y campus incluidos)
    powershell -ExecutionPolicy Bypass -File infra\deploy.ps1 -Only infra # solo infraestructura
    powershell -ExecutionPolicy Bypass -File infra\deploy.ps1 -Only api   # solo nueva imagen de la API (ya construida por GitHub Actions)
    powershell -ExecutionPolicy Bypass -File infra\deploy.ps1 -Only dashboard  # solo el dashboard de costos del portal

  Secretos: infra\.env.azure (ignorado por git). Si no existe se crea con una
  contraseña de BD y un secreto JWT nuevos; Google/Microsoft se copian de backend\.env.
#>
param(
  [ValidateSet('all', 'infra', 'api', 'dashboard')] [string]$Only = 'all',
  [string]$ResourceGroup = 'rg-emc-academy',
  [string]$Location = 'northcentralus',
  [int]$MinReplicas = 0,
  [string]$ImageTag = ''   # vacío = sha-<commit actual>
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$secretsFile = Join-Path $PSScriptRoot '.env.azure'

function Invoke-Az {
  $out = & az @args
  if ($LASTEXITCODE -ne 0) { throw "az $($args -join ' ') falló (código $LASTEXITCODE)" }
  return $out
}

function Read-EnvFile([string]$path) {
  $map = @{}
  if (Test-Path $path) {
    foreach ($line in Get-Content $path -Encoding UTF8) {
      if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $map[$Matches[1]] = $Matches[2].Trim().Trim('"') }
    }
  }
  return $map
}

function New-RandomString([int]$length) {
  $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'.ToCharArray()
  $bytes = New-Object byte[] $length
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

# ---------- 1. Secretos y datos de la cuenta (infra\.env.azure, ignorado por git) ----------
# El repo es público: la cuenta, la suscripción y los secretos viven solo en ese archivo.
$s = Read-EnvFile $secretsFile
$backendEnv = Read-EnvFile (Join-Path $root 'backend\.env')
$defaults = [ordered]@{
  AZURE_EXPECTED_USER     = ''
  AZURE_SUBSCRIPTION_ID   = ''
  POSTGRES_ADMIN_PASSWORD = (New-RandomString 32)
  POSTGRES_APP_PASSWORD   = (New-RandomString 32)   # usuario emc_app: solo datos (mínimo privilegio)
  JWT_ACCESS_SECRET       = (New-RandomString 72)
  GOOGLE_CLIENT_ID        = "$($backendEnv['GOOGLE_CLIENT_ID'])"
  GOOGLE_CLIENT_SECRET    = "$($backendEnv['GOOGLE_CLIENT_SECRET'])"
  MICROSOFT_CLIENT_ID     = "$($backendEnv['MICROSOFT_CLIENT_ID'])"
  MICROSOFT_CLIENT_SECRET = "$($backendEnv['MICROSOFT_CLIENT_SECRET'])"
  MICROSOFT_TENANT        = 'common'
  BUDGET_EMAIL            = ''
  CUSTOM_DOMAIN           = ''   # p. ej. www.emcacademy.pe (vacío = dirección de Azure)
  REDIRECT_HOSTS          = ''   # p. ej. emcacademy.pe (separados por coma)
  EMAIL_DOMAIN            = ''   # p. ej. emcacademy.pe (correo con Azure Communication Services)
  EMAIL_SENDER            = 'notificaciones'
  EMAIL_DOMAIN_LINKED     = 'false'  # true cuando Azure muestre el dominio verificado
}
$missing = @($defaults.Keys | Where-Object { -not $s.ContainsKey($_) })
if ($missing.Count) {
  $add = @()
  if (-not (Test-Path $secretsFile)) { $add += '# Secretos de Azure para EMC Academy - NO subir a git' }
  foreach ($k in $missing) { $add += "$k=$($defaults[$k])" }
  [System.IO.File]::AppendAllText($secretsFile, (($add -join "`r`n") + "`r`n"), (New-Object System.Text.UTF8Encoding $false))
  Write-Host "Agregado a ${secretsFile}: $($missing -join ', ')" -ForegroundColor Yellow
  $s = Read-EnvFile $secretsFile
}
$ExpectedUser = $s['AZURE_EXPECTED_USER']
$SubscriptionId = $s['AZURE_SUBSCRIPTION_ID']
if (-not $ExpectedUser -or -not $SubscriptionId) {
  throw "Completa AZURE_EXPECTED_USER, AZURE_SUBSCRIPTION_ID (y BUDGET_EMAIL) en $secretsFile y vuelve a ejecutar."
}

# ---------- 2. Cuenta correcta (NUNCA la de San Fernando) ----------
$account = Invoke-Az account show -o json | ConvertFrom-Json
$user = $account.user.name
if ($user -match 'san-fernando') { throw "Cuenta activa $user es de San Fernando: NO se usa en EMC Academy. Ejecuta az login con $ExpectedUser." }
if ($user -ne $ExpectedUser) { throw "Cuenta activa '$user'; se esperaba '$ExpectedUser'. Ejecuta: az login" }
if ($account.id -ne $SubscriptionId) { throw "Suscripción activa $($account.id); ejecuta: az account set --subscription $SubscriptionId" }
Write-Host "Cuenta: $user | Suscripción: $($account.name) ($($account.id))" -ForegroundColor Cyan

# Extensiones de az (containerapp) sin preguntar.
Invoke-Az config set extension.use_dynamic_install=yes_without_prompt -o none 2>$null

# ---------- 3. Infraestructura ----------
Invoke-Az group create --name $ResourceGroup --location $Location --tags project=emc-academy -o none

function Deploy-Infra([string]$image) {
  $params = @{
    '$schema'      = 'https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#'
    contentVersion = '1.0.0.0'
    parameters     = @{
      location              = @{ value = $Location }
      postgresAdminPassword = @{ value = $s['POSTGRES_ADMIN_PASSWORD'] }
      postgresAppPassword   = @{ value = "$($s['POSTGRES_APP_PASSWORD'])" }
      jwtAccessSecret       = @{ value = $s['JWT_ACCESS_SECRET'] }
      googleClientId        = @{ value = "$($s['GOOGLE_CLIENT_ID'])" }
      googleClientSecret    = @{ value = "$($s['GOOGLE_CLIENT_SECRET'])" }
      microsoftClientId     = @{ value = "$($s['MICROSOFT_CLIENT_ID'])" }
      microsoftClientSecret = @{ value = "$($s['MICROSOFT_CLIENT_SECRET'])" }
      microsoftTenant       = @{ value = "$($s['MICROSOFT_TENANT'])" }
      apiImage              = @{ value = $image }
      apiMinReplicas        = @{ value = $MinReplicas }
      budgetEmail           = @{ value = "$($s['BUDGET_EMAIL'])" }
      customDomain          = @{ value = "$($s['CUSTOM_DOMAIN'])" }
      redirectHosts         = @{ value = @("$($s['REDIRECT_HOSTS'])" -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
      customDomainBindings  = @{ value = @(Get-CurrentBindings) }
      emailDomain           = @{ value = "$($s['EMAIL_DOMAIN'])" }
      emailSender           = @{ value = "$($s['EMAIL_SENDER'])" }
      emailDomainLinked     = @{ value = ("$($s['EMAIL_DOMAIN_LINKED'])" -eq 'true') }
    }
  }
  # Archivo temporal fuera del repo: los secretos no pasan por la línea de comandos.
  $tmp = Join-Path ([System.IO.Path]::GetTempPath()) "emc-params-$([guid]::NewGuid()).json"
  try {
    [System.IO.File]::WriteAllText($tmp, ($params | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding $false))
    $out = Invoke-Az deployment group create --resource-group $ResourceGroup --name emc-main `
      --template-file (Join-Path $PSScriptRoot 'main.bicep') --parameters "@$tmp" --query properties.outputs -o json
    return ($out | ConvertFrom-Json)
  } finally { Remove-Item $tmp -ErrorAction SilentlyContinue }
}

# Dominios propios ya asociados (con su certificado): se conservan en cada despliegue.
function Get-CurrentBindings {
  $exists = & az resource list -g $ResourceGroup --resource-type Microsoft.App/containerApps --query "[?name=='emcacad-api'] | length(@)" -o tsv 2>$null
  if ("$exists" -ne '1') { return @() }
  $json = Invoke-Az containerapp show -g $ResourceGroup -n emcacad-api --query 'properties.configuration.ingress.customDomains' -o json
  $list = "$json" | ConvertFrom-Json
  if (-not $list) { return @() }
  return @($list | ForEach-Object { @{ name = $_.name; certificateId = $_.certificateId; bindingType = $_.bindingType } })
}

function Get-CurrentImage {
  # La primera vez la Container App no existe: se consulta en silencio.
  $exists = & az resource list -g $ResourceGroup --resource-type Microsoft.App/containerApps --query "[?name=='emcacad-api'] | length(@)" -o tsv 2>$null
  if ("$exists" -ne '1') { return '' }
  return (Invoke-Az containerapp show -g $ResourceGroup -n emcacad-api --query 'properties.template.containers[0].image' -o tsv)
}

$current = Get-CurrentImage
if ($current -like '*quickstart*') { $current = '' }

if ($Only -in 'all', 'infra') {
  Write-Host 'Desplegando infraestructura (la primera vez tarda ~10 min)...' -ForegroundColor Cyan
  $out = Deploy-Infra $current
} else {
  $out = (Invoke-Az deployment group show -g $ResourceGroup -n emc-main --query properties.outputs -o json) | ConvertFrom-Json
}

# ---------- 4. Imagen de la API (la construye GitHub Actions: .github/workflows/build-api.yml) ----------
if ($Only -in 'all', 'api') {
  if (-not $ImageTag) {
    Push-Location $root
    try { $ImageTag = 'sha-' + (git rev-parse --short=7 HEAD).Trim() } finally { Pop-Location }
  }
  $repo = 'anderson2132/emc-academy-api'
  $image = "ghcr.io/${repo}:$ImageTag"
  # Comprueba que la imagen exista y sea pública (sin credenciales, como la descargará Azure).
  try {
    $tok = (Invoke-RestMethod "https://ghcr.io/token?scope=repository:${repo}:pull" -UseBasicParsing).token
    Invoke-WebRequest "https://ghcr.io/v2/$repo/manifests/$ImageTag" -Method Head -UseBasicParsing -Headers @{
      Authorization = "Bearer $tok"
      Accept = 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json'
    } | Out-Null
  } catch {
    throw "La imagen $image no existe o no es pública. Revisa que el workflow build-api haya terminado (gh run list --workflow build-api) y que el paquete emc-academy-api sea Public en GitHub."
  }
  Write-Host "Desplegando $image..." -ForegroundColor Cyan
  $out = Deploy-Infra $image
}

# ---------- Correo: registros DNS pendientes ----------
if ($s['EMAIL_DOMAIN'] -and "$($s['EMAIL_DOMAIN_LINKED'])" -ne 'true') {
  $url = "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Communication/emailServices/emcacad-email/domains/$($s['EMAIL_DOMAIN'])?api-version=2023-04-01"
  $d = Invoke-Az rest --method get --url $url --query properties -o json | ConvertFrom-Json
  Write-Host ''
  Write-Host "Correo: agrega en GoDaddy estos registros para $($s['EMAIL_DOMAIN']) (luego EMAIL_DOMAIN_LINKED=true):" -ForegroundColor Yellow
  foreach ($k in 'Domain', 'SPF', 'DKIM', 'DKIM2') {
    $r = $d.verificationRecords.$k
    $st = $d.verificationStates.$k.status
    if ($r) { Write-Host ("  {0,-6} {1,-5} {2,-40} {3}   [{4}]" -f $k, $r.type, $r.name, $r.value, $st) }
  }
}

# ---------- 5. Dashboard de costos (portal de Azure) ----------
if ($Only -in 'all', 'dashboard') {
  Write-Host 'Desplegando el dashboard de costos...' -ForegroundColor Cyan
  $dash = Invoke-Az deployment group create -g $ResourceGroup -n emc-dashboard --template-file (Join-Path $PSScriptRoot 'dashboard.bicep') --query properties.outputs.dashboardUrl.value -o tsv
  Write-Host "Dashboard de costos   : $dash" -ForegroundColor Green
  if ($Only -eq 'dashboard') { return }
}

Write-Host ''
Write-Host "Portal + campus + API : $($out.apiUrl.value)" -ForegroundColor Green
Write-Host "Archivos (Blob)       : $($out.storageAccountName.value)" -ForegroundColor Green
Write-Host "PostgreSQL            : $($out.postgresHost.value) / $($out.databaseName.value)" -ForegroundColor Green
