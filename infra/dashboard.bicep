// =========================================================
// EMC Academy — Dashboard de costos en el portal de Azure (datos en vivo de Cost Management)
//
//   az deployment group create -g rg-emc-academy -n emc-dashboard --template-file infra/dashboard.bicep
//   (o: infra\deploy.ps1 -Only dashboard)
//
// Portal: Dashboards → "EMC Academy · Costos". Los costos aparecen con 8–24 h de retraso.
// =========================================================

targetScope = 'resourceGroup'

param location string = resourceGroup().location
param prefix string = 'emcacad'

@description('Presupuesto mensual en USD (el mismo de main.bicep) para el texto del tablero.')
param budgetAmount int = 15

@description('Moneda de las gráficas de costo.')
param currency string = 'USD'

var rgScope = resourceGroup().id
var rgScopeNoSlash = substring(rgScope, 1)
var rgName = resourceGroup().name
var budgetId = '${rgScope}/providers/Microsoft.Consumption/budgets/${prefix}-presupuesto'
var portal = 'https://portal.azure.com/#@/resource'

// Vista de Cost analysis reutilizable: cada panel cambia rango, granularidad, agrupación y gráfico.
func costView(displayName string, dateRange string, granularity string, chart string, accumulated bool, groupBy string, scope string, budget string, cur string) object => {
  currency: cur
  dateRange: dateRange
  query: {
    type: 'ActualCost'
    dataSet: {
      granularity: granularity
      aggregation: {
        totalCost: { name: 'Cost', function: 'Sum' }
        totalCostUSD: { name: 'CostUSD', function: 'Sum' }
      }
      grouping: empty(groupBy) ? [] : [ { type: 'Dimension', name: groupBy } ]
      sorting: [ { direction: 'ascending', name: 'UsageDate' } ]
    }
    timeframe: 'None'
  }
  chart: chart
  accumulated: accumulated ? 'true' : 'false'
  pivots: [
    { type: 'Dimension', name: 'ServiceName' }
    { type: 'Dimension', name: 'ResourceId' }
    { type: 'Dimension', name: 'Meter' }
  ]
  scope: scope
  kpis: [
    { type: 'Budget', id: budget, enabled: true, extendedProperties: { name: last(split(budget, '/')) } }
    { type: 'Forecast', enabled: true }
  ]
  displayName: displayName
}

func costPart(x int, y int, colSpan int, rowSpan int, scope string, scopeName string, view object) object => {
  position: { x: x, y: y, colSpan: colSpan, rowSpan: rowSpan }
  metadata: {
    type: 'Extension/Microsoft_Azure_CostManagement/PartType/CostAnalysisPinPart'
    inputs: [
      { name: 'scope', value: scope }
      { name: 'scopeName', value: scopeName }
      { name: 'view', value: view, isOptional: true }
      { name: 'externalState', isOptional: true }
    ]
    deepLink: '#blade/Microsoft_Azure_CostManagement/Menu/costanalysis'
  }
}

func markdownPart(x int, y int, colSpan int, rowSpan int, title string, content string) object => {
  position: { x: x, y: y, colSpan: colSpan, rowSpan: rowSpan }
  metadata: {
    type: 'Extension/HubsExtension/PartType/MarkdownPart'
    inputs: []
    settings: {
      content: {
        settings: {
          content: content
          title: title
          subtitle: ''
          markdownSource: 1
        }
      }
    }
  }
}

var guide = join([
  '**Presupuesto:** US$ ${budgetAmount} al mes, con alertas al 50 % y 90 % del gasto real y al 100 % del previsto.'
  ''
  '**Crédito:** Azure for Students (~US$ 100 al año). Si se agota, Azure detiene los recursos.'
  ''
  '**Retraso:** Cost Management publica los consumos con 8 a 24 horas de demora.'
  ''
  '| Recurso | Qué cobra |'
  '|---|---|'
  '| PostgreSQL B1ms | cómputo por hora + disco 32 GB (mayor costo fijo) |'
  '| Container App | vCPU/memoria solo mientras atiende (escala a cero) |'
  '| Storage Blob | GB guardados + descargas (> 100 GB/mes) |'
  '| Log Analytics | GB ingeridos (tope 1 GB/día) |'
  ''
  '[Análisis de costos](https://portal.azure.com/#blade/Microsoft_Azure_CostManagement/Menu/costanalysis) · [Presupuestos](https://portal.azure.com/#blade/Microsoft_Azure_CostManagement/Menu/budgets) · [Grupo de recursos](${portal}${rgScope}/overview) · [Créditos de la suscripción](https://www.microsoftazuresponsorships.com/balance)'
], '\n')

// ---------- Estado y consumo (Azure Monitor) ----------
var suffix = uniqueString(resourceGroup().id)
var appId = resourceId('Microsoft.App/containerApps', '${prefix}-api')
var pgId = resourceId('Microsoft.DBforPostgreSQL/flexibleServers', '${prefix}-pg-${take(suffix, 6)}')
var stId = resourceId('Microsoft.Storage/storageAccounts', '${prefix}st${take(suffix, 8)}')
var appNs = 'microsoft.app/containerapps'
var pgNs = 'microsoft.dbforpostgresql/flexibleservers'
var stNs = 'microsoft.storage/storageaccounts'

// aggregationType de Azure Monitor: 1 Sum · 2 Min · 3 Max · 4 Average · 7 Count
func metric(resId string, ns string, name string, agg int, label string) object => {
  resourceMetadata: { id: resId }
  name: name
  aggregationType: agg
  namespace: ns
  metricVisualization: { displayName: label }
}

// chartType: 1 barras · 2 líneas · 3 área
func metricPart(x int, y int, colSpan int, rowSpan int, title string, metrics array, chartType int, splitBy string) object => {
  position: { x: x, y: y, colSpan: colSpan, rowSpan: rowSpan }
  metadata: {
    type: 'Extension/HubsExtension/PartType/MonitorChartPart'
    inputs: [
      { name: 'options', isOptional: true }
      { name: 'sharedTimeRange', isOptional: true }
    ]
    settings: {
      content: {
        options: {
          chart: union({
            metrics: metrics
            title: title
            titleKind: 2
            visualization: {
              chartType: chartType
              legendVisualization: { isVisible: true, position: 2, hideSubtitle: false }
              axisVisualization: {
                x: { isVisible: true, axisType: 2 }
                y: { isVisible: true, axisType: 1 }
              }
              disablePinning: true
            }
            timespan: { relative: { duration: 86400000 } }
          }, empty(splitBy) ? {} : { grouping: { dimension: splitBy, sort: 2, top: 10 } })
        }
      }
    }
  }
}

var statusGuide = join([
  '**Cómo leer esta sección** (últimas 24 h; cambia el rango arriba del tablero):'
  ''
  '- **App:** `Réplicas` en 0 es normal sin visitas (escala a cero). Errores 5xx o reinicios > 0 merecen revisar los logs.'
  '- **PostgreSQL:** `Base disponible` debe estar en 1. CPU o memoria sostenidas > 80 % indican que B1ms se queda corto.'
  '- **Storage:** el espacio crece con grabaciones y materiales (tope 5 GB nuevos/mes). Las descargas > 100 GB/mes se cobran.'
  ''
  '[Logs de la app](${portal}${appId}/logstream) · [Métricas de la base](${portal}${pgId}/metrics) · [Estado de los recursos](https://portal.azure.com/#view/Microsoft_Azure_Health/AzureHealthBrowseBlade/~/resourceHealth)'
], '\n')

var statusParts = [
  markdownPart(0, 15, 6, 4, 'Estado y consumo de los servicios', statusGuide)
  {
    position: { x: 6, y: 15, colSpan: 12, rowSpan: 4 }
    metadata: {
      type: 'Extension/HubsExtension/PartType/ResourceGroupMapPinnedPart'
      inputs: [ { name: 'resourceGroup', isOptional: true }, { name: 'id', value: resourceGroup().id, isOptional: true } ]
    }
  }
  // App (portal + campus + API)
  metricPart(0, 19, 6, 4, 'App · peticiones por código HTTP', [ metric(appId, appNs, 'Requests', 1, 'Peticiones') ], 1, 'statusCodeCategory')
  metricPart(6, 19, 6, 4, 'App · réplicas activas y reinicios', [ metric(appId, appNs, 'Replicas', 3, 'Réplicas'), metric(appId, appNs, 'RestartCount', 3, 'Reinicios') ], 2, '')
  metricPart(12, 19, 6, 4, 'App · CPU y memoria', [ metric(appId, appNs, 'UsageNanoCores', 4, 'CPU (nanocores)'), metric(appId, appNs, 'WorkingSetBytes', 4, 'Memoria (bytes)') ], 2, '')
  // PostgreSQL
  metricPart(0, 23, 6, 4, 'PostgreSQL · disponibilidad', [ metric(pgId, pgNs, 'is_db_alive', 2, 'Base disponible (1 = sí)') ], 2, '')
  metricPart(6, 23, 6, 4, 'PostgreSQL · CPU y memoria (%)', [ metric(pgId, pgNs, 'cpu_percent', 4, 'CPU %'), metric(pgId, pgNs, 'memory_percent', 4, 'Memoria %') ], 2, '')
  metricPart(12, 23, 6, 4, 'PostgreSQL · disco (%) y conexiones', [ metric(pgId, pgNs, 'storage_percent', 3, 'Disco %'), metric(pgId, pgNs, 'active_connections', 3, 'Conexiones') ], 2, '')
  // Storage
  metricPart(0, 27, 6, 4, 'Storage · disponibilidad (%)', [ metric(stId, stNs, 'Availability', 4, 'Disponibilidad %') ], 2, '')
  metricPart(6, 27, 6, 4, 'Storage · espacio usado', [ metric(stId, stNs, 'UsedCapacity', 4, 'Espacio usado (bytes)') ], 3, '')
  metricPart(12, 27, 6, 4, 'Storage · transacciones y descargas', [ metric(stId, stNs, 'Transactions', 1, 'Transacciones'), metric(stId, stNs, 'Egress', 1, 'Descargas (bytes)') ], 1, '')
]

var parts = [
  markdownPart(0, 0, 6, 5, 'EMC Academy · Costos', guide)
  costPart(6, 0, 12, 5, rgScope, rgName, costView('Acumulado del mes vs. presupuesto', 'CurrentMonth', 'Daily', 'Area', true, '', rgScopeNoSlash, budgetId, currency))
  costPart(0, 5, 9, 5, rgScope, rgName, costView('Costo diario por servicio (30 días)', 'Last30Days', 'Daily', 'StackedColumn', false, 'ServiceName', rgScopeNoSlash, budgetId, currency))
  costPart(9, 5, 9, 5, rgScope, rgName, costView('Costo diario por recurso (30 días)', 'Last30Days', 'Daily', 'StackedColumn', false, 'ResourceId', rgScopeNoSlash, budgetId, currency))
  costPart(0, 10, 6, 5, rgScope, rgName, costView('Mes actual por servicio', 'CurrentMonth', 'None', 'Pie', false, 'ServiceName', rgScopeNoSlash, budgetId, currency))
  costPart(6, 10, 6, 5, rgScope, rgName, costView('Mes actual por recurso', 'CurrentMonth', 'None', 'Table', false, 'ResourceId', rgScopeNoSlash, budgetId, currency))
  costPart(12, 10, 6, 5, rgScope, rgName, costView('Mes actual por medidor', 'CurrentMonth', 'None', 'Table', false, 'Meter', rgScopeNoSlash, budgetId, currency))
]

resource dashboard 'Microsoft.Portal/dashboards@2020-09-01-preview' = {
  name: '${prefix}-costos'
  location: location
  tags: {
    project: 'emc-academy'
    'hidden-title': 'EMC Academy · Costos'
  }
  properties: {
    lenses: [
      {
        order: 0
        parts: concat(parts, statusParts)
      }
    ]
    metadata: {
      model: {
        timeRange: {
          value: { relative: { duration: 24, timeUnit: 1 } }
          type: 'MsPortalFx.Composition.Configuration.ValueTypes.TimeRange'
        }
      }
    }
  }
}

output dashboardUrl string = 'https://portal.azure.com/#@/dashboard/arm${dashboard.id}'
