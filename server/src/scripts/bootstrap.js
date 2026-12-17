// Production start helper (used on Render): apply migrations, and load demo data only if the
// database is empty. Safe to run on every deploy; it never wipes existing data.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import 'dotenv/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const run = (file) => {
  const r = spawnSync(process.execPath, [path.join(here, file)], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run('migrate.js');

if (process.env.SEED_IF_EMPTY === 'true') {
  const ssl = /sslmode=require|render\.com|neon\.tech/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined;
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl });
  await client.connect();
  const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM users');
  await client.end();
  if (rows[0].n === 0) {
    console.log('Empty database: loading demo data…');
    run('seed.js');
  } else {
    console.log('Database already has data: skipping seed.');
  }
}
