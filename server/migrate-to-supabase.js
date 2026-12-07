// Copies everything from the local SQLite database into Supabase (Postgres).
//
//   npm run migrate:supabase                 copy data/iverto.sqlite into the DATABASE_URL database
//   npm run migrate:supabase -- --dry-run    only show what would be copied (no Supabase connection)
//   npm run migrate:supabase -- --replace    wipe the Supabase tables first, then copy
//   npm run migrate:supabase -- path/to/other.sqlite
//
// The SQLite file is only read, never changed. Passwords are copied as they are (already hashed),
// so everyone keeps their current login.
import 'dotenv/config';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from './db.js';
import { initializeDatabase } from './index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Parents first, so foreign keys are satisfied. `identity` tables get their id sequence reset afterwards.
const TABLES = [
  { name: 'organisations', identity: true },
  { name: 'teams', identity: true },
  { name: 'users', identity: true },
  { name: 'projects', identity: true },
  { name: 'tasks', identity: false },
  { name: 'comments', identity: false },
  { name: 'activity', identity: false },
  { name: 'notifications', identity: false },
];

export function readSqlite(file) {
  const sqlite = new DatabaseSync(file, { readOnly: true });
  const data = {};
  for (const { name } of TABLES) {
    const exists = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
    data[name] = exists
      ? { columns: sqlite.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name), rows: sqlite.prepare(`SELECT * FROM ${name}`).all() }
      : { columns: [], rows: [] };
  }
  sqlite.close();
  return data;
}

export async function migrate({ db, data, replace = false, log = console.log }) {
  await initializeDatabase(db);

  const before = {};
  for (const { name } of TABLES) before[name] = (await db.get(`SELECT COUNT(*)::int AS n FROM ${name}`)).n;
  const existing = Object.values(before).reduce((a, b) => a + b, 0);
  if (existing && !replace) {
    const lines = TABLES.map(({ name }) => `  ${name}: ${before[name]}`).join('\n');
    throw new Error(`The Supabase database already contains data:\n${lines}\nNothing was changed. Run again with --replace to wipe it and copy fresh.`);
  }

  await db.tx(async (tx) => {
    if (existing) {
      log('Wiping existing Supabase data (--replace)...');
      await tx.run(`TRUNCATE ${[...TABLES].reverse().map((t) => t.name).join(', ')} RESTART IDENTITY`);
    }
    for (const { name } of TABLES) {
      const targetColumns = (await tx.all(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?", name,
      )).map((c) => c.column_name);
      const columns = data[name].columns.filter((c) => targetColumns.includes(c));
      const sql = `INSERT INTO ${name} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
      for (const row of data[name].rows) await tx.run(sql, ...columns.map((c) => row[c] ?? null));
      log(`  copied ${String(data[name].rows.length).padStart(4)} ${name}`);
    }
    for (const { name, identity } of TABLES) {
      if (!identity) continue;
      await tx.run(`SELECT setval(pg_get_serial_sequence('${name}', 'id'),
        GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${name}), 1),
        (SELECT COUNT(*) > 0 FROM ${name}))`);
    }
  });

  // Verify: every table must now hold exactly as many rows as the SQLite file.
  const report = [];
  for (const { name } of TABLES) {
    const copied = (await db.get(`SELECT COUNT(*)::int AS n FROM ${name}`)).n;
    report.push({ table: name, sqlite: data[name].rows.length, supabase: copied, ok: copied === data[name].rows.length });
  }
  return report;
}

async function main() {
  const args = process.argv.slice(2);
  const replace = args.includes('--replace');
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  const file = path.resolve(ROOT, fileArg || process.env.SQLITE_PATH || 'data/iverto.sqlite');
  if (!existsSync(file)) throw new Error(`SQLite file not found: ${file}`);
  const data = readSqlite(file);
  console.log(`Source: ${file}`);
  for (const { name } of TABLES) console.log(`  ${String(data[name].rows.length).padStart(4)} ${name}`);
  if (dryRun) {
    console.log('Dry run: nothing was copied.');
    return;
  }

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Add your Supabase connection string to the .env file.');
  console.log(`Target: ${new URL(url).hostname}`);
  const db = await openDatabase(url);
  try {
    await db.get('SELECT 1');
    console.log('Connected to Supabase. Copying...');
    const report = await migrate({ db, data, replace });
    console.log('\nVerification (row counts):');
    for (const r of report) console.log(`  ${r.ok ? 'OK ' : 'BAD'} ${r.table.padEnd(14)} sqlite ${String(r.sqlite).padStart(4)}   supabase ${String(r.supabase).padStart(4)}`);
    if (report.some((r) => !r.ok)) throw new Error('Row counts do not match. See above.');
    console.log('\nMigration finished. Start the app with: npm run dev');
  } finally {
    await db.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`\nMigration failed: ${error.message}`);
    process.exit(1);
  });
}
