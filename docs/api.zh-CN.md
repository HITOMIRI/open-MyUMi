# open-MyUMi API 参考文档

简体中文 | [English](./api.md)

所有 HTTP 接口均使用 JSON 请求体与响应体（`application/json`）。

- **Web API（`/api/v1/*`）**：使用 `HttpOnly` 会话 Cookie（`SESSION_COOKIE_NAME`，默认 `myumi_session`），错误响应格式统一为：
  ```json
  { "error": { "code": "error_code", "message": "可读错误信息" } }
  ```
- **HITOMIRI 游戏协议（`/1/*`）**：采用扁平 JSON 响应，通过 `result` 字段表示业务状态（`"ok"`、`"bad"`、`"card_not_found"`、`"card_disabled"`、`"card_dup_login"`、`"profile_incomplete"`、`"qr_expired"`、`"qr_consumed"`）。

---

## 1. 健康检查与就绪探针

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| `GET` | `/api/v1/health` | 无 | 存活检查，返回 `{ ok: true, service: "myumi", time }`。 |
| `GET` | `/api/v1/ready` | 无 | 数据库就绪检查（`SELECT 1`），正常返回 `200 { ok: true }`，异常返回 `503 { ok: false, error }`。 |

---

## 2. Web 账号认证

| 方法 | 路径 | 鉴权 | 限流 | 说明 |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | 无 | 10 次/分钟 | 提交 `{ email, password }`（密码 `>= 8` 位）注册账号并发送验证令牌，返回 `202 { ok: true }`。 |
| `POST` | `/api/v1/auth/verify-email` | 无 | 20 次/分钟 | 消费邮箱验证令牌 `{ token }` 并标记邮箱已验证，返回 `200 { ok: true }`。 |
| `POST` | `/api/v1/auth/login` | 无 | 20 次/分钟 | 验证 `{ email, password }`、写入会话 Cookie，并返回 `{ user: { id, email, role } }`。 |
| `POST` | `/api/v1/auth/logout` | Cookie | 全局 | 吊销当前 Web 会话并清除 Cookie，返回 `{ ok: true }`。 |
| `GET` | `/api/v1/me` | Cookie | 全局 | 返回当前登录用户信息 `{ user: { id, email, role } }`。 |
| `GET` | `/api/v1/auth/session` | Cookie | 全局 | 校验当前会话 Cookie；失效时清除 Cookie 并返回 `401`。 |
| `POST` | `/api/v1/auth/forgot-password` | 无 | 10 次/分钟 | 为 `{ email }` 签发密码重置令牌（统一返回 `200 { ok: true }`）。 |
| `POST` | `/api/v1/auth/reset-password` | 无 | 20 次/分钟 | 使用 `{ token, password }` 重置密码，返回 `200 { ok: true }`。 |

---

## 3. 卡片管理与二维码登录

除 `/api/v1/login-qr/status` 外，其余接口均需要已登录的 Web 会话 Cookie，并校验卡片归属权。

| 方法 | 路径 | 鉴权 | 限流 | 说明 |
|---|---|---|---|---|
| `GET` | `/api/v1/cards` | Cookie | 全局 | 获取当前账号名下所有卡片：`{ cards: Card[] }`。 |
| `POST` | `/api/v1/cards` | Cookie | 30 次/分钟 | 新增 20 位十六进制 Aime 卡或认领无主卡片（`{ cardUid, label? }`）。新增返回 `201`，已存在/认领返回 `200`，响应 `{ card }`。 |
| `PATCH` | `/api/v1/cards/:cardId` | Cookie | 全局 | 修改卡片 `label` 或 `disabled` 状态，返回 `{ card }`。 |
| `DELETE` | `/api/v1/cards/:cardId` | Cookie | 全局 | 停用卡片（软禁用 `disabledAt = now`），返回 `{ ok: true }`。 |
| `POST` | `/api/v1/cards/:cardId/login-qr` | Cookie | 30 次/分钟 | 为启用中的卡片签发一次性登录二维码令牌，返回 `{ payload, token, expiresAt, statusPath }`。 |
| `GET` | `/api/v1/login-qr/status?token=...` | 无 | 全局 | 轮询二维码状态：`{ status: "pending" | "consumed" | "expired" | "invalid", expiresAt? }`。 |

### Card 数据结构

```json
{
  "id": "uuid",
  "cardUid": "0123456789ABCDEF0123",
  "cardUidDisplay": "0123-4567-89AB-CDEF-0123",
  "label": "主力卡",
  "disabled": false,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

---

## 4. 游玩记录与 B50 Rating

均需要已登录的 Web 会话 Cookie，且目标 `:cardId` 必须归属当前用户。

| 方法 | 路径 | 查询参数 | 说明 |
|---|---|---|---|
| `GET` | `/api/v1/cards/:cardId/plays` | `limit`（1–500，默认 `50`）、`offset`（`>= 0`） | 按时间倒序分页返回最近逐局游玩历史：`{ total, hasMore, plays }`。 |
| `GET` | `/api/v1/cards/:cardId/records` | `limit`（1–500，默认 `100`）、`offset`（`>= 0`） | 按 `(musicId, musicDiff)` 分页返回最佳成绩：`{ total, hasMore, records }`。 |
| `GET` | `/api/v1/cards/:cardId/rating` | 无 | 返回 B50 Rating 汇总与明细：`{ playerRating, playerMaxRating, playerLevel, playCount, total, entries }`。 |

---

## 5. HITOMIRI 游戏协议（`/1/*`）

### 5.1 用户会话（`/1/user/*`）

| 方法 | 路径 | 限流 | 请求体 | 响应说明 |
|---|---|---|---|---|
| `POST` | `/1/user/login` | 60 次/分钟 | `{ code, nw_token? }` | 新卡或尚未完成初始化时返回 `{ result: "ok", setup_required: true, card_uid, profile }`；否则吊销该卡旧会话并签发新会话 `{ result: "ok", token, user_id, card_id, expires_at }`。 |
| `POST` | `/1/user/qr-login` | 60 次/分钟 | `{ qr_token, nw_token? }` | 原子消费一次性二维码令牌（异常时返回 `qr_consumed` / `qr_expired` / `bad`）；成功时返回 `setup_required: true` 或完整会话响应。 |
| `POST` | `/1/user/logout` | 全局 | `{ token, nw_token? }` | 吊销当前游戏会话，返回 `{ result: "ok" }`。 |

### 5.2 档案与游戏设置（`/1/hitomiri/*`）

| 方法 | 路径 | 鉴权 | 请求体 | 响应说明 |
|---|---|---|---|---|
| `POST` | `/1/hitomiri/setupProfile` | 卡号（30 次/分钟） | `{ card_uid, data }` | 完成新卡建档（要求 `setupComplete: true` 且 `playerName` 非空），初始化默认设置与默认角色 `HITOMIRI/hitori`，并签发会话 `{ result: "ok", token, user_id, card_id, card_uid, expires_at }`。已完成建档的卡会返回 `card_dup_login`。 |
| `POST` | `/1/hitomiri/getProfile` | 游戏 `token` | `{ token, nw_token? }` | 返回扁平化玩家档案字段，以及 `result: "ok"`、`setupRequired`、`setupComplete`。 |
| `POST` | `/1/hitomiri/setProfile` | 游戏 `token` | `{ token, data }` | 更新强类型档案列（`lastMusicId` 会自动归一化前缀），返回 `{ result: "ok" }`。 |
| `POST` | `/1/hitomiri/getOptions` | 游戏 `token` | `{ token, nw_token? }` | 返回 `result: "ok"` 与全部强类型游戏设置列（或 `DEFAULT_GAME_OPTIONS`）。 |
| `POST` | `/1/hitomiri/setOptions` | 游戏 `token` | `{ token, data }` | 更新强类型游戏设置列（要求已完成建档），返回 `{ result: "ok" }`。 |

### 5.3 成绩、组曲、定数同步与角色状态（`/1/hitomiri/*`）

以下接口均需携带有效游戏会话 `token`，写入类接口同时要求已完成建档。

| 方法 | 路径 | 请求体 | 响应说明 |
|---|---|---|---|
| `POST` | `/1/hitomiri/getRecords` | `{ token }` | 返回 `{ result: "ok", table: [...] }`，包含每首曲目各难度的最佳成绩。 |
| `POST` | `/1/hitomiri/setRecord` | `{ token, data }` | 提交单曲游玩记录（含 `musicId`，基于 `playId` 幂等去重，同步写入 `music_play_records`、合并 `music_records` 并保存客户端上报的 `playerLevel`/`playerRating`/`playerMaxRating`），或提交单条组曲汇总（含 `courseId`）。 |
| `POST` | `/1/hitomiri/getCourseRecords` | `{ token }` | 返回 `{ result: "ok", table: [...] }`，包含组曲最佳成绩。 |
| `POST` | `/1/hitomiri/setCourseRecord` | `{ token, courseId, trackCount, tracks, playerLevel?, playerRating?, playerMaxRating? }` | 事务内批量写入组曲各曲目记录、合并组曲总成绩并更新客户端上报的玩家数值。返回 `{ result: "ok", courseId, tracks, playerLevel, playerRating, playerMaxRating }`。 |
| `POST` | `/1/hitomiri/syncChartConstants` | `{ token, data: [{ musicId, musicDiff, chartConstant }] }` | 以客户端值为准覆盖已存最佳记录的 `chartConstant`，返回 `{ result: "ok", updated }`。 |
| `POST` | `/1/hitomiri/getCharaStates` | `{ token }` | 返回 `{ result: "ok", table: [...] }`，包含各角色养成状态。 |
| `POST` | `/1/hitomiri/setCharaState` | `{ token, data: { charaId, rank, exp, skillId, transIdx } }` | 新增或更新角色状态，返回 `{ result: "ok", charaId }`。 |

---

## 6. 协议约定说明

- **曲目 ID 归一化**：带有历史曲包或临时前缀的 `musicId`（例如 `"A283:2999"` 或 `":/m.../A001:3021"`）在成绩上报、定数同步与 `lastMusicId` 保存时统一提取最后一个冒号右侧的数字（`"2999"`、`"3021"`）。
- **客户端主导数值（[ADR 0001](./adr/0001-myumi-typed-player-state.md)）**：游戏客户端上报的 `playerLevel`、`playerRating` 与 `playerMaxRating` 将直接落库，服务端不做反作弊覆盖。
- **全局限流**：除上表标注的接口级限流外，全局默认限制每 IP 每分钟 `300` 次请求。
