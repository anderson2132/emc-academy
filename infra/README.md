# EMC Academy en Azure

| Pieza | Recurso Azure | Notas |
|---|---|---|
| Portal + campus + API | Container App `emcacad-api` | Sirve `frontend/` y la API en el mismo origen (Static Web Apps no existe en las regiones permitidas). Escala 0–1 réplicas; imagen pública desde GHCR |
| Imagen | GitHub Container Registry (`ghcr.io/anderson2132/emc-academy-api`) | La construye GitHub Actions ([build-api.yml](../.github/workflows/build-api.yml)) en cada push a `main`; Azure for Students no permite ACR Tasks. Gratis |
| Base de datos | PostgreSQL Flexible **B1ms** | BD `emcacademy`, TLS obligatorio, solo acceso desde Azure (+ tu IP durante la migración) |
| Grabaciones y materiales | Storage Account (Blob, LRS, privado) | Contenedores `grabaciones` y `materiales`; grabaciones a Cool a los 60 días; acceso solo con SAS corto firmado por la API; tope de 5 GB nuevos/mes (lo controla la API) |
| Alerta de costo | Budget del grupo de recursos | US$ 15/mes, avisos al 50 % y 90 % y al 100 % previsto; correo en `BUDGET_EMAIL` de `.env.azure` |
| Correo | Azure Communication Services Email (`emcacad-email` + `emcacad-acs`) | Remitente `notificaciones@emcacademy.pe` («EMC Academy»). Registros en GoDaddy: TXT `@` de verificación y SPF, CNAME `selector1/2-azurecomm-prod-net._domainkey`. `EMAIL_DOMAIN_LINKED=true` en `.env.azure` tras verificar. ~US$ 0.25 por 1 000 correos |
| Logs | Log Analytics | Tope de 1 GB/día |
| Dashboard de costos | Portal de Azure → *Dashboards* → **EMC Academy · Costos** ([dashboard.bicep](dashboard.bicep)) | Acumulado del mes vs. presupuesto y previsión, costo diario por servicio y por recurso, reparto del mes. Datos en vivo de Cost Management (8–24 h de retraso). `deploy.ps1 -Only dashboard` |

Todo se define en [`main.bicep`](main.bicep) y se despliega con [`deploy.ps1`](deploy.ps1).
Los secretos, la cuenta esperada (`AZURE_EXPECTED_USER`) y la suscripción (`AZURE_SUBSCRIPTION_ID`) viven en
`infra/.env.azure` (ignorado por git; el repo es público). El script lo crea en la primera ejecución.

## Requisitos

1. Azure CLI: `winget install Microsoft.AzureCLI`
2. Iniciar sesión **con la cuenta del proyecto** (nunca la de San Fernando):
   ```powershell
   az config set core.enable_broker_on_windows=false   # WAM falla en esta PC
   az login --use-device-code --tenant <ID del tenant>
   az account show --query "{user:user.name, sub:name}"
   ```
3. Bicep CLI: `winget install --exact --id Microsoft.Bicep` (az lo usa si está en el PATH).
4. Suscripción *Azure for Students* (ESAN): solo permite westus, canadacentral, **northcentralus**, brazilsouth y chilecentral, y exige MFA para crear/borrar recursos.

## Despliegue

```powershell
# Desde la raíz del repo
powershell -ExecutionPolicy Bypass -File infra\deploy.ps1                # todo
powershell -ExecutionPolicy Bypass -File infra\deploy.ps1 -Only api      # nueva versión de la API
powershell -ExecutionPolicy Bypass -File infra\deploy.ps1 -MinReplicas 1 # API siempre encendida
```

El script verifica la cuenta activa, crea/actualiza `rg-emc-academy` y despliega la imagen
`sha-<commit>` que GitHub Actions publicó para el commit actual (espera a que el workflow
`build-api` termine: `gh run list --workflow build-api`). La Container App aplica
`prisma migrate deploy` al arrancar. El portal y el campus van dentro de la misma imagen.

Después del primer despliegue:
- Agregar las URLs de retorno en Google y en Entra (app "EMC Academy"):
  `https://<apiUrl>/auth/oidc/google/callback` y `https://<apiUrl>/auth/oidc/microsoft/callback`.

## Migrar los datos desde Neon

Con PostgreSQL 17/18 cliente (`pg_dump`/`pg_restore`) instalado:

```powershell
# 1. Abrir el firewall a tu IP (temporal)
$ip = (Invoke-RestMethod https://api.ipify.org)
az postgres flexible-server firewall-rule create -g rg-emc-academy --server-name <postgresName> --name migracion --start-ip-address $ip --end-ip-address $ip

# 2. Volcar Neon (conexión DIRECTA, no la pooled) y restaurar en Azure
pg_dump "<DATABASE_URL_UNPOOLED de Neon>" -Fc --no-owner --no-privileges -f emc.dump
pg_restore --no-owner --no-privileges --clean --if-exists -d "postgresql://emcadmin:<clave>@<postgresHost>:5432/emcacademy?sslmode=require" emc.dump

# 3. Cerrar el firewall
az postgres flexible-server firewall-rule delete -g rg-emc-academy --server-name <postgresName> --name migracion --yes
```

Verificar: 27 tablas, 6 cursos, usuarios y `_prisma_migrations` iguales que en Neon.

## Corte final

Solo después de probar login (correo, Google, Microsoft), matrícula, pagos y asistencia en Azure:
apagar Railway, desactivar GitHub Pages y suspender/eliminar el proyecto de Neon.

## Costos y límites

- Suscripción de estudiante: el crédito se agota y Azure **detiene** los recursos. Revisar el
  consumo en *Cost Management* y configurar una alerta de presupuesto.
- PostgreSQL B1ms es el mayor costo fijo; detenerlo cuando no se use en pruebas:
  `az postgres flexible-server stop -g rg-emc-academy -n <postgresName>` (se reinicia solo a los 7 días).
