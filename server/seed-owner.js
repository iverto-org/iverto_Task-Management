// Creates the owner company ("Iverto", free plan) and its staff accounts in the Supabase database.
// Safe to re-run: existing accounts are left untouched.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { openDatabase } from './db.js';
import { initializeDatabase } from './index.js';

const STAFF = [
  ['Admin', 'admin@inverto.ai', 'Admin'],
  ['TL Naveen', 'tlnaveen@inverto.ai', 'Team Lead'],
  ['TL Ajay', 'tlajay@inverto.ai', 'Team Lead'],
  ['Dev Shane', 'devshane@inverto.ai', 'Developer'],
  ['Dev Sanjay', 'devsanjay@inverto.ai', 'Developer'],
  ['Dev Nithish', 'devnithish@inverto.ai', 'Developer'],
  ['Dev Pavi', 'devpavi@inverto.ai', 'Developer'],
  ['HR Ram', 'hrram@inverto.ai', 'HR'],
];
const STAFF_PASSWORD = process.env.STAFF_PASSWORD || 'InvertoDemo@2026';
const now = () => new Date().toISOString();

const db = await openDatabase();
try {
  await initializeDatabase(db);
  let org = await db.get("SELECT id FROM organisations WHERE name = 'Iverto'");
  if (!org) {
    org = { id: await db.insert("INSERT INTO organisations (name, active, plan, created_at) VALUES ('Iverto', 1, 'owner', ?)", now()) };
  } else {
    await db.run("UPDATE organisations SET plan = 'owner', active = 1 WHERE id = ?", org.id);
  }
  let team = await db.get("SELECT id FROM teams WHERE organisation_id = ? AND name = 'Engineering'", org.id);
  if (!team) team = { id: await db.insert("INSERT INTO teams (name, organisation_id) VALUES ('Engineering', ?)", org.id) };

  const hash = bcrypt.hashSync(STAFF_PASSWORD, 10);
  for (const [name, email, role] of STAFF) {
    if (await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', email)) {
      console.log(`exists   ${email}`);
      continue;
    }
    await db.run('INSERT INTO users (name, email, password_hash, role, team, organisation_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      name, email, hash, role, ['Team Lead', 'Developer'].includes(role) ? team.id : 0, org.id, now());
    console.log(`created  ${email.padEnd(24)} ${role}`);
  }
} finally {
  await db.close();
}
