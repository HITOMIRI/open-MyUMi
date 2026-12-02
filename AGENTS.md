# AGENTS.md — open-MyUMi Contribution & Agent Development Guide

This file defines the engineering conventions, architectural invariants, verification gates, and collaboration rules for AI coding agents and human contributors working in **open-MyUMi** (`HITOMIRI/open-MyUMi`).

Read this file before modifying code, schema, styles, or documentation.

---

## 1. Repository Map & Build Order

open-MyUMi is a TypeScript ESM monorepo (`"type": "module"`, Node 22+, npm workspaces) providing the open-source core backend server and **HITOMIRI Net** frontend for **HITOMIRI**:

| Workspace | Path | Role & Key Files |
|---|---|---|
| `@myumi/shared` | `shared/` | Pure runtime-agnostic contracts, defaults (`src/game.ts`), B50 rating math (`src/rating-core.js`, `src/rating.ts`), card UID & QR helpers (`src/card.ts`, `src/qr.ts`). |
| `@myumi/server` | `server/` | Fastify 5 + TypeBox + Drizzle ORM (`postgres` in production, `@electric-sql/pglite` in tests & local dev). Entry: `src/app.ts`, `src/index.ts`, `src/config.ts`. Schema & SQL migrations: `src/db/schema.ts`, `drizzle/`. Routes: `src/routes/{health,auth,cards,card-records,game}.ts`. |
| `@myumi/web` | `web/` | React 18 + Vite 5 + React Router 6 + Ant Design 6 SPA. Theme & HITOMIRI design tokens: `src/theme/ThemeProvider.tsx`, `src/styles/ef/hitomiri.css`, `src/styles/ef/app.css`, `src/styles.css`. Icons: `public/favicon.svg` + PNG set. |
| Docs & Ops | `docs/`, `deploy/`, `tools/` | Bilingual API reference (`docs/api.md`, `docs/api.zh-CN.md`), ADRs (`docs/adr/`), release bundler (`tools/package-release.mjs`), Nginx/systemd/backup templates (`deploy/`). |

**Critical build dependency**: `@myumi/server` and `@myumi/web` import compiled outputs from `shared/dist/`. Whenever you edit `shared/src/`, rebuild shared first (`npm run build -w @myumi/shared` — `npm run typecheck` and `npm run build` do this automatically).

---

## 2. Architectural & Protocol Invariants (Do Not Break)

### 2.1 ESM & TypeScript Hygiene
- `shared/` and `server/` compile as strict ESM. Keep explicit `.js` extensions on all relative TypeScript imports inside `shared/src/` and `server/src/`.
- Validate external HTTP inputs with TypeBox (server routes) or shared pure validators (`shared/src/`). Avoid `any` unless bridging untyped third-party boundaries.

### 2.2 Game Protocol (`/1/*`) & Client Compatibility
- Game client endpoints live in `server/src/routes/game.ts` under `/1/user/*` and `/1/hitomiri/*`.
- Never break flat response shapes, field names, or status semantics expected by the HITOMIRI game client without explicit user approval.
- Default character ID across all layers is `'HITOMIRI/hitori'` (matching HITOMIRI's `Hitori` character). Keep defaults synchronized across `shared/src/game.ts` and `server/src/db/schema.ts`.
- Preserve single-active-session semantics per card, `playId` score idempotency, and `musicId` prefix normalization (`normalizeMusicId`).

### 2.3 Typed Player State & Client-Owned Stats (`ADR 0001`)
See `docs/adr/0001-myumi-typed-player-state.md`:
- Keep `game_profiles` and `game_options` as strongly typed relational columns — never reintroduce opaque JSONB blobs where missing keys can be confused with `0`.
- Initialize new rows from `DEFAULT_GAME_PROFILE` / `DEFAULT_GAME_OPTIONS` in `@myumi/shared`.
- Treat the game client as the source of truth for `playerLevel`, `playerRating`, and `playerMaxRating` on game-protocol updates; do not reject or overwrite client-submitted stats with server-side anti-cheat checks.

### 2.4 Database Schema & Drizzle Migrations
- `server/src/db/schema.ts` is the single schema source of truth.
- **Never edit previously shipped SQL migration files or `server/drizzle/meta/*` snapshots.** Always generate a new migration with `npm run db:generate`.
- If a new migration requires an idempotent data backfill, append statements to the newly generated `.sql` file separated by `--> statement-breakpoint`.
- Never run `reset:business-data` unless explicitly instructed by the user with backup confirmation.
- **Local PGlite lock rule**: `DATABASE_DRIVER=pglite` allows only one process to open `PGLITE_DATA_DIR` (e.g., `.pglite-dev`) at a time. Never open `.pglite-dev` directly while `npm run dev` is running; interact with the running dev server over HTTP or run tests (which use isolated temporary PGlite instances).

### 2.5 Security, Auth & Log Redaction
- Never commit `.env`, `.pglite*`, private keys, tokens, cookies, or personal data dumps.
- Preserve auth and authorization guards (`requireWebUser`, `requireOwnedCard`, `requireGameSession`, and per-route rate limits).
- Any new sensitive request/response field (tokens, passwords, secrets, cookies) MUST be registered in `SENSITIVE_KEYS` in `server/src/lib/log-redact.ts` so `api_request_logs` never persists plaintext secrets.

---

## 3. Frontend Design System & UX Rules (`web/`)

### 3.1 HITOMIRI Visual Identity (Light & Dark Modes)
All UI styling must conform to the HITOMIRI visual language defined in `web/src/styles/ef/hitomiri.css`, `web/src/styles/ef/app.css`, and `web/src/theme/ThemeProvider.tsx`:

- **Light mode**: airy sky-white ground `#F2F9FD`, crisp white panels `#FFFFFF`, deep HITOMIRI navy ink `#10283A`, secondary blue-slate `#4D6D82`, border `#C2DCEB`, chip `#E3F2FA`, luminous sky-cyan signal `#28D2FA` (ink `#072030`), interactive azure `#0A7DB2`, sunny yellow alert `#F8DC28`, pop pink accent `#F458A8`, arcade red danger `#DC354A`.
- **Dark mode**: midnight navy ground `#0B1824`, darkpanel `#132938` (elevated `#183446`), icy white ink `#EDF7FC`, secondary sky-slate `#8FB5CB`, border `#25485E`, chip `#1B384B`, luminous sky-cyan `#42D8FF` (ink `#071D2B`), danger `#FF768A`.
- **Signature geometry**: sharp corners (`border-radius: 0` on controls/tables/cards), chamfered primary buttons, top tri-color accent rail (60% cyan `#1ECAF8` · 20% yellow `#F8DC28` · 20% pink `#F458A8`), navy command bar (`#102A3C`) consistent across themes, subtle geometric grid + corner diagonal ribbons keeping the central ~75% calm and legible.
- **Forbidden regressions**: never reintroduce legacy Endfield colors (`#FFFA00`, `#FF00F0`, `#00FFA2`, `#F4F4F2`, `#161616`, `#191919`, neutral pure grays) or legacy emerald page washes.
- **Token parity**: keep hex literals in `PALETTE` inside `web/src/theme/ThemeProvider.tsx` synchronized with CSS variables in `web/src/styles/ef/hitomiri.css` (Ant Design derives hover/border tokens from hex literals, not CSS variables).

### 3.2 Minimalist Copy & Branding
- **No descriptive bloat**: keep Net pages terse and operational. Do not add explanatory `lede` paragraphs, tutorial blurbs, marketing copy, or redundant info `<Alert>` banners. Use crisp headings, short labels, live metrics, concise empty states (`暂无记录`, `暂无卡片`, `暂无登录卡`), validation errors, and confirmation prompts.
- **Branding**: use **HITOMIRI** / **HITOMIRI Net** in all user-facing UI labels, titles, and documentation.
- **App icon**: preserve the packaged-HITOMIRI-style `M` icon set in `web/public/` (`favicon.svg`, `favicon-32x32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) across `web/index.html`, `EfShell.tsx`, and `AuthLayout.tsx`.
- **Responsiveness**: keep layouts functional and overflow-free from `320px` mobile up to desktop in both Light and Dark themes.

---

## 4. Standard Agent Development Workflow

Follow this five-stage loop for every task:

1. **Explore & Scope**
   - Inspect `git status` and read all target files plus relevant shared contracts and existing tests before editing.
   - Check whether the change touches `/1/*` protocol routes, `@myumi/shared` rules, or DB schema (and note any downstream HITOMIRI game client impact).
2. **Design & Isolate**
   - Keep edits strictly within task scope; avoid drive-by refactors or unrelated formatting churn.
   - Never revert or overwrite existing local user changes outside your task scope.
3. **Implement & Synchronize Docs**
   - Update `shared/` contracts first, then `server/` and/or `web/`.
   - Add or update unit/integration tests covering new behavior, edge cases, and regressions.
   - Keep documentation in sync in the same change:
     - Route, auth, rate-limit, or payload changes → update **both** `docs/api.md` and `docs/api.zh-CN.md`.
     - New env vars → update `.env.example`, `README.md`, and `README.zh-CN.md`.
     - New major architectural decisions → add a numbered ADR in `docs/adr/`.
4. **Verify Against Quality Gates**
   Run all applicable checks before reporting completion:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
   - `npm test` runs Vitest across `shared`, `server` (isolated PGlite), and `web` (`jsdom`). No external PostgreSQL service is required.
   - For `web/` visual or layout changes: inspect rendered pages in **both Light and Dark modes** (and narrow mobile width when touching responsive chrome/modals/cards) if a browser preview tool is available.
   - Confirm no unintended files, legacy color literals, or sensitive data entered the diff (`git status`, `git diff --stat`).
5. **Deliver Clearly**
   - Report exact files changed, verification command outcomes (pass/fail + test counts), any visual checks performed, and any follow-up steps (such as running `npm run db:migrate` or updating the HITOMIRI game client).

---

## 5. Git & Commit Conventions

- **Commit format**: Conventional Commits with workspace scope where helpful:
  - `feat(server,shared): ...`
  - `feat(web): ...`
  - `fix(server): ...`
  - `refactor(web): ...`
  - `docs: ...`
  - `test(server): ...`
  - `chore: ...`
- **Atomic commits**: each commit should leave the repository compiling and passing tests. Separate backend/schema, frontend, and documentation commits when practical.
- **Safety boundaries**:
  - Do **not** commit or push unless the user asks you to.
  - Never force-push (`git push --force`), rewrite shared history, or discard uncommitted changes you did not create.
  - Always verify `git status` before staging so `.env`, `.pglite*`, or temporary artifacts are never staged.

---

## 6. Multi-Agent Collaboration Rules

When orchestrating multiple agents or subagents on open-MyUMi:

- **Partition ownership cleanly**: assign non-overlapping write scopes (for example: `shared/` + `server/` vs `web/` vs `docs/`). Land `shared/` contract or schema changes before fanning out dependent consumers.
- **Self-contained task briefs**: every delegated task specification must define:
  1. Goal and exact editable paths / read-only boundaries.
  2. Relevant invariants from Sections 2–3 (protocol routes, default IDs, HITOMIRI tokens, copy rules).
  3. Concrete verification commands and evidence required before reporting completion.
- **Verify integration**: after workers settle, inspect `git status` and ensure no conflicting edits, missing doc updates, or untested boundaries remain.
