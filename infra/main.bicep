// =========================================================
// EMC Academy — Infraestructura en Azure (ámbito: grupo de recursos)
//
//   Container App ................ API NestJS + portal + campus (mismo origen → cookie de 1.ª parte)
//   Storage Account .............. grabaciones y materiales (privado, SAS desde la API)
//   Imagen ....................... GitHub Container Registry (ghcr.io), construida por GitHub Actions
//                                  (Azure for Students no permite ACR Tasks)
//   PostgreSQL Flexible (B1ms) ... base de datos
//   Log Analytics ................ logs de la API
//
// Los secretos (BD, JWT, Google, Microsoft) se guardan como secretos de la
// Container App: nunca en el repo. Ver infra/README.md.
// =========================================================

targetScope = 'resourceGroup'

// Azure for Students (ESAN) solo permite: westus, canadacentral, northcentralus, brazilsouth, chilecentral.
// Static Web Apps no existe en ninguna de ellas: el portal lo sirve la Container App.
@description('Región de los recursos.')
@allowed(['northcentralus', 'westus', 'canadacentral', 'brazilsouth', 'chilecentral'])
param location string = 'northcentralus'

@description('Prefijo de nombres (minúsculas, sin guiones).')
@minLength(3)
@maxLength(10)
param prefix string = 'emcacad'

@description('Versión de PostgreSQL (18 disponible en northcentralus, verificado 2026-12-06).')
param postgresVersion string = '18'

@description('Usuario administrador de PostgreSQL.')
param postgresAdminLogin string = 'emcadmin'

@description('Contraseña del administrador de PostgreSQL (solo letras y números para no romper la URL).')
@secure()
param postgresAdminPassword string

@description('Usuario de PostgreSQL de la app: solo lee y escribe datos (sin DDL). Lo crea el arranque de la API.')
param postgresAppLogin string = 'emc_app'

@description('Contraseña del usuario de la app (solo letras y números). Vacía = la app usa el administrador (no recomendado).')
@secure()
param postgresAppPassword string = ''

@description('Secreto JWT de la API (64+ caracteres aleatorios).')
@secure()
param jwtAccessSecret string

@secure()
param googleClientId string = ''
@secure()
param googleClientSecret string = ''
@secure()
param microsoftClientId string = ''
@secure()
param microsoftClientSecret string = ''
param microsoftTenant string = 'common'

@description('Imagen pública de la API (p. ej. ghcr.io/anderson2132/emc-academy-api:sha-abc1234). Vacío = imagen de ejemplo.')
param apiImage string = ''

@description('Réplicas mínimas: 0 = escala a cero (barato, arranque en frío); 1 = siempre encendida.')
@minValue(0)
@maxValue(1)
param apiMinReplicas int = 0

@description('Horario en que la API queda encendida aunque no haya visitas (sin arranque en frío). Vacío = se apaga sin tráfico todo el día.')
param apiWarmStart string = '0 7 * * *'
param apiWarmEnd string = '0 23 * * *'
param apiWarmTimezone string = 'America/Lima'

@description('Dirección principal propia (p. ej. www.emcacademy.pe). Vacío = la de la Container App.')
param customDomain string = ''

@description('Hosts que redirigen a customDomain (p. ej. emcacademy.pe). El host *.azurecontainerapps.io se agrega solo.')
param redirectHosts array = []

@description('Dominios ya asociados a la Container App con su certificado ({name, certificateId, bindingType}). deploy.ps1 los conserva.')
param customDomainBindings array = []

@description('Dominio desde el que se envían los correos (Azure Communication Services). Vacío = sin correo real.')
param emailDomain string = ''

@description('Usuario remitente: <emailSender>@<emailDomain>.')
param emailSender string = 'notificaciones'

@description('true cuando el dominio de correo ya está VERIFICADO en Azure (registros DNS en GoDaddy). Antes no se puede vincular.')
param emailDomainLinked bool = false

@description('Tope de archivos nuevos por mes (GB). Lo hace cumplir la API al subir.')
param storageMonthlyQuotaGb int = 5

@description('Correo para alertas de presupuesto. Vacío = sin presupuesto.')
param budgetEmail string = ''

@description('Presupuesto mensual (USD) del grupo de recursos.')
param budgetAmount int = 15

@description('Primer día del mes de inicio del presupuesto (yyyy-MM-01).')
param budgetStartDate string = '2026-12-01'

param tags object = {
  project: 'emc-academy'
}

var suffix = uniqueString(resourceGroup().id)
var pgName = '${prefix}-pg-${take(suffix, 6)}'
var dbName = 'emcacademy'
var appName = '${prefix}-api'
var usePlaceholder = empty(apiImage)
var image = usePlaceholder ? 'mcr.microsoft.com/k8se/quickstart:latest' : apiImage
var targetPort = usePlaceholder ? 80 : 3000

// ---------- Logs ----------
resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${prefix}-logs'
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    workspaceCapping: { dailyQuotaGb: 1 } // tope de costo
  }
}

// Identidad de la API (acceso a Blob Storage sin claves).
resource apiIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${prefix}-api-id'
  location: location
  tags: tags
}

// ---------- Archivos: grabaciones y materiales (privado, acceso solo vía API con SAS) ----------
resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: '${prefix}st${take(suffix, 8)}'
  location: location
  tags: tags
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false // solo identidad (SAS de delegación de usuario)
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    deleteRetentionPolicy: { enabled: true, days: 7 } // recuperar borrados por error
    cors: {
      corsRules: [
        {
          allowedOrigins: union(['https://${appName}.${env.properties.defaultDomain}'], empty(customDomain) ? [] : ['https://${customDomain}'])
          allowedMethods: ['GET', 'HEAD', 'PUT']
          allowedHeaders: ['*']
          exposedHeaders: ['Content-Length', 'Content-Range', 'Accept-Ranges']
          maxAgeInSeconds: 3600
        }
      ]
    }
  }
}

resource containerRecordings 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'grabaciones'
  properties: { publicAccess: 'None' }
}

resource containerMaterials 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'materiales'
  properties: { publicAccess: 'None' }
}

// Grabaciones pasan a Cool a los 60 días (curso de 8 semanas ya terminado). El borrado
// al vencer los 6 meses post-curso lo decide la API, no una regla fija.
resource lifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    policy: {
      rules: [
        {
          name: 'grabaciones-a-cool'
          enabled: true
          type: 'Lifecycle'
          definition: {
            filters: { blobTypes: ['blockBlob'], prefixMatch: ['grabaciones/'] }
            actions: { baseBlob: { tierToCool: { daysAfterModificationGreaterThan: 60 } } }
          }
        }
      ]
    }
  }
}

// La API lee/escribe blobs y firma SAS de delegación con su identidad.
var blobContributorRoleId = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'ba92f5b4-2d11-453d-a403-e96b0029c9fe')
resource apiBlobAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, apiIdentity.id, blobContributorRoleId)
  scope: storage
  properties: {
    principalId: apiIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: blobContributorRoleId
  }
}

// ---------- Correo (Azure Communication Services Email) ----------
// 1.ª vez: se crea el dominio y se publican en GoDaddy los registros que Azure indica
// (verificación, SPF, DKIM y DKIM2). Cuando estén verificados, emailDomainLinked=true
// vincula el dominio y la API empieza a enviar desde <emailSender>@<emailDomain>.
var useEmail = !empty(emailDomain)

resource emailService 'Microsoft.Communication/emailServices@2023-04-01' = if (useEmail) {
  name: '${prefix}-email'
  location: 'global'
  tags: tags
  properties: { dataLocation: 'United States' }
}

resource emailDomainRes 'Microsoft.Communication/emailServices/domains@2023-04-01' = if (useEmail) {
  parent: emailService
  name: useEmail ? emailDomain : 'none'
  location: 'global'
  tags: tags
  properties: {
    domainManagement: 'CustomerManaged'
    userEngagementTracking: 'Disabled'
  }
}

resource emailSenderRes 'Microsoft.Communication/emailServices/domains/senderUsernames@2023-04-01' = if (useEmail) {
  parent: emailDomainRes
  name: emailSender
  properties: {
    username: emailSender
    displayName: 'EMC Academy'
  }
}

resource acs 'Microsoft.Communication/communicationServices@2023-04-01' = if (useEmail) {
  name: '${prefix}-acs'
  location: 'global'
  tags: tags
  properties: {
    dataLocation: 'United States'
    linkedDomains: emailDomainLinked ? [ emailDomainRes.id ] : []
  }
}

var mailEnabled = useEmail && emailDomainLinked
var mailFrom = mailEnabled ? '${emailSender}@${emailDomain}' : ''

// ---------- Base de datos ----------
resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: pgName
  location: location
  tags: tags
  sku: { name: 'Standard_B1ms', tier: 'Burstable' }
  properties: {
    version: postgresVersion
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
    storage: { storageSizeGB: 32, autoGrow: 'Disabled' }
    backup: { backupRetentionDays: 7, geoRedundantBackup: 'Disabled' }
    highAvailability: { mode: 'Disabled' }
    network: { publicNetworkAccess: 'Enabled' }
    authConfig: { activeDirectoryAuth: 'Disabled', passwordAuth: 'Enabled' }
  }
}

resource pgDb 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-08-01' = {
  parent: pg
  name: dbName
  properties: { charset: 'UTF8', collation: 'en_US.utf8' }
}

// 0.0.0.0 = solo servicios de Azure (la Container App). TLS obligatorio por defecto.
resource pgAllowAzure 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2024-08-01' = {
  parent: pg
  name: 'AllowAzureServices'
  properties: { startIpAddress: '0.0.0.0', endIpAddress: '0.0.0.0' }
}

// Dueño del esquema: solo para migraciones al arrancar (scripts/start.mjs la quita del entorno de la app).
var migrateDatabaseUrl = 'postgresql://${postgresAdminLogin}:${postgresAdminPassword}@${pg.properties.fullyQualifiedDomainName}:5432/${dbName}?sslmode=verify-full'
var useAppRole = !empty(postgresAppPassword)
var databaseUrl = useAppRole
  ? 'postgresql://${postgresAppLogin}:${postgresAppPassword}@${pg.properties.fullyQualifiedDomainName}:5432/${dbName}?sslmode=verify-full'
  : migrateDatabaseUrl

// ---------- API + campus ----------
// Modo WorkloadProfiles (perfil Consumption: pago por uso y escala a cero). El modo "Express",
// que Azure aplica por defecto, NO admite dominios propios. El modo no se puede cambiar después.
resource env 'Microsoft.App/managedEnvironments@2026-07-01' = {
  name: '${prefix}-env'
  location: location
  tags: tags
  properties: {
    environmentMode: 'WorkloadProfiles'
    workloadProfiles: [
      { name: 'Consumption', workloadProfileType: 'Consumption' }
    ]
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
  }
}

var defaultHost = '${appName}.${env.properties.defaultDomain}'
var apiOrigin = 'https://${defaultHost}'
var publicOrigin = empty(customDomain) ? apiOrigin : 'https://${customDomain}'
var frontendUrl = publicOrigin
var allRedirectHosts = empty(customDomain) ? [] : concat(redirectHosts, [defaultHost])

var oidcSecrets = concat(
  empty(googleClientId) ? [] : [
    { name: 'google-client-id', value: googleClientId }
    { name: 'google-client-secret', value: googleClientSecret }
  ],
  empty(microsoftClientId) ? [] : [
    { name: 'microsoft-client-id', value: microsoftClientId }
    { name: 'microsoft-client-secret', value: microsoftClientSecret }
  ])

var oidcEnv = concat(
  empty(googleClientId) ? [] : [
    { name: 'GOOGLE_CLIENT_ID', secretRef: 'google-client-id' }
    { name: 'GOOGLE_CLIENT_SECRET', secretRef: 'google-client-secret' }
  ],
  empty(microsoftClientId) ? [] : [
    { name: 'MICROSOFT_CLIENT_ID', secretRef: 'microsoft-client-id' }
    { name: 'MICROSOFT_CLIENT_SECRET', secretRef: 'microsoft-client-secret' }
  ])

resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: appName
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${apiIdentity.id}': {} }
  }
  dependsOn: [apiBlobAccess, pgDb, pgAllowAzure]
  properties: {
    managedEnvironmentId: env.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: targetPort
        transport: 'auto'
        allowInsecure: false
        customDomains: customDomainBindings
      }
      secrets: concat([
        { name: 'database-url', value: databaseUrl }
        { name: 'migrate-database-url', value: migrateDatabaseUrl }
        { name: 'jwt-access-secret', value: jwtAccessSecret }
      ], oidcSecrets, mailEnabled ? [
        { name: 'acs-connection', value: acs!.listKeys().primaryConnectionString }
      ] : [])
    }
    template: {
      containers: [
        {
          name: 'api'
          image: image
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: concat([
            { name: 'NODE_ENV', value: 'production' }
            { name: 'PORT', value: '3000' }
            { name: 'DATABASE_URL', secretRef: 'database-url' }
            { name: 'MIGRATE_DATABASE_URL', secretRef: 'migrate-database-url' }
            { name: 'JWT_ACCESS_SECRET', secretRef: 'jwt-access-secret' }
            { name: 'FRONTEND_URL', value: frontendUrl }
            { name: 'CORS_ORIGINS', value: frontendUrl }
            { name: 'API_PUBLIC_URL', value: publicOrigin }
            { name: 'CANONICAL_HOST', value: customDomain }
            { name: 'REDIRECT_HOSTS', value: join(allRedirectHosts, ',') }
            { name: 'MAIL_FROM', value: mailFrom }
            { name: 'COOKIE_SAMESITE', value: 'lax' }
            { name: 'MICROSOFT_TENANT', value: microsoftTenant }
            { name: 'AZURE_STORAGE_ACCOUNT', value: storage.name }
            { name: 'AZURE_CLIENT_ID', value: apiIdentity.properties.clientId }
            { name: 'STORAGE_MONTHLY_QUOTA_GB', value: string(storageMonthlyQuotaGb) }
          ], oidcEnv, mailEnabled ? [ { name: 'ACS_CONNECTION_STRING', secretRef: 'acs-connection' } ] : [])
          probes: usePlaceholder ? [] : [
            {
              type: 'Liveness'
              httpGet: { path: '/health', port: 3000 }
              initialDelaySeconds: 20
              periodSeconds: 30
            }
            {
              type: 'Startup'
              httpGet: { path: '/health', port: 3000 }
              initialDelaySeconds: 5
              periodSeconds: 10
              failureThreshold: 30 // da tiempo a `prisma migrate deploy`
            }
          ]
        }
      ]
      scale: {
        minReplicas: apiMinReplicas
        maxReplicas: 1 // una sola réplica: el rate limit (Throttler) vive en memoria
        rules: concat([
          { name: 'http', http: { metadata: { concurrentRequests: '50' } } }
        ], empty(apiWarmStart) ? [] : [
          // Encendida de 7:00 a 23:00 (Lima): ~US$6/mes en reposo; de madrugada vuelve a 0.
          { name: 'horario-lima', custom: { type: 'cron', metadata: { timezone: apiWarmTimezone, start: apiWarmStart, end: apiWarmEnd, desiredReplicas: '1' } } }
        ])
      }
    }
  }
}

// ---------- Alerta de presupuesto (crédito de estudiante: al agotarse, Azure detiene todo) ----------
resource budget 'Microsoft.Consumption/budgets@2023-11-01' = if (!empty(budgetEmail)) {
  name: '${prefix}-presupuesto'
  properties: {
    category: 'Cost'
    amount: budgetAmount
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStartDate }
    notifications: {
      real50: { enabled: true, operator: 'GreaterThan', threshold: 50, thresholdType: 'Actual', contactEmails: [budgetEmail] }
      real90: { enabled: true, operator: 'GreaterThan', threshold: 90, thresholdType: 'Actual', contactEmails: [budgetEmail] }
      previsto100: { enabled: true, operator: 'GreaterThan', threshold: 100, thresholdType: 'Forecasted', contactEmails: [budgetEmail] }
    }
  }
}

// ---------- Alertas de disponibilidad (correo al mismo destinatario del presupuesto) ----------
// Caso real (2026-12-09): el arranque fallaba en bucle y nadie se enteró en horas.
resource alertGroup 'Microsoft.Insights/actionGroups@2023-01-01' = if (!empty(budgetEmail)) {
  name: '${prefix}-alertas'
  location: 'global'
  properties: {
    groupShortName: 'emcalertas'
    enabled: true
    emailReceivers: [ { name: 'admin', emailAddress: budgetEmail, useCommonAlertSchema: true } ]
  }
}

// La API se reinicia en bucle (no logra arrancar).
resource alertRestarts 'Microsoft.Insights/metricAlerts@2018-03-01' = if (!empty(budgetEmail)) {
  name: '${prefix}-alerta-reinicios'
  location: 'global'
  properties: {
    description: 'EMC Academy: la API se está reiniciando (más de 3 reinicios). La página puede estar caída.'
    severity: 1
    enabled: true
    scopes: [ api.id ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    autoMitigate: true
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [ { criterionType: 'StaticThresholdCriterion', name: 'reinicios', metricName: 'RestartCount', metricNamespace: 'Microsoft.App/containerApps', operator: 'GreaterThan', threshold: 3, timeAggregation: 'Maximum' } ]
    }
    actions: [ { actionGroupId: alertGroup.id } ]
  }
}

// La API responde errores del servidor (5xx) de forma sostenida.
resource alert5xx 'Microsoft.Insights/metricAlerts@2018-03-01' = if (!empty(budgetEmail)) {
  name: '${prefix}-alerta-errores-5xx'
  location: 'global'
  properties: {
    description: 'EMC Academy: más de 10 respuestas 5xx en 15 minutos.'
    severity: 2
    enabled: true
    scopes: [ api.id ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    autoMitigate: true
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [ {
        criterionType: 'StaticThresholdCriterion', name: 'errores5xx', metricName: 'Requests', metricNamespace: 'Microsoft.App/containerApps'
        operator: 'GreaterThan', threshold: 10, timeAggregation: 'Total'
        dimensions: [ { name: 'statusCodeCategory', operator: 'Include', values: [ '5xx' ] } ]
      } ]
    }
    actions: [ { actionGroupId: alertGroup.id } ]
  }
}

output storageAccountName string = storage.name
output emailFrom string = mailFrom
output apiUrl string = publicOrigin
output defaultUrl string = apiOrigin
output apiName string = api.name
output postgresHost string = pg.properties.fullyQualifiedDomainName
output postgresName string = pg.name
output databaseName string = dbName
