// Arranque del contenedor.
//
// 1. Migraciones: el CLI de Prisma tarda varios segundos solo en cargar y casi siempre no hay
//    nada que aplicar. Primero se consulta la tabla de migraciones (rápido) y el CLI corre solo
//    si falta alguna. Si la consulta falla (p. ej. base nueva), se ejecuta igual.
// 2. Mínimo privilegio: con MIGRATE_DATABASE_URL (dueño del esquema), las migraciones usan esa
//    conexión y la app usa DATABASE_URL, un usuario que solo puede leer y escribir datos
//    (sin crear/borrar tablas ni administrar la base). Aquí se crea/actualiza ese usuario y sus
//    permisos. Sin MIGRATE_DATABASE_URL (desarrollo local) todo usa DATABASE_URL.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const started = Date.now();
const appUrl = process.env.DATABASE_URL;
const ownerUrl = process.env.MIGRATE_DATABASE_URL || appUrl;
// La app no necesita la conexión de administrador: se quita de su entorno.
delete process.env.MIGRATE_DATABASE_URL;

const local = readdirSync('prisma/migrations', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

let pending = local;
try {
  const client = new pg.Client({ connectionString: ownerUrl, connectionTimeoutMillis: 15_000 });
  await client.connect();
  const { rows } = await client.query('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
  await client.end();
  const applied = new Set(rows.map((r) => r.migration_name));
  pending = local.filter((name) => !applied.has(name));
} catch (err) {
  console.log(`Migraciones: no se pudo consultar el estado (${err.message}); se ejecuta prisma migrate deploy.`);
}

if (pending.length) {
  console.log(`Migraciones pendientes: ${pending.join(', ')}`);
  // prisma.config.ts usa DATABASE_URL_UNPOOLED si existe: aquí, la conexión del dueño del esquema.
  const r = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL_UNPOOLED: ownerUrl },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
} else {
  console.log(`Migraciones al día (${local.length}); revisión en ${Date.now() - started} ms.`);
}

if (ownerUrl !== appUrl) {
  // Un fallo aquí NO debe impedir que la página arranque: el rol y sus permisos ya existen
  // tras el primer arranque. Se registra el error y se sigue.
  try {
    await ensureAppRole(ownerUrl, appUrl);
  } catch (err) {
    console.error(`ERROR al verificar el usuario de BD de la app (se continúa): ${err.message}`);
  }
}

await import('../dist/main.js');

/** Crea o actualiza el usuario de la app con permisos solo de datos (idempotente). */
async function ensureAppRole(adminUrl, url) {
  const u = new URL(url);
  const role = decodeURIComponent(u.username);
  const password = decodeURIComponent(u.password);
  const db = decodeURIComponent(u.pathname.slice(1));
  if (!/^[a-z_][a-z0-9_]{2,62}$/.test(role) || role.startsWith('pg_') || role.startsWith('azure')) {
    throw new Error(`Nombre de usuario de BD no válido para la app: ${role}`);
  }
  const owner = decodeURIComponent(new URL(adminUrl).username);
  if (role === owner) return;

  const c = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 15_000 });
  await c.connect();
  try {
    const exists = (await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])).rowCount > 0;
    const pw = c.escapeLiteral(password);
    // En Azure el administrador no es superusuario: ALTER ROLE no puede mencionar SUPERUSER.
    // El rol se crea sin privilegios especiales (valores por defecto) y luego solo se actualiza la contraseña.
    await c.query(exists ? `ALTER ROLE ${role} WITH LOGIN PASSWORD ${pw}` : `CREATE ROLE ${role} WITH LOGIN PASSWORD ${pw}`);
    const dbIdent = c.escapeIdentifier(db);
    await c.query(`GRANT CONNECT ON DATABASE ${dbIdent} TO ${role}`);
    await c.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
    await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`);
    await c.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
    // El historial de migraciones no es de la app.
    await c.query(`REVOKE ALL ON TABLE public._prisma_migrations FROM ${role}`);
    // Tablas que creen migraciones futuras (las crea el dueño): mismos permisos automáticamente.
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`);
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${role}`);
    // Nadie más que el dueño crea objetos en el esquema.
    await c.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
    console.log(`Usuario de la app "${role}": permisos de datos verificados (sin DDL).`);
  } finally {
    await c.end();
  }
}
