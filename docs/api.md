# open-MyUMi API Reference

[简体中文](./api.zh-CN.md) | English

All HTTP endpoints use JSON request and response bodies (`application/json`).

- **Web API (`/api/v1/*`)**: Uses `HttpOnly` session cookies (`SESSION_COOKIE_NAME`, default `myumi_session`) and structured errors:
  ```json
  { "error": { "code": "error_code", "message": "Human readable message" } }
  ```
- **HITOMIRI Game Protocol (`/1/*`)**: Uses flat JSON responses with a `result` status string (`"ok"`, `"bad"`, `"card_not_found"`, `"card_disabled"`, `"card_dup_login"`, `"profile_incomplete"`, `"qr_expired"`, `"qr_consumed"`).

---

## 1. Health & Readiness

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | None | Liveness probe returning `{ ok: true, service: "myumi", time }`. |
| `GET` | `/api/v1/ready` | None | Database readiness check (`SELECT 1`). Returns `200 { ok: true }` or `503 { ok: false, error }`. |

---

## 2. Web Account Authentication

| Method | Path | Auth | Rate Limit | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | None | 10 / min | Register an email + password (`>= 8` chars) and send a verification token. Returns `202 { ok: true }`. |
| `POST` | `/api/v1/auth/verify-email` | None | 20 / min | Consume a verification token `{ token }` and mark email verified. Returns `200 { ok: true }`. |
| `POST` | `/api/v1/auth/login` | None | 20 / min | Authenticate `{ email, password }`, set session cookie, and return `{ user: { id, email, role } }`. |
| `POST` | `/api/v1/auth/logout` | Cookie | Global | Revoke current web session and clear cookie. Returns `{ ok: true }`. |
| `GET` | `/api/v1/me` | Cookie | Global | Return the signed-in user `{ user: { id, email, role } }`. |
| `GET` | `/api/v1/auth/session` | Cookie | Global | Validate current cookie; clears invalid cookies and returns `401` if unauthenticated. |
| `POST` | `/api/v1/auth/forgot-password` | None | 10 / min | Issue a password-reset token for `{ email }` (always returns `200 { ok: true }`). |
| `POST` | `/api/v1/auth/reset-password` | None | 20 / min | Reset password with `{ token, password }`. Returns `200 { ok: true }`. |

---

## 3. Cards & Login QR

All endpoints except `/api/v1/login-qr/status` require an authenticated web session cookie and enforce card ownership.

| Method | Path | Auth | Rate Limit | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/cards` | Cookie | Global | List cards owned by the signed-in user: `{ cards: Card[] }`. |
| `POST` | `/api/v1/cards` | Cookie | 30 / min | Register a new 20-hex Aime card or claim an unowned card (`{ cardUid, label? }`). Returns `201` (new) or `200` (existing/claimed) `{ card }`. |
| `PATCH` | `/api/v1/cards/:cardId` | Cookie | Global | Update card `label` and/or `disabled` state. Returns `{ card }`. |
| `DELETE` | `/api/v1/cards/:cardId` | Cookie | Global | Soft-disable an owned card (`disabledAt = now`). Returns `{ ok: true }`. |
| `POST` | `/api/v1/cards/:cardId/login-qr` | Cookie | 30 / min | Mint a single-use QR login token for an enabled card. Returns `{ payload, token, expiresAt, statusPath }`. |
| `GET` | `/api/v1/login-qr/status?token=...` | None | Global | Poll QR token status: `{ status: "pending" | "consumed" | "expired" | "invalid", expiresAt? }`. |

### Card Shape

```json
{
  "id": "uuid",
  "cardUid": "0123456789ABCDEF0123",
  "cardUidDisplay": "0123-4567-89AB-CDEF-0123",
  "label": "Main card",
  "disabled": false,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

---

## 4. Card Records & B50 Rating

Requires an authenticated web session cookie; the target `:cardId` must belong to the current user.

| Method | Path | Query Params | Description |
|---|---|---|---|
| `GET` | `/api/v1/cards/:cardId/plays` | `limit` (1–500, default `50`), `offset` (`>= 0`) | Paginated recent play history ordered newest first: `{ total, hasMore, plays }`. |
| `GET` | `/api/v1/cards/:cardId/records` | `limit` (1–500, default `100`), `offset` (`>= 0`) | Paginated best records per `(musicId, musicDiff)`: `{ total, hasMore, records }`. |
| `GET` | `/api/v1/cards/:cardId/rating` | None | Top-50 (B50) rating breakdown: `{ playerRating, playerMaxRating, playerLevel, playCount, total, entries }`. |

---

## 5. HITOMIRI Game Protocol (`/1/*`)

### 5.1 User Session (`/1/user/*`)

| Method | Path | Rate Limit | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/1/user/login` | 60 / min | `{ code, nw_token? }` | If card is new or profile setup is incomplete: `{ result: "ok", setup_required: true, card_uid, profile }`. Otherwise revokes prior sessions for the card and returns `{ result: "ok", token, user_id, card_id, expires_at }`. |
| `POST` | `/1/user/qr-login` | 60 / min | `{ qr_token, nw_token? }` | Atomically consumes a QR token (`qr_consumed` / `qr_expired` / `bad` on failure). Returns either `setup_required: true` or `{ result: "ok", token, user_id, card_id, expires_at }`. |
| `POST` | `/1/user/logout` | Global | `{ token, nw_token? }` | Revokes the active game session. Returns `{ result: "ok" }`. |

### 5.2 Profile & Options (`/1/hitomiri/*`)

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/1/hitomiri/setupProfile` | Card UID (30 / min) | `{ card_uid, data }` | Completes initial card/profile creation (`setupComplete: true` and non-empty `playerName` required), initializes default options and default character `HITOMIRI/hitori`, and issues a session `{ result: "ok", token, user_id, card_id, card_uid, expires_at }`. Rejects already-initialized cards with `card_dup_login`. |
| `POST` | `/1/hitomiri/getProfile` | Game `token` | `{ token, nw_token? }` | Returns flat profile fields plus `result: "ok"`, `setupRequired`, and `setupComplete`. |
| `POST` | `/1/hitomiri/setProfile` | Game `token` | `{ token, data }` | Updates typed profile columns (`lastMusicId` prefixes are normalized). Returns `{ result: "ok" }`. |
| `POST` | `/1/hitomiri/getOptions` | Game `token` | `{ token, nw_token? }` | Returns `result: "ok"` merged with all typed game option columns (or `DEFAULT_GAME_OPTIONS`). |
| `POST` | `/1/hitomiri/setOptions` | Game `token` | `{ token, data }` | Updates typed game option columns (requires completed profile). Returns `{ result: "ok" }`. |

### 5.3 Records, Courses, Chart Constants & Characters (`/1/hitomiri/*`)

All endpoints below require a valid game session `token`; mutating record/character endpoints also require a completed profile.

| Method | Path | Request Body | Response |
|---|---|---|---|
| `POST` | `/1/hitomiri/getRecords` | `{ token }` | Returns `{ result: "ok", table: [...] }` of best records per `(musicId, musicDiff)`. |
| `POST` | `/1/hitomiri/setRecord` | `{ token, data }` | Submits a single-track play (with `musicId`, idempotent on `playId`, updates `music_play_records` + best `music_records` + client-submitted `playerLevel`/`playerRating`/`playerMaxRating`) or a standalone course summary (with `courseId`). Returns `{ result: "ok", musicId, playId, duplicate, isNewRecord, playerLevel, playerRating, playerMaxRating }` or `{ result: "ok", courseId }`. |
| `POST` | `/1/hitomiri/getCourseRecords` | `{ token }` | Returns `{ result: "ok", table: [...] }` of course best records. |
| `POST` | `/1/hitomiri/setCourseRecord` | `{ token, courseId, trackCount, tracks, playerLevel?, playerRating?, playerMaxRating? }` | Atomically writes all track plays, merges the aggregate course best record, and updates client-submitted player stats. Returns `{ result: "ok", courseId, tracks, playerLevel, playerRating, playerMaxRating }`. |
| `POST` | `/1/hitomiri/syncChartConstants` | `{ token, data: [{ musicId, musicDiff, chartConstant }] }` | Overwrites stored `chartConstant` on matching best records when changed. Returns `{ result: "ok", updated }`. |
| `POST` | `/1/hitomiri/getCharaStates` | `{ token }` | Returns `{ result: "ok", table: [...] }` of character progression states. |
| `POST` | `/1/hitomiri/setCharaState` | `{ token, data: { charaId, rank, exp, skillId, transIdx } }` | Upserts a character state row. Returns `{ result: "ok", charaId }`. |

---

## 6. Protocol Notes

- **Music ID Normalization**: Prefixed legacy IDs such as `"A283:2999"` or `":/m.../A001:3021"` are normalized to the trailing numeric ID (`"2999"`, `"3021"`) across record submission, chart constant sync, and `lastMusicId`.
- **Client-Owned Stats ([ADR 0001](./adr/0001-myumi-typed-player-state.md))**: `playerLevel`, `playerRating`, and `playerMaxRating` submitted by the game client are persisted directly without server-side anti-cheat overrides.
- **Global Rate Limit**: `300` requests per minute per IP in addition to the stricter per-route limits listed above.
