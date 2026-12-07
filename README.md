# Iverto Workspace

Iverto is a React task-management workspace with a Node.js API backed by Supabase (Postgres). The project includes role-aware task boards, proposals and approvals, comments and activity history, organisation management, notifications, a company portal, and project timelines.

## Requirements

- Node.js 22.13 or newer
- npm
- A Supabase (Postgres) database. Put its connection string in `.env` as `DATABASE_URL`.

## Run locally

```powershell
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://127.0.0.1:5173`). The API runs on `http://127.0.0.1:3001`; Vite proxies `/api` requests to it. The tables are created automatically in the database named by `DATABASE_URL`. To move old SQLite data into Supabase run `npm run migrate:supabase` (use `npm run migrate:supabase:check` first to preview). Demo accounts are only created when you set `SEED_DEMO_DATA=true` on an empty database.

All local demo accounts use `IvertoDemo2026!` by default:

| Role | Email |
| --- | --- |
| Super Admin | `admin@iverto.local` |
| Admin | `admin@acme.local` |
| Team Lead | `lead@acme.local` |
| Developer | `developer@acme.local` |
| Developer (Product team) | `riley@acme.local` |
| HR | `hr@acme.local` |
| Company portal | `company@acme.local` |
| Northstar Admin | `admin@northstar.local` |

Set `DEMO_PASSWORD` before the database is first created to use a different local seed password. Seed accounts are only created when the database has no users.

## Build, test, and production

```powershell
npm test
npm run build
```

The production server serves the built frontend and API on the same origin:

```powershell
$env:NODE_ENV = "production"
$env:JWT_SECRET = "<a random secret of at least 32 characters>"
npm run build
npm start
```

`PORT` changes the API port and `DATABASE_URL` selects the database. Copy `.env.example` to `.env` for local environment settings. Do not use the bundled demo accounts or development defaults for a public deployment.
