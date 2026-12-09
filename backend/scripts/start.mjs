// Arranque del contenedor. El CLI de Prisma tarda varios segundos solo en cargar, y casi siempre
// no hay nada que aplicar: primero se consulta la tabla de migraciones (rápido) y el CLI corre
// solo si falta alguna. Si la consulta falla (p. ej. base nueva), se ejecuta igual.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const started = Date.now();
const local = readdirSync('prisma/migrations', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

let pending = local;
try {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15_000 });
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
  const r = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
} else {
  console.log(`Migraciones al día (${local.length}); revisión en ${Date.now() - started} ms.`);
}

await import('../dist/main.js');
