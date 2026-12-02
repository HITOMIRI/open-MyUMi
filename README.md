# open-MyUMi

[简体中文](./README.zh-CN.md) | English

Open-source core server and **HITOMIRI Net** web portal for **HITOMIRI**.

open-MyUMi provides web account authentication, Aime card management with QR login, player profile & option persistence, play history & best records, B50 rating calculation, and the single-player HITOMIRI game protocol (`/1/user/*` and `/1/hitomiri/*`).

---

## Features

- **Web Account Authentication**: Email registration, email verification, password reset, and `HttpOnly` cookie sessions (`/api/v1/auth/*`, `/api/v1/me`).
- **Aime Card & QR Login**: Register, claim, rename, disable/re-enable 20-hex Aime cards and issue short-lived single-use `myumi://login` QR login tokens.
- **HITOMIRI Game Protocol (`/1/*`)**:
  - Card login, QR login, single-active-session enforcement, and logout (`/1/user/*`).
  - Typed player profile & game options with default character `HITOMIRI/hitori` (`/1/hitomiri/*`).
  - Play-by-play history with `playId` idempotency, best-score aggregation, course records, chart constant sync, and character state persistence.
- **HITOMIRI Net Web Portal**: Responsive Light & Dark theme console with Overview (`/overview`), Cards & QR (`/cards`), Recent & All Records (`/scores`), and B50 Rating (`/rating`).
- **Flexible Database Backends**: PostgreSQL in production (`postgres` + Drizzle ORM) and zero-setup embedded PGlite (`@electric-sql/pglite`) for local development and automated tests.
- **Structured Logging & Redaction**: Fastify Pino logging plus redacted `api_request_logs` and `audit_events` persistence.

---

## Repository Layout

| Workspace | Path | Description |
|---|---|---|
| `@myumi/shared` | `shared/` | Pure runtime-agnostic contracts, profile/option defaults, Aime card UID & QR helpers, and B50 rating math. |
| `@myumi/server` | `server/` | Fastify 5 + TypeBox + Drizzle ORM backend, SQL migrations (`server/drizzle/`), and PGlite integration tests. |
| `@myumi/web` | `web/` | React 18 + Vite 5 + React Router 6 + Ant Design 6 HITOMIRI Net frontend SPA. |
| Docs & Ops | `docs/`, `deploy/`, `tools/` | Bilingual API reference (`docs/api.md`, `docs/api.zh-CN.md`), ADRs (`docs/adr/`), Nginx/systemd/backup templates (`deploy/`), and release bundler (`tools/package-release.mjs`). |

---

## Prerequisites

- **Node.js** `22+` and **npm** `10+`
- **PostgreSQL** `15+` for production (optional for local development — PGlite works out of the box)

---

## Quick Start

### 1. Install Dependencies

```bash
git clone https://github.com/HITOMIRI/open-MyUMi.git
cd open-MyUMi
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

For quick local development without installing PostgreSQL, set:

```dotenv
DATABASE_DRIVER=pglite
PGLITE_DATA_DIR=.pglite-dev
```

When `SMTP_URL` is left empty, email verification and password reset links are printed directly to the server logs.

### 3. Run Database Migrations (PostgreSQL)

PGlite applies migrations automatically on startup. For PostgreSQL:

```bash
npm run db:migrate
```

### 4. Start Development Servers

```bash
npm run dev
```

- API server: `http://127.0.0.1:3210`
- Web portal (Vite dev server with `/api` and `/1` proxy): `http://127.0.0.1:5173`

> **Note (PGlite)**: `DATABASE_DRIVER=pglite` only permits one process to open `PGLITE_DATA_DIR` at a time. Do not inspect `.pglite-dev` from another process while `npm run dev` is running.

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Build `@myumi/shared` and start server + web in watch mode. |
| `npm run typecheck` | Build `@myumi/shared` and typecheck `@myumi/server` and `@myumi/web`. |
| `npm test` | Run Vitest suites across `shared`, `server` (isolated PGlite), and `web` (`jsdom`). |
| `npm run build` | Build `shared`, `web`, and `server` for production. |
| `npm run db:generate` | Generate a new Drizzle SQL migration from `server/src/db/schema.ts`. |
| `npm run db:migrate` | Apply pending Drizzle SQL migrations to PostgreSQL. |
| `npm run package:release` | Build and bundle a production release tarball into `artifacts/`. |
| `npm run package:uat` | Build and bundle a UAT release tarball into `artifacts/`. |

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `HOST` | `127.0.0.1` | HTTP bind host (`0.0.0.0` for containers/direct access). |
| `PORT` | `3210` | HTTP listen port. |
| `DATABASE_DRIVER` | `postgres` | `postgres` or `pglite`. |
| `DATABASE_URL` | `postgres://myumi:myumi@127.0.0.1:5432/myumi` | PostgreSQL connection URI. |
| `PGLITE_DATA_DIR` | `.pglite` | Directory for PGlite data when `DATABASE_DRIVER=pglite`. |
| `APP_ORIGIN` | `http://127.0.0.1:5173` | Allowed web frontend origin for CORS. |
| `GAME_ALLOWED_ORIGINS` | Local Tauri origins | Comma-separated allowed origins for the HITOMIRI game client. |
| `PUBLIC_BASE_URL` | `http://127.0.0.1:3210` | Public base URL used in verification and reset email links. |
| `SESSION_COOKIE_NAME` | `myumi_session` | Cookie name for web sessions. |
| `SESSION_TTL_SECONDS` | `2592000` | Web session TTL in seconds (30 days). |
| `GAME_SESSION_TTL_SECONDS` | `86400` | Game client session TTL in seconds (24 hours). |
| `QR_TTL_SECONDS` | `120` | QR login token TTL in seconds. |
| `EMAIL_TOKEN_TTL_SECONDS` | `1800` | Email verification and password reset token TTL in seconds (30 minutes). |
| `SMTP_URL` | *(empty)* | Optional SMTP connection URL (`smtps://...`); logs links if unset. |
| `SMTP_FROM` | `MyUMi <no-reply@example.com>` | Sender address for outbound emails. |
| `TRUST_PROXY` | `false` | Set `true` behind Nginx or another trusted reverse proxy. |
| `LOG_LEVEL` | `info` | Pino log level (`trace` / `debug` / `info` / `warn` / `error` / `fatal`). |
| `LOG_FORMAT` | `pretty` | `pretty` (single-line human readable) or `json` (NDJSON). |

---

## Production Deployment

1. Build or package a release:
   ```bash
   npm run build
   # or create a self-contained tarball:
   npm run package:release
   ```
2. Provision PostgreSQL and configure `/etc/myumi/myumi.env` from `.env.example` (set `NODE_ENV=production`, `TRUST_PROXY=true`, and your real `DATABASE_URL`, `APP_ORIGIN`, `PUBLIC_BASE_URL`, and `SMTP_URL`).
3. Run migrations:
   ```bash
   npm run db:migrate:prod -w @myumi/server
   ```
4. Deploy with the templates in [`deploy/`](./deploy/):
   - [`deploy/myumi.service`](./deploy/myumi.service) — systemd unit
   - [`deploy/nginx.conf`](./deploy/nginx.conf) — Nginx HTTPS reverse proxy
   - [`deploy/backup.sh`](./deploy/backup.sh) — automated `pg_dump` backup script

---

## Documentation & Contribution Guidelines

- **API Reference**: [English (`docs/api.md`)](./docs/api.md) | [简体中文 (`docs/api.zh-CN.md`)](./docs/api.zh-CN.md)
- **Architecture Decision Records**: [`docs/adr/0001-myumi-typed-player-state.md`](./docs/adr/0001-myumi-typed-player-state.md)
- **Agent & Contributor Development Guide**: [`AGENTS.md`](./AGENTS.md) — covers monorepo build order, ESM/protocol invariants, Drizzle migration rules, HITOMIRI design tokens, verification gates (`npm run typecheck`, `npm test`, `npm run build`), and Git conventions.
