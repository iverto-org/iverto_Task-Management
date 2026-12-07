import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from './index.js';
import { wrapPglite } from './db.js';

const password = 'IvertoDemo2026!';
let db;
let server;
let baseUrl;

before(async () => {
  db = wrapPglite(new PGlite());
  const app = createApp({ db, seed: true, jwtSecret: 'test-secret-with-more-than-thirty-two-characters' });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.close();
});

async function request(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  return { response, data };
}

async function login(email) {
  const challenge = await request('/captcha');
  assert.equal(challenge.response.status, 200);
  const match = /^(\d+) ([+−]) (\d+) = \?$/.exec(challenge.data.question);
  assert.ok(match, 'CAPTCHA question should contain a supported arithmetic problem');
  const answer = match[2] === '+' ? Number(match[1]) + Number(match[3]) : Number(match[1]) - Number(match[3]);
  const result = await request('/login', {
    method: 'POST',
    body: { email, password, captcha_id: challenge.data.captcha_id, captcha_answer: answer },
  });
  assert.equal(result.response.status, 200);
  return result.data.access_token;
}

test('health endpoint is available without a session', async () => {
  const { response, data } = await request('/health');
  assert.equal(response.status, 200);
  assert.equal(data.status, 'ok');
});

test('CAPTCHA is one-time and a successful login returns the current user', async () => {
  const challenge = await request('/captcha');
  const match = /^(\d+) ([+−]) (\d+) = \?$/.exec(challenge.data.question);
  const answer = match[2] === '+' ? Number(match[1]) + Number(match[3]) : Number(match[1]) - Number(match[3]);
  const body = { email: 'admin@acme.local', password, captcha_id: challenge.data.captcha_id, captcha_answer: answer };
  const loginResult = await request('/login', { method: 'POST', body });
  assert.equal(loginResult.response.status, 200);
  assert.ok(loginResult.data.access_token);
  const replay = await request('/login', { method: 'POST', body });
  assert.equal(replay.response.status, 400);
  const me = await request('/me', { token: loginResult.data.access_token });
  assert.equal(me.data.role, 'Admin');
});

test('developer task access is organisation-scoped and company portal is role-gated', async () => {
  const developer = await login('developer@acme.local');
  const tasks = await request('/tasks?organisation_id=2', { token: developer });
  assert.equal(tasks.response.status, 200);
  assert.ok(tasks.data.length > 0);
  assert.ok(tasks.data.every((task) => task.organisation_id === 1));
  const forbidden = await request('/company-portal', { token: developer });
  assert.equal(forbidden.response.status, 403);
});

test('task updates enforce the version and proposal approval assigns a teammate', async () => {
  const developer = await login('developer@acme.local');
  const projects = await request('/projects', { token: developer });
  const project = projects.data.find((item) => item.prefix === 'WEB');
  const proposal = await request(`/projects/${project.id}/task-proposals`, {
    token: developer,
    method: 'POST',
    body: {
      title: 'Add keyboard navigation',
      description: 'Support keyboard operation for the primary menu.',
      reason: 'Improve keyboard accessibility for the workspace.',
      priority: 'High',
      due_date: null,
      labels: 'accessibility',
    },
  });
  assert.equal(proposal.response.status, 201);

  const lead = await login('lead@acme.local');
  const tasks = await request('/tasks', { token: lead });
  const createdProposal = tasks.data.find((task) => task.id === proposal.data.id);
  assert.equal(createdProposal.status, 'PROPOSED');
  const members = await request('/users', { token: lead });
  const assignee = members.data.find((user) => user.email === 'developer@acme.local');
  const approved = await request(`/tasks/${createdProposal.id}/approve`, {
    token: lead,
    method: 'PATCH',
    body: { version: createdProposal.version, assignee_id: assignee.id, due_date: '2027-01-15' },
  });
  assert.equal(approved.response.status, 200);
  assert.equal(approved.data.status, 'TO_DO');
  assert.equal(approved.data.version, createdProposal.version + 1);
  const stale = await request(`/tasks/${createdProposal.id}/approve`, {
    token: lead,
    method: 'PATCH',
    body: { version: createdProposal.version, assignee_id: assignee.id, due_date: '2027-01-15' },
  });
  assert.equal(stale.response.status, 409);
});

test('company portal returns public progress without exposing proposals', async () => {
  const company = await login('company@acme.local');
  const portal = await request('/company-portal', { token: company });
  assert.equal(portal.response.status, 200);
  assert.equal(portal.data.organisation.id, 1);
  assert.ok(portal.data.products.length > 0);
  assert.ok(portal.data.products.flatMap((product) => product.tasks).every((task) => task.status !== 'PROPOSED'));
  const timeline = await request('/timeline', { token: company });
  assert.ok(timeline.data.every((project) => project.organisation_id === 1));
});

test('unpaid companies are blocked, paid and owner companies work, public list is curated', async () => {
  const admin = await login('admin@iverto.local');
  const created = await request('/organisations', { token: admin, method: 'POST', body: { name: 'Customer Co' } });
  const id = created.data.id;
  const team = await request(`/organisations/${id}/teams`, { token: admin, method: 'POST', body: { name: 'T' } });
  // no limits: more than the old free caps
  for (let i = 0; i < 5; i += 1) {
    const r = await request(`/organisations/${id}/projects`, { token: admin, method: 'POST', body: { name: `P${i}`, prefix: `CUS${i}`, team: team.data.id } });
    assert.equal(r.response.status, 201);
  }
  const user = await request(`/organisations/${id}/users`, { token: admin, method: 'POST', body: { name: 'Cust Admin', email: 'boss@customer.local', password: 'LongPassword123', role: 'Team Lead', team: team.data.id } });
  assert.equal(user.response.status, 201);
  const challenge = await request('/captcha');
  const m = /^(\d+) ([+−]) (\d+) = \?$/.exec(challenge.data.question);
  const answer = m[2] === '+' ? Number(m[1]) + Number(m[3]) : Number(m[1]) - Number(m[3]);
  const blocked = await request('/login', { method: 'POST', body: { email: 'boss@customer.local', password: 'LongPassword123', captcha_id: challenge.data.captcha_id, captcha_answer: answer } });
  assert.equal(blocked.response.status, 402);
  assert.equal((await request('/public/customers')).data.some((c) => c.name === 'Customer Co'), false);
  for (const plan of ['paid', 'owner']) {
    const r = await request(`/organisations/${id}`, { token: admin, method: 'PATCH', body: { name: 'Customer Co', active: true, plan, show_public: true } });
    assert.equal(r.response.status, 200);
  }
  await request(`/organisations/${id}`, { token: admin, method: 'PATCH', body: { name: 'Customer Co', active: true, plan: 'paid', show_public: true } });
  const pub = await request('/public/customers');
  assert.ok(pub.data.some((c) => c.name === 'Customer Co'));
  assert.deepEqual(Object.keys(pub.data[0]).sort(), ['name', 'website']);
});

test('owner-domain emails are never blocked by an unpaid plan', async () => {
  const admin = await login('admin@iverto.local');
  const created = await request('/organisations', { token: admin, method: 'POST', body: { name: 'Unpaid Owner Test' } });
  const id = created.data.id;
  const u = await request(`/organisations/${id}/users`, { token: admin, method: 'POST', body: { name: 'Staff', email: 'staff@inverto.ai', password: 'LongPassword123', role: 'HR' } });
  assert.equal(u.response.status, 201);
  const challenge = await request('/captcha');
  const m = /^(\d+) ([+−]) (\d+) = \?$/.exec(challenge.data.question);
  const answer = m[2] === '+' ? Number(m[1]) + Number(m[3]) : Number(m[1]) - Number(m[3]);
  const r = await request('/login', { method: 'POST', body: { email: 'staff@inverto.ai', password: 'LongPassword123', captcha_id: challenge.data.captcha_id, captcha_answer: answer } });
  assert.equal(r.response.status, 200);
  assert.equal((await request('/me', { token: r.data.access_token })).response.status, 200);
});

test('admins can delete users without history, not themselves or other admins', async () => {
  const admin = await login('admin@iverto.local');
  const org = (await request('/organisations', { token: admin, method: 'POST', body: { name: 'Delete Co', plan: 'paid' } })).data.id;
  const add = (email, role) => request(`/organisations/${org}/users`, { token: admin, method: 'POST', body: { name: role, email, password, role } });
  const owner = (await add('boss@delete.local', 'Admin')).data;
  const dev = (await add('dev@delete.local', 'Developer')).data;
  const ownerToken = await login('boss@delete.local');
  assert.equal((await request(`/organisations/${org}/users/${owner.id}`, { token: ownerToken, method: 'DELETE' })).response.status, 403);
  const del = await fetch(`${baseUrl}/organisations/${org}/users/${dev.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(del.status, 204);
  assert.equal((await request(`/organisations/${org}/users/${dev.id}`, { token: ownerToken, method: 'DELETE' })).response.status, 404);
});

test('admin can delete a project together with its tasks', async () => {
  const token = await login('admin@acme.local');
  const projects = (await request('/projects', { token })).data;
  const project = projects[0];
  const before = (await request('/tasks', { token })).data.filter((t) => t.project_id === project.id).length;
  assert.ok(before > 0);
  const del = await fetch(`${baseUrl}/organisations/${project.organisation_id}/projects/${project.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  assert.equal(del.status, 204);
  assert.equal((await request('/tasks', { token })).data.some((t) => t.project_id === project.id), false);
  assert.equal((await request('/projects', { token })).data.some((p) => p.id === project.id), false);
});

test('admin can bulk-import employees from parsed CSV rows', async () => {
  const token = await login('admin@acme.local');
  const rows = [
    { employee_id: 'E1', name: 'Ann', email: 'ann@bulk.test', password: 'DefaultPass@2026', role: 'Developer', team: '' },
    { employee_id: 'E2', name: '', email: 'bob@bulk.test', password: 'DefaultPass@2026', role: '', team: '' },
    { employee_id: 'E3', name: 'Bad', email: 'not-an-email', password: 'DefaultPass@2026', role: 'Developer', team: '' },
    { employee_id: 'E4', name: 'Short', email: 'short@bulk.test', password: 'short', role: 'Developer', team: '' },
    { employee_id: 'E5', name: 'Dup', email: 'ann@bulk.test', password: 'DefaultPass@2026', role: 'Developer', team: '' },
    { employee_id: 'E6', name: 'Boss', email: 'boss@bulk.test', password: 'DefaultPass@2026', role: 'Admin', team: '' },
    { employee_id: 'E7', name: 'NoTeam', email: 'nt@bulk.test', password: 'DefaultPass@2026', role: 'Developer', team: 'Ghost' },
  ];
  rows.pop(); // Ghost team is now auto-created, so this row is valid; checked separately below
  const r = await request('/organisations/1/users/import', { token, method: 'POST', body: { rows } });
  assert.equal(r.response.status, 201);
  assert.equal(r.data.created, 2);
  assert.equal(r.data.errors.length, 4);
  const auto = await request('/organisations/1/users/import', { token, method: 'POST', body: { rows: [{ email: 'ghost@bulk.test', password: 'DefaultPass@2026', team: 'Ghost Squad' }, { email: 'ghost2@bulk.test', password: 'DefaultPass@2026', team: 'ghost squad' }] } });
  assert.equal(auto.data.created, 2);
  const teams = (await request('/organisations/1/teams', { token })).data.filter((t) => t.name.toLowerCase() === 'ghost squad');
  assert.equal(teams.length, 1);
  const members = (await request('/users', { token })).data.filter((u) => u.email.startsWith('ghost'));
  assert.equal(new Set(members.map((u) => u.team)).size, 1);
  assert.equal(members[0].team, teams[0].id);
  const users = (await request('/users', { token })).data;
  const bob = users.find((u) => u.email === 'bob@bulk.test');
  assert.equal(bob.role, 'Developer');
  assert.equal(bob.name, 'E2');
  assert.equal(bob.employee_id, 'E2');
  const again = await request('/organisations/1/users/import', { token, method: 'POST', body: { rows: rows.slice(0, 1) } });
  assert.equal(again.data.created, 0);
  const dev = await login('developer@acme.local');
  assert.equal((await request('/organisations/1/users/import', { token: dev, method: 'POST', body: { rows } })).response.status, 403);
});

test('users can change their own password', async () => {
  const token = await login('developer@acme.local');
  const bad = await request('/me/password', { token, method: 'POST', body: { current_password: 'wrong-password', new_password: 'BrandNewPass@2027' } });
  assert.equal(bad.response.status, 400);
  const short = await request('/me/password', { token, method: 'POST', body: { current_password: password, new_password: 'short' } });
  assert.equal(short.response.status, 400);
  const ok = await request('/me/password', { token, method: 'POST', body: { current_password: password, new_password: 'BrandNewPass@2027' } });
  assert.equal(ok.response.status, 200);
  const challenge = await request('/captcha');
  const m = /^(\d+) ([+−]) (\d+) = \?$/.exec(challenge.data.question);
  const answer = m[2] === '+' ? Number(m[1]) + Number(m[3]) : Number(m[1]) - Number(m[3]);
  const relog = await request('/login', { method: 'POST', body: { email: 'developer@acme.local', password: 'BrandNewPass@2027', captcha_id: challenge.data.captcha_id, captcha_answer: answer } });
  assert.equal(relog.response.status, 200);
});
