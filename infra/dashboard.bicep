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
        parts: parts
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
