import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PGlite } from '@electric-sql/pglite';
import { wrapPglite } from './db.js';
import { migrate, readSqlite } from './migrate-to-supabase.js';

function makeSqlite(file) {
  const s = new DatabaseSync(file);
  s.exec(`
    CREATE TABLE organisations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1, plan TEXT NOT NULL DEFAULT 'unpaid', show_public INTEGER NOT NULL DEFAULT 0, website TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE teams (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, organisation_id INTEGER NOT NULL);
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, employee_id TEXT NOT NULL DEFAULT '', password_hash TEXT NOT NULL, role TEXT NOT NULL, team INTEGER NOT NULL DEFAULT 0, organisation_id INTEGER, created_at TEXT NOT NULL);
    CREATE TABLE projects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, prefix TEXT NOT NULL, team INTEGER NOT NULL, organisation_id INTEGER NOT NULL, assigned_at TEXT, start_date TEXT, due_date TEXT, created_at TEXT NOT NULL);
    CREATE TABLE tasks (id TEXT PRIMARY KEY, key TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', project_id INTEGER NOT NULL, organisation_id INTEGER NOT NULL, assignee_id INTEGER, reporter_id INTEGER NOT NULL, status TEXT NOT NULL, priority TEXT NOT NULL, due_date TEXT, labels TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT);
    CREATE TABLE comments (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, user_id INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE activity (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, user_id INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE notifications (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT);
    INSERT INTO organisations (id, name, plan, created_at) VALUES (4, 'Iverto', 'owner', 't'), (9, 'Acme', 'paid', 't');
    INSERT INTO teams (id, name, organisation_id) VALUES (5, 'Dev', 4);
    INSERT INTO users (id, name, email, password_hash, role, team, organisation_id, created_at) VALUES (9, 'Admin', 'admin@inverto.ai', '$2a$10$hash', 'Super Admin', 0, NULL, 't'), (18, 'Dev', 'dev@inverto.ai', '$2a$10$hash2', 'Developer', 5, 4, 't');
    INSERT INTO projects (id, name, prefix, team, organisation_id, created_at) VALUES (7, 'UI', 'UI', 5, 4, 't');
    INSERT INTO tasks (id, key, title, project_id, organisation_id, assignee_id, reporter_id, status, priority, created_at, updated_at) VALUES ('t1', 'UI-001', 'Task', 7, 4, 18, 9, 'TO_DO', 'High', 't', 't');
    INSERT INTO comments VALUES ('c1', 't1', 18, 'hi', 't');
    INSERT INTO activity VALUES ('a1', 't1', 9, 'created', '', 't');
    INSERT INTO notifications VALUES ('n1', 18, 'msg', 't', NULL);
  `);
  s.close();
}

test('migration copies every table, keeps ids and password hashes, and resets id counters', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'iverto-migrate-'));
  const file = path.join(dir, 'old.sqlite');
  makeSqlite(file);
  const db = wrapPglite(new PGlite());
  try {
    const data = readSqlite(file);
    const report = await migrate({ db, data, log: () => {} });
    assert.ok(report.every((r) => r.ok), JSON.stringify(report));
    assert.equal(report.find((r) => r.table === 'users').supabase, 2);
    const admin = await db.get("SELECT id, password_hash, organisation_id FROM users WHERE email = 'admin@inverto.ai'");
    assert.equal(admin.id, 9);
    assert.equal(admin.password_hash, '$2a$10$hash');
    assert.equal(admin.organisation_id, null);
    // New rows after the migration must not collide with the copied ids.
    const newOrg = await db.insert("INSERT INTO organisations (name, created_at) VALUES ('Fresh', 'now')");
    assert.ok(newOrg > 9, `new id ${newOrg} should be after the highest copied id`);
    const newUser = await db.insert("INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('N', 'n@x.com', 'h', 'HR', 'now')");
    assert.ok(newUser > 18);
    // Running again without --replace refuses to touch existing data.
    await assert.rejects(() => migrate({ db, data, log: () => {} }), /already contains data/);
    // --replace wipes and copies again.
    const again = await migrate({ db, data, replace: true, log: () => {} });
    assert.ok(again.every((r) => r.ok));
    assert.equal((await db.get('SELECT COUNT(*)::int AS n FROM organisations')).n, 2);
  } finally {
    await db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
