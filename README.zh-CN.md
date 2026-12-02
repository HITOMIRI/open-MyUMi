# open-MyUMi

简体中文 | [English](./README.md)

**HITOMIRI** 的开源核心服务端与 **HITOMIRI Net** 网页端。

open-MyUMi 提供 Web 账号认证、Aime 卡片管理与二维码登录、玩家档案与设置持久化、游玩历史与最佳成绩聚合、B50 Rating 计算，以及完整的 HITOMIRI 单机游戏协议（`/1/user/*` 与 `/1/hitomiri/*`）。

---

## 核心功能

- **Web 账号认证**：邮箱注册、邮箱验证、密码重置以及 `HttpOnly` Cookie 会话管理（`/api/v1/auth/*`、`/api/v1/me`）。
- **Aime 卡片与二维码登录**：新增、认领、重命名、停用/启用 20 位十六进制 Aime 卡片，并生成短时效一次性 `myumi://login` 登录二维码。
- **HITOMIRI 游戏协议（`/1/*`）**：
  - 刷卡登录、扫码登录、单卡单活会话与登出（`/1/user/*`）。
  - 强类型玩家档案与游戏设置，默认角色为 `HITOMIRI/hitori`（`/1/hitomiri/*`）。
  - 基于 `playId` 幂等去重的游玩历史记录、单曲最高分汇总、组曲成绩、谱面定数同步与角色状态存储。
- **HITOMIRI Net 网页端**：响应式亮色/暗色主题控制台，包含总览（`/overview`）、卡片与二维码（`/cards`）、最近/全部记录（`/scores`）及 B50 Rating（`/rating`）。
- **灵活的数据库后端**：生产环境使用 PostgreSQL（`postgres` + Drizzle ORM），本地开发与自动化测试支持零配置内嵌 PGlite（`@electric-sql/pglite`）。
- **结构化日志与脱敏**：基于 Pino 的请求日志，并在写入 `api_request_logs` 前自动对敏感字段脱敏，同时记录核心 `audit_events`。

---

## 仓库结构

| 工作区 | 路径 | 说明 |
|---|---|---|
| `@myumi/shared` | `shared/` | 无运行时依赖的纯逻辑契约、档案/设置默认值、Aime 卡号与二维码工具、B50 Rating 计算。 |
| `@myumi/server` | `server/` | Fastify 5 + TypeBox + Drizzle ORM 后端、SQL 迁移文件（`server/drizzle/`）与 PGlite 集成测试。 |
| `@myumi/web` | `web/` | React 18 + Vite 5 + React Router 6 + Ant Design 6 构建的 HITOMIRI Net 单页应用。 |
| 文档与运维 | `docs/`、`deploy/`、`tools/` | 中英文 API 文档（`docs/api.zh-CN.md`、`docs/api.md`）、架构决策记录（`docs/adr/`）、Nginx/systemd/备份模板（`deploy/`）及发布打包脚本（`tools/package-release.mjs`）。 |

---

## 环境要求

- **Node.js** `22+` 与 **npm** `10+`
- 生产环境需要 **PostgreSQL** `15+`（本地开发可直接使用 PGlite，无需安装数据库）

---

## 快速开始

### 1. 安装依赖

```bash
git clone https://github.com/HITOMIRI/open-MyUMi.git
cd open-MyUMi
npm install
```

### 2. 配置环境变量

从示例文件复制 `.env`：

```bash
cp .env.example .env
```

如需在不安装 PostgreSQL 的情况下快速本地启动，可将数据库驱动切换为 PGlite：

```dotenv
DATABASE_DRIVER=pglite
PGLITE_DATA_DIR=.pglite-dev
```

`SMTP_URL` 留空时，注册验证链接与密码重置链接会直接输出到服务端日志中。

### 3. 执行数据库迁移（PostgreSQL）

PGlite 会在启动时自动执行迁移；使用 PostgreSQL 时先运行：

```bash
npm run db:migrate
```

### 4. 启动本地开发环境

```bash
npm run dev
```

- 后端 API：`http://127.0.0.1:3210`
- 前端网页（Vite 开发服务器，自动代理 `/api` 与 `/1`）：`http://127.0.0.1:5173`

> **PGlite 提示**：`DATABASE_DRIVER=pglite` 同一时刻只允许一个进程打开 `PGLITE_DATA_DIR`。`npm run dev` 运行期间请勿从其他进程直接打开 `.pglite-dev`。

---

## 常用脚本

| 命令 | 说明 |
|---|---|
| `npm run dev` | 构建 `@myumi/shared` 并以监听模式同时启动服务端与前端。 |
| `npm run typecheck` | 构建 `@myumi/shared` 并对 `@myumi/server` 与 `@myumi/web` 做类型检查。 |
| `npm test` | 运行 `shared`、`server`（隔离 PGlite）与 `web`（`jsdom`）全部 Vitest 测试。 |
| `npm run build` | 按依赖顺序构建 `shared`、`web` 与 `server` 生产产物。 |
| `npm run db:generate` | 根据 `server/src/db/schema.ts` 生成新的 Drizzle SQL 迁移文件。 |
| `npm run db:migrate` | 向 PostgreSQL 应用待执行的 Drizzle SQL 迁移。 |
| `npm run package:release` | 构建并打包生产环境发布归档至 `artifacts/`。 |
| `npm run package:uat` | 构建并打包 UAT 环境发布归档至 `artifacts/`。 |

---

## 环境变量说明

| 变量 | 默认值 | 说明 |
|---|---|---|
| `NODE_ENV` | `development` | 运行环境：`development`、`test` 或 `production`。 |
| `HOST` | `127.0.0.1` | HTTP 绑定地址（容器或外部直连时设为 `0.0.0.0`）。 |
| `PORT` | `3210` | HTTP 监听端口。 |
| `DATABASE_DRIVER` | `postgres` | 数据库驱动：`postgres` 或 `pglite`。 |
| `DATABASE_URL` | `postgres://myumi:myumi@127.0.0.1:5432/myumi` | PostgreSQL 连接串。 |
| `PGLITE_DATA_DIR` | `.pglite` | `DATABASE_DRIVER=pglite` 时的数据目录。 |
| `APP_ORIGIN` | `http://127.0.0.1:5173` | Web 前端来源，用于 CORS 校验。 |
| `GAME_ALLOWED_ORIGINS` | 本地 Tauri 来源 | 允许访问的 HITOMIRI 游戏客户端来源列表（逗号分隔）。 |
| `PUBLIC_BASE_URL` | `http://127.0.0.1:3210` | 对外公开访问地址，用于拼接邮件中的验证/重置链接。 |
| `SESSION_COOKIE_NAME` | `myumi_session` | Web 会话 Cookie 名称。 |
| `SESSION_TTL_SECONDS` | `2592000` | Web 会话有效期（秒，默认 30 天）。 |
| `GAME_SESSION_TTL_SECONDS` | `86400` | 游戏客户端会话有效期（秒，默认 24 小时）。 |
| `QR_TTL_SECONDS` | `120` | 登录二维码有效期（秒）。 |
| `EMAIL_TOKEN_TTL_SECONDS` | `1800` | 邮箱验证与密码重置令牌有效期（秒，默认 30 分钟）。 |
| `SMTP_URL` | *(空)* | 可选 SMTP 连接地址（如 `smtps://...`）；留空时将链接打印至日志。 |
| `SMTP_FROM` | `MyUMi <no-reply@example.com>` | 邮件发件人显示名与邮箱。 |
| `TRUST_PROXY` | `false` | 位于 Nginx 等可信反向代理后时设为 `true`。 |
| `LOG_LEVEL` | `info` | Pino 日志级别（`trace`/`debug`/`info`/`warn`/`error`/`fatal`）。 |
| `LOG_FORMAT` | `pretty` | `pretty`（单行人类可读）或 `json`（NDJSON）。 |

---

## 生产部署

1. 执行构建或发布打包：
   ```bash
   npm run build
   # 或生成独立发布包：
   npm run package:release
   ```
2. 准备 PostgreSQL，并参考 `.env.example` 配置 `/etc/myumi/myumi.env`（设置 `NODE_ENV=production`、`TRUST_PROXY=true` 以及真实的 `DATABASE_URL`、`APP_ORIGIN`、`PUBLIC_BASE_URL`、`SMTP_URL`）。
3. 执行生产数据库迁移：
   ```bash
   npm run db:migrate:prod -w @myumi/server
   ```
4. 参考 [`deploy/`](./deploy/) 中的模板完成托管与备份：
   - [`deploy/myumi.service`](./deploy/myumi.service) — systemd 服务配置
   - [`deploy/nginx.conf`](./deploy/nginx.conf) — Nginx HTTPS 反向代理配置
   - [`deploy/backup.sh`](./deploy/backup.sh) — `pg_dump` 定时备份脚本

---

## 文档与贡献规范

- **API 参考文档**：[简体中文 (`docs/api.zh-CN.md`)](./docs/api.zh-CN.md) | [English (`docs/api.md`)](./docs/api.md)
- **架构决策记录（ADR）**：[`docs/adr/0001-myumi-typed-player-state.md`](./docs/adr/0001-myumi-typed-player-state.md)
- **Agent 与贡献者开发范式**：[`AGENTS.md`](./AGENTS.md) — 涵盖 Monorepo 构建顺序、ESM 与协议不变量、Drizzle 迁移规范、HITOMIRI 设计令牌、质量门禁（`npm run typecheck`、`npm test`、`npm run build`）及 Git 提交约定。
