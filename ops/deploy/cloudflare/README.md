# Cloudflare Pages 部署与运维说明

本站托管在 **Cloudflare Pages**：构建产物 `dist/` 是纯静态文件，由 Pages 在全球边缘分发。
**交互数据存放在 Cloudflare D1，统一用 Wrangler CLI 保存与读写。**

职责边界先说清楚，避免误判：

| 层 | 由谁负责 | 说明 |
|---|---|---|
| 页面与内容 | Astro 静态构建 → `dist/` | 静态页面不接数据库；`npm run build` 后即可部署 |
| 询盘 API | Cloudflare Pages Functions（`functions/api/inquiry.ts`） | 动态 POST 端点：服务端校验后写入 D1，再异步邮件通知；不引入 SSR adapter |
| 托管、HTTPS、CDN、回滚 | Cloudflare Pages | 自动证书、预览部署、按部署版本回滚，无需管理服务器 |
| 路由规则 | `public/_headers` / `public/_redirects` | 缓存头、404 直访、旧链接 301，随产物一起上传；型号旧路径 301 由构建期追加到 `dist/_redirects`，尾斜杠由 Pages 默认补齐 |
| 交互数据 | Cloudflare D1（binding `DB`） | 询盘由 API 自动写入；运维用 `wrangler d1` 查询、导出、迁移、备份 |
| 静态资产（图片 / PDF） | `apps/<id>/public/` → 随 `dist/` 发布 | 始终由 Pages 静态托管，**不迁往 Workers KV / R2**；见 `docs/开发框架设计.md` §7.5 |
| 缓存数据（未来预留） | Workers KV（当前未接入） | 仅缓存可重建的派生数据，业务不依赖 KV；前置条件见 `docs/kv-migration-prerequisites.md` |

> 存储选型：静态资产现在且默认由 `public/` 静态托管，**Workers KV 不用于存放静态文件**，也**不采用 R2 对象存储**。若将来引入 KV，只作为缓存数据层且当前不嵌入业务：无 KV binding、无运行时读写代码。
>
> 询价页 `src/components/pages/QuoteBody.astro` 通过 `fetch POST /api/inquiry` 提交到 Pages Functions，
> 服务端校验后写入 D1，再异步发邮件通知（失败只标记状态、不丢线索）。详见 `docs/adr/0001-pages-functions-inquiry.md`。
> D1 表结构由 `ops/migrations/` 版本化管理，运维仍可用 Wrangler CLI 查询与导出。

---

## 1. 环境配置

### 1.1 本地

- Node 版本以 `.nvmrc` 为准：先 `nvm use`（或 fnm / volta）；低于 Astro 7 的 `engines` 下限会直接拒绝构建。
- `npm ci` 安装依赖，`wrangler` 已在 `devDependencies`，无需全局安装。
- 登录 Cloudflare：

```sh
npx wrangler login
```

CI 环境改用环境变量，不要写进仓库（`.env` 已在 `.gitignore` 中）：

| 变量 | 用途 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | 具备「Cloudflare Pages: Edit」「D1: Edit」权限的 API Token |
| `CLOUDFLARE_ACCOUNT_ID` | 账户 ID，`wrangler whoami` 可查 |

### 1.2 `wrangler.toml`（每 app 一份）

本仓是多 app 脚手架：每个 app 在 `apps/<id>/` 下有自己的 `wrangler.toml`，是该 app 的 Pages 项目与 D1 的**唯一事实源**。默认 app `industry` 的在 `apps/industry/wrangler.toml`。多 Pages 项目要求 `name` 全仓唯一、各自从自己的 Root 读配置——这是 Cloudflare 的规定，不是可选项。

| 字段 | 值（industry） | 上线前 |
|---|---|---|
| `name` | `industry` | Pages 项目名（新资源与 app id 同名）；每 app 唯一 |
| `pages_build_output_dir` | `dist` | 不要改，相对该 app 根目录（Root）指向 Astro 产物 |
| `compatibility_date` | `2025-01-01` | 一般不动 |
| `[[d1_databases]].database_name` | `industry` | D1 库名（新资源与 app id 同名）；每 app 独立库 |
| `[[d1_databases]].database_id` | 已回填真实 ID | production / 本地 D1；换库或重建后必须同步更新；全零会导致 Function 发布失败（`Error 8000022`）。**同一 `database_id` 不得被两个 app 复用**（会串盘），未建库的 app 保留全零占位，由第 2 步的脚本替换 |

`binding = "DB"` 已由 Pages Functions（询盘 API）使用；静态页面本身不读它。五个运行期敏感键（`TURNSTILE_SECRET` 与 Email Sending 的 `CF_EMAIL_TOKEN` / `CF_ACCOUNT_ID` / `MAIL_FROM` / `MAIL_TO`）只作为 Pages Secrets + 本地 `.dev.vars` 管理，**不得写进 `[vars]`**：变量名与 Secret 共用 binding 命名空间，同名 var 会替换并删除线上 Secret（部署不会报错），不是「Secret 覆盖 var」。新增 app 走 `add-app` 技能生成自己的 wrangler.toml。D1 只有一份，本地与 Pages 部署共用同一绑定；`wrangler pages secret put` 没有 `--env`，Secrets 的 production / preview 区分需在 Dashboard 配置。

### 1.3 创建 Pages 项目

**统一发布方式**：当前生产发版走 **Git 集成自动构建**——push 到 `main` 后 Cloudflare 云端 build + deploy（见文末「预览与回滚」）。本地 `npm run deploy`（默认 industry，或 `npm run deploy:all` / `npm run deploy -- --app <id>`）由 Wrangler 把 `dist/` 直接上传，仅作无 Git 集成时的备用路径，不作为常规发布方式。

**发布模型**：`main` 的 push 即生产部署触发动作。`main` 已由公有库服务端分支保护守住（要求 PR + 必需检查 + 审批、禁止直接 push），CI 构成服务端合并门禁。`.github/workflows/release.yml`（`workflow_dispatch`）定位为**发布前检查闸门**——合并/推送前手动触发、执行严格阻断检查并走 `production` Environment 审批，但不直接部署。**必须从 `main` ref 触发**（非 main 首步直接失败），闸门日志记录被检查的 `GATE_SHA`；通过只对该 SHA 有效，合并前须核对 main 未前进，前进则重跑。因此须先完成 `docs/production-acceptance.md` 的真实环境验收，再合并到 `main`；云端保护规则启用与核对见 `docs/改进计划.md` R13。

Git 集成下**每个 app 建一个 Pages 项目**，配置：

| 配置项 | 值 |
|---|---|
| Build command | Root=app 目录时用 `cd ../.. && npm ci && cd apps/<id> && npm run build`（**不要传 `--app`**：app 的 `build` 是 `npm run check && astro build`，额外参数会追到 `astro build` 而非根级 `run.mjs` 分发器；`astro.config.mjs` 已硬编码该 app）。若 Root 设为仓库根，则用 `npm ci && npm run build -- --app <id>`。依赖与唯一 lockfile 在仓库根，必须根安装；`<id>`=industry 时照填。 |
| Build output directory | 由该 app 的 `wrangler.toml` 的 `pages_build_output_dir = "dist"` 指定（相对 Root）；控制台该字段锁定并提示「在 wrangler.toml 中修改」属正常 |
| 构建环境变量 `SKIP_DEPENDENCY_INSTALL` | `1`：关掉 Cloudflare 在 Root 目录的自动依赖安装——该目录没有 lockfile，自动安装拿不到仓库根 `package-lock.json` 锁定的依赖树；依赖统一由 Build command 里的 `cd ../.. && npm ci` 在仓库根安装 |
| 构建环境变量 `NODE_VERSION` | 以仓库根 `.nvmrc` 为准（`NODE_VERSION` 填同一版本）；Root 设为 app 目录后 Cloudflare 在该目录找不到根 `.nvmrc`，不显式指定会使用镜像默认版本，可能与 Astro 的 Node 要求不符 |
| Root directory | `apps/<id>/`（industry 为 `apps/industry/`） |
| Build watch paths | include：`apps/<id>/*`、`packages/*`、`package.json`、`package-lock.json`、`.nvmrc`、`.node-version`；exclude：另一个 app 的 `apps/<id>/*`。`*` 跨目录匹配，不用 `**`。app 内改动只发本站，共享底座/根依赖两站都发，纯文档改动都不发 |
| 生产分支 | `main` |
| 框架预设 | 无（上面两项已手动指定，无需预设） |
| 构建环境变量 `PUBLIC_TURNSTILE_SITE_KEY` | Turnstile 公开 site key（不是密钥）；注入前端 widget，留空则不渲染。构建期变量，不放 Pages Secrets；本地开发写在 `.env`（已 gitignore） |

**Build watch paths 的 Dashboard 操作步骤**（该字段只在控制台配置，API 不暴露；两个项目各做一次）：

1. Cloudflare Dashboard → **Workers & Pages** → 选择目标项目（`industry` / `beauty`）。
2. **Settings → Build → 构建监视路径 / Build watch paths**。
3. 在「包括路径 / Include paths」末尾添加 `.node-version`，确认完整列表为 `apps/<id>/*`、`packages/*`、`package.json`、`package-lock.json`、`.nvmrc`、`.node-version`（用 `*` 不用 `**`）。
4. 「排除路径 / Exclude paths」保持另一个 app 的 `apps/<id>/*` 不变。
5. 保存后重新打开设置页确认 `.node-version` 已列出；**不要为验证而改 `.node-version` 文件**（会真实触发两站重建）。

> 2026-12-19 截图核实：两站 include 已含 `.nvmrc` 但缺 `.node-version`。构建变量 `NODE_VERSION` 已以 `.nvmrc` 为准，故这是与上表配置对齐的预防性补齐，不影响现有构建行为。

**Git 集成的 Functions 与 D1 入口在该 app 目录**：Root=`apps/<id>/` 时 Cloudflare 从该目录找 `functions/` 与 `wrangler.toml`，两者都是该 app 的**唯一事实源**：

- `apps/<id>/functions/api/inquiry.ts` 是该 app 的 Pages Functions 入口（industry 的实现在此，无根级转出层）。
- `apps/<id>/wrangler.toml` 是该 app 的 Pages 项目与 D1 配置；本地 `npm run deploy -- --app <id>` 经 `run.mjs` 在该 app 目录下执行 `wrangler pages deploy`，从该目录读这份配置（**Pages 命令不支持 `--config` 自定义路径，配置必须在 Root**；`wrangler d1` 等命令则支持 `--config`）。改 D1 / 项目名只改该 app 的这一处。

**Turnstile 配置分两类，勿混**：公开的 site key 是**构建期变量** `PUBLIC_TURNSTILE_SITE_KEY`（Git 集成在 Pages 构建环境变量里配，本地 CLI 在 `.env` 里配），会被打进静态产物；密钥 `TURNSTILE_SECRET` 与邮件四项（`CF_EMAIL_TOKEN` / `CF_ACCOUNT_ID` / `MAIL_FROM` / `MAIL_TO`）是**运行期 Secrets**（见第 2 节，只放 Pages Secrets）。两者来自同一个 Turnstile widget 且必须配套。服务端门禁只看 `TURNSTILE_SECRET` 是否存在（fail-closed）：只配 secret 不配 site key 时 widget 不渲染、请求无 token，服务端直接 **400 拒绝全部询盘**；只配 site key 不配 secret 时服务端 **503 拒绝全部提交**（缺 secret 一律拒绝，不会静默跳过）。任一侧单独存在都不构成真正的人机验证。

**域名来源（`astro.config.mjs`）**：优先级为显式 `SITE_URL` > Pages 自动注入的
`CF_PAGES_URL` > 占位 `example.com`。Pages Git 集成构建**无需手配 `SITE_URL`**——
`CF_PAGES_URL` 是真实的 `*.pages.dev` 域名，可直接通过占位域名守卫；
绑定自定义域后用它作为正式域名来源。若两者都不提供且 `CI=true`，构建守卫会拒绝占位域名而失败
（这是防止带错误 canonical/og:url/sitemap 发布的保护，不是配置错误）。

直传与 Git 集成跑的是同一个 `npm run build`，因此内容体检、链接检查与分语言 404 产物
（`packages/tooling/build-guard.mjs` 挂在 `astro:build:start` / `astro:build:done`）在云端同样生效，
`dist/` 无需额外步骤即可上传。

**Git 集成的环境前提**：`apps/<id>/src/lib/seo/lastmod.ts` 用 `git log` 取逐页 `lastmod`。
若构建环境是浅克隆，需在 Pages 构建配置里关闭浅克隆（或使用完整历史），
否则 `lastmod` 会按设计静默省略——不会报错，但 sitemap 会缺少时间字段。

---

## 2. 首次初始化 D1

> **部署与迁移是两件独立的事**：`npm run deploy` 和 Pages Git 集成都只上传 `dist/`，
> **不会**执行 D1 migration。必须先按本节建表，再发布代码；否则询盘 API 会报
> `D1_ERROR: no such table: inquiries` 并返回 500。迁移文件只追加、不可修改已发布编号：
> `0001`（询盘表）、`0002`（限流计数表）用 `CREATE ... IF NOT EXISTS` 可安全重跑；
> `0003`（通知状态拆分）是 `ALTER TABLE ADD COLUMN`，一次性、不可重跑，执行前须核对列不存在。

可在本机一次完成创建、回填与迁移（推荐）：

```sh
export CLOUDFLARE_API_TOKEN='<token>'
export CLOUDFLARE_ACCOUNT_ID='<account id>'   # token 为 account 级时需要
bash ops/setup-cloudflare.sh
```

该脚本幂等：若目标环境在 `wrangler.toml` 已有真实 `database_id` 就跳过创建；若同名 D1 已存在则复用；
随后按顺序应用 `0001`、`0002`，并对一次性的 `0003` 做 PRAGMA 三态守卫（三列齐全则跳过、全缺则执行一次、部分存在则报错人工核对），最后验证表结构。用 `--app <id>` 指定 app（缺省 industry，DB 名 / Pages 项目名 / 配置路径都从 app-registry 派生）。也可只写线上 Secrets（5 个运行期键，空值跳过）：
`TURNSTILE_SECRET=... CF_EMAIL_TOKEN=... CF_ACCOUNT_ID=... MAIL_FROM=... MAIL_TO=... bash ops/setup-cloudflare.sh --secrets-only`。凭据只从环境变量读取，不入库、不打印。

手动步骤如下（与 §2 脚本做同样的事）。**所有手动 `wrangler` 命令都在仓库根执行并带 `--config apps/<id>/wrangler.toml`**（配置在该 app 目录）。Miniflare 本地状态落在根 `node_modules/.mf/`，已被 gitignore、可再生。

```sh
npx wrangler d1 create industry --config apps/<id>/wrangler.toml
```

把输出里的 `database_id` 回填到 `apps/<id>/wrangler.toml`，然后按顺序执行版本化迁移（DDL 唯一来源是仓库根 `ops/migrations/*.sql`，本文件不再内联建表语句）；`--file` 用仓库根相对路径：

```sh
npx wrangler d1 execute industry --remote --config apps/<id>/wrangler.toml --file=ops/migrations/0001_create_inquiries.sql
npx wrangler d1 execute industry --remote --config apps/<id>/wrangler.toml --file=ops/migrations/0002_add_rate_limit.sql
```

`0003` 是一次性迁移，**执行前先用 `PRAGMA table_info(inquiries);` 核对三列不存在**，再执行：

```sh
npx wrangler d1 execute industry --remote --config apps/<id>/wrangler.toml --file=ops/migrations/0003_add_notification_status.sql
```

迁移只追加、不可变：`0001`（`inquiries` 表，基础列 + `cta_id`）已发布，禁止再改；
`0002`（`rate_limits` 计数表，支撑原子限流）用 `CREATE TABLE / INDEX IF NOT EXISTS`，已建表的库重跑不会破坏数据或结构；
`0003`（`notification_status` / `provider_message_id` / `notification_error` 三列 + 索引）是 `ALTER TABLE ADD COLUMN` 一次性迁移，
不支持 `IF NOT EXISTS`、不可重跑——执行前核对列不存在，执行后核对三列与索引。
新库按序执行一次即可；完整结构在任何写库代码发布前就位，不会出现 `no such table` / `no such column`。

本地演练加 `--local`（数据落在 `.wrangler/`，已忽略）：

```sh
npx wrangler d1 execute industry --local --config apps/<id>/wrangler.toml --file=ops/migrations/0001_create_inquiries.sql
npx wrangler d1 execute industry --local --config apps/<id>/wrangler.toml --file=ops/migrations/0002_add_rate_limit.sql
npx wrangler d1 execute industry --local --config apps/<id>/wrangler.toml --file=ops/migrations/0003_add_notification_status.sql
```

后续 schema 变更一律新增更高编号的迁移文件（如 `0004`），禁止修改已发布的 `0001`/`0002`/`0003`，
也禁止直接在生产库改结构。

**字段映射**（运维录入时按这张表对应，表单字段名与列名不完全同名）：

| 询价表单 `name` | D1 列 | 说明 |
|---|---|---|
| `model` | `model` | 型号编码 |
| `qty` | `qty` | 数量 |
| `conditions` | `conditions` | 工况/交期等条件 |
| `company` | `company` | 公司名 |
| `name` | `contact_name` | 联系人，列名避免与站内其它「名称」混淆 |
| `email` | `email` | 邮箱 |
| `notes` | `notes` | 备注 |
| `source` | `source` | 来源页面路径（表单隐藏字段） |
| `ctaId` | `cta_id` | CTA 归因 id（表单隐藏字段，取自 `?cta=`，缺省为空） |

`locale` 由运维按询盘语言填写；`id` / `created_at` / `status` 由默认值填充，不从表单取。
询盘生命周期 `status`：`new`（已写入待处理）→ `replied`（运营已回复）→ `closed`（已关闭）；
邮件通知状态独立为 `notification_status`：`pending` / `submitted` / `failed` / `config_missing`。
通知失败只写通知状态，线索保持 `status='new'` 不丢；补发成功也**不自动**把 `status` 改为 `replied`，
只有运营实际处理完才改。`cta_id` 只做归因，不是阶段；`?cta=` 不进 sitemap / canonical。
API 受理 ≠ 最终送达，是否到达须查 Email Sending Activity log 与收件箱（见 §9）。

验证建表结果（本地加 `--local`，线上加 `--remote`）：

```sh
npx wrangler d1 execute industry --local --command "SELECT name FROM sqlite_master WHERE type='table';"
```

---

## 3. 部署流程

> **发布前检查**：确认 D1 表已按第 2 节建立（迁移不会随部署自动执行）。
> Pages Git 集成的域名由 `CF_PAGES_URL` 自动提供，无需手配 `SITE_URL`。

```sh
nvm use
npm ci
npm run test:all    # 单测（全 app；固定 vmForks，见 vitest.config.ts）；check / validate / 链接检查已随 npm run build 执行
npm run deploy      # 构建 → wrangler pages deploy
```

`npm run deploy` 展开为：

```sh
npm run build
wrangler pages deploy
```

质量门与执行时机见 `docs/上手指南.md` §2.2；发布时不必重复跑：`npm run build` 内的构建守卫已执行内容体检与链接检查。

`npm run build` 本身已包含**分语言 404 产物的复制**：构建守卫
（`packages/tooling/build-guard.mjs` 的 `astro:build:done`）按 `LOCALES` 把
`dist/<前缀>/404/index.html` 复制成 `dist/<前缀>/404.html`，
供 Pages 按路径前缀就近查找。因此无论本地部署还是云端 Git 构建，
`dist/` 都是可直接上传的完整产物，无需额外钩子或手工步骤；
新增语言时这里也无需改动。详见第 6 节。

首次上线前在 Cloudflare Pages 各环境设置 `SITE_URL=https://<真实域名>` 并绑定自定义域；`astro.config.mjs` 兜底为 `https://<id>.pages.dev`；
`CI=true` 或 `REQUIRE_REAL_DOMAIN=1` 时，仍是 `example.com` 会直接构建失败。

### 预览与回滚

> **当前约定**：本仓以本地 `npm run dev` / `npm run preview` 作为预览方式（见 `docs/上手指南.md` §2.2），**暂不采用 Cloudflare Pages 云端预览部署**。下面云端预览命令仅保留备用，不纳入当前发版流程；生产发版走 Git 集成 push `main`；`release.yml` 仅作发布前检查，不另作部署路径。

```sh
(cd apps/<id> && npx wrangler pages deploy --branch preview)  # 生成独立预览 URL，不影响生产（须在 app 目录执行）
npx wrangler pages deployment list            # 列出历史部署
```

`--branch preview` 只生成预览部署 URL，D1 绑定仍是同一份；Secrets 可在 Dashboard 按 production / preview 分开配置。每次部署是 Pages 的一个不可变版本，控制台可一键回滚；回滚只影响静态产物，D1 数据不受影响。

---

## 4. 交互数据的保存与读写

全部通过 Wrangler CLI，`<DB>` 为 app 同名库（industry / beauty）。

### 写入（保存）

```sh
npx wrangler d1 execute <DB> --remote --command "INSERT INTO inquiries (locale, model, qty, conditions, company, contact_name, email, notes) VALUES ('en','a1','200','FOB Shanghai','ACME','J. Smith','buyer@example.com','Need quote for Q3');"
```

批量导入时把语句写成 `.sql` 文件，用 `--file` 代替 `--command`：

```sh
npx wrangler d1 execute <DB> --remote --file=./inquiries-batch.sql
```

### 读取（查询）

```sh
npx wrangler d1 execute <DB> --remote --command "SELECT id, created_at, model, company, status FROM inquiries ORDER BY created_at DESC LIMIT 20;"
npx wrangler d1 execute <DB> --remote --command "SELECT * FROM inquiries WHERE status='new' AND created_at >= '2026-01-01';"
```

加 `--json` 可把结果交给脚本处理。

### 更新状态 / 导出备份

```sh
npx wrangler d1 execute <DB> --remote --command "UPDATE inquiries SET status='replied' WHERE id=12;"
npx wrangler d1 export <DB> --remote --output=./backup-inquiries.sql
```

导出的 `.sql` 是客户数据，**不要提交进仓库**（`.gitignore` 已忽略 `*.sql`）；恢复用
`wrangler d1 execute <DB> --remote --file=./backup-inquiries.sql`。
建议按固定周期导出并另存到受控位置。

### 受控查询与导出流程（生产询盘）

`inquiries` 表是客户数据，按**最小权限 + 可追溯**原则操作。当前没有内部管理 UI，唯一路径是
Wrangler CLI；若未来新增查看/导出页面，必须先置于 Cloudflare Access 之后（仅放行指定邮箱组），
不得裸挂在 Pages 域名或通过公开 API 暴露 D1 数据。

**前置约束**

- 查询/导出用只具备该 app D1 `Read` 权限的 API Token；状态变更才用 `Edit` 权限，
  部署用 Token 与数据 Token 分开，不共用高权限账号。
- 操作前在工单记录：操作人、app、目的、时间窗、所需字段；写操作与导出须经复核。
- 本地不留长期副本。导出文件或 `--json` 结果只写受控目录，命名含 `<app>-inquiries-<UTC日期>-<操作人>`，
  用完或超过保留期后删除；不要提交仓库、不要发聊天/邮件、不要存个人网盘。

**只读查询（默认）**

`<DB>` 与 `--config` 一律取自该 app 的 `apps/<id>/wrangler.toml`，不按 host/env 猜库。先限定字段与时间窗，
避免 `SELECT *` 拉全量：

```sh
npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml \
  --command "SELECT id, created_at, model, company, status FROM inquiries ORDER BY created_at DESC LIMIT 20;"
npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml \
  --command "SELECT COUNT(*) FROM inquiries WHERE created_at >= '2026-01-01';"
```

**导出**

1. 先用 `SELECT COUNT(*)` 确认范围，再导出到受控目录：

   ```sh
   npx wrangler d1 export <DB> --remote --config apps/<id>/wrangler.toml \
     --output=<受控目录>/<app>-inquiries-<UTC日期>-<操作人>.sql
   ```

2. 记录导出文件的 `sha256` 与工单号；恢复演练按 `docs/runbooks/backup-restore.md` 执行。
3. 用完或超过保留期后安全删除导出文件及临时 `--json` 结果。

**状态变更（须复核）**

- 先 `SELECT` 复核目标行，再带明确主键更新；禁止无边界的批量 `UPDATE` / `DELETE`：

  ```sh
  npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml \
    --command "UPDATE inquiries SET status='replied' WHERE id=12;"
  ```

- 变更后再次 `SELECT` 确认，并在工单记录操作前后状态、执行人与时间。
- 当前 `functions/api/inquiry.ts` 只提供写入端点，不提供读取端点；读取与导出不经过公开路由，
  因此 CLI 流程本身无需走 Cloudflare Access。

### 数据与 schema 回滚

Pages 的部署回滚只影响静态产物，**不会回滚 D1 数据**。表结构 DDL 的唯一来源是
`ops/migrations/*.sql`（`0001` 询盘表、`0002` 限流计数表，只追加不可变），随仓库版本化（§2 只写执行命令）；
若日后改表结构，追加更高编号的迁移文件，禁止修改已发布迁移或直接在生产库改结构。
需要回退数据时，用最近的 `d1 export` 备份文件按上面的 `--file` 命令恢复，
并在操作前先导出一次当前状态。

### 反垃圾与限流边界

- 应用层：`inquiry.ts` 用 `rate_limits` 表按规范邮箱（基于 `RATE_LIMIT_HMAC_SECRET` 的 HMAC-SHA-256 摘要作主键）以单条
  `UPSERT … RETURNING count` 原子统计近 60 秒提交数，阈值 4（超限时 429），消除原「先查后插」竞态；
  去重键含规范邮箱 / 型号 / 数量 / 工况 / 公司 / 备注，5 分钟时间窗；请求体带流式硬上限 16 KB。
  外部调用（Turnstile siteverify / Cloudflare Email Sending）统一 5 秒超时，失败按 fail-closed
  或只写 `notification_status='failed'`（配置缺失写 `config_missing`），线索不丢；409/429 短暂等待后重试一次。
- **已知限制**：限流计数按邮箱哈希，更换邮箱仍可绕过；严格限额依赖边缘策略。并发同邮箱提交
  已在应用层原子化，不再有各自通过计数检查的问题。
- 生产已在 Cloudflare 对 `/api/inquiry` 配置 WAF / Rate Limiting（按 IP + 路径，
  与已启用的 Turnstile 叠加），作为按邮箱计数的补充。两子域同属 `hsyxonline.top` 单个 zone，
  故 **1 条 zone 级规则同时覆盖两站**；规则记入下方台账。
  **口径与现状（X05，2026-12-23 裁决、2026-12-24 落地）**：Free 档每 zone 1 条限流规则
  （10 秒窗口 / 5 次 / 按 IP）；Dashboard 的「速率限制规则」动作**只有「阻止」(Block)**，
  没有 Managed Challenge / 缓解选项，故按 Block 启用。OAuth token 无 rulesets 写权限
  （`10000 Authentication error`），规则由 Dashboard 手动创建；`docs/production-acceptance.md`
  §WAF 边缘限流验证 仅保留指针与验证清单。② 自定义规则与 Bot Fight Mode **暂缓**，
  等有真实流量、收到垃圾询盘或开放索引后再启用。

#### Free 档限制（决定规则形态）

- 自定义规则 **5 条**、限流规则 **1 条**（每个 zone 一份额度；本仓两子域同属 `hsyxonline.top` zone）。
- 限流只支持按路径匹配、按 IP 计数，统计窗口固定 **10 秒**、缓解时长 **10 秒**；不支持 60 秒窗口或按方法计数。
- 速率限制规则的 Dashboard 动作只有 **「阻止」(Block)**，无 Managed Challenge / Log；自定义规则没有 `Log` 动作（仅 Enterprise），试运行可用 **Managed Challenge**。
- Free 只有 Free Managed Ruleset；Cloudflare Managed / OWASP Core 需 Pro。

#### ① 限流规则（已启用；每 zone 1 条，唯一名额给询盘接口）

- [x] 名称 `inquiry-rate-limit`；表达式 `(http.request.uri.path eq "/api/inquiry")`；
  计数依据 **IP**、窗口 **10 秒**、阈值 **5 次**、缓解 **10 秒**；动作 **阻止（Block）**（2026-12-24 Dashboard 启用）。
  > 计数延迟可达数秒，且公司 / NAT 出口 IP 共享计数；阈值不可调过低。这是减速带，不是精确计数器，
  > 权威限额仍是应用层的按邮箱计数。若出现共享出口误伤，可直接在该规则页停用或删除（无需发版）。

#### ② 自定义规则（暂缓；有真实流量或垃圾询盘后再配，每 zone 最多 3 条，留 2 条备用）

以下均限定 `/api/inquiry`，暂不配置，保留备查：

- `inquiry-post-only`：`(http.request.uri.path eq "/api/inquiry" and not http.request.method eq "POST")` → **Block**
- `inquiry-json-only`：`(http.request.uri.path eq "/api/inquiry" and not any(http.request.headers["content-type"][*] contains "application/json"))` → **Block**
  （前端 `QuoteBody.astro` 实际发送 `content-type: application/json`）
- `inquiry-empty-ua`：`(http.request.uri.path eq "/api/inquiry" and http.user_agent eq "")` → **Managed Challenge**

#### 开关

- 暂缓：启用 **Bot Fight Mode**（Free 可用；规则只作用于 API 路径，不影响询盘页的 Turnstile widget）。
- 确认 **Free Managed Ruleset** 启用（通常默认开启）。
- 长期约束：不对 `/`、`/zh/`、`/products/` 等页面加 Challenge，避免误伤真实访客与爬虫。

#### 验证与回滚（针对 ① 限流规则；② 启用后再复跑）

1. 短时连发 8 次 `POST /api/inquiry`：前 5 次应到应用层（缺 token 返回 400），第 6 次起由边缘层返回 429。
   **实测（2026-12-24）**：`industry.hsyxonline.top` 与 `beauty.hsyxonline.top` 均为 `400×5 → 429×3`，
   证明单个 zone 规则同时覆盖两子域；命中数可在 `Security / Analytics` 查看。
2. 正常浏览器单次提交（带 Turnstile token）应 HTTP 200 且 D1 新增记录——待真人浏览器窗口补验（R10/R06）。
3. 观察共享出口 IP（企业 / 办公室 / 移动运营商）是否误伤；有误伤则停用或删除该规则，不回滚代码。
4. 在下方台账登记最终启用值（名称、表达式/阈值、动作、日期）；② 项在启用前保持「待配置」。

#### 配置台账（zone 级一行，覆盖该 zone 下所有子域）

| Zone | 规则名 | 表达式 / 阈值 | 动作 | 启用日期 | 备注 |
|---|---|---|---|---|---|
| `hsyxonline.top` | `inquiry-rate-limit` | `URI 路径等于 /api/inquiry`；IP / 10 秒 / 5 次 | 阻止（Block） | 2026-12-24 | 同时覆盖 `industry.` 与 `beauty.`；② 暂缓 |

---

## 5. 部署后验证

Pages 自动签发并续期证书，直接请求即可：

```sh
# ① 不存在的路径必须是 404，不能是 200
curl -sI https://你的域名/this-does-not-exist/ | head -1

# ② 404 产物不能直访（应被 _redirects 301 到首页）
curl -sI https://你的域名/404.html | head -1

# ③ 漏尾斜杠必须被 3xx 补齐（不能是 200 或 404）
curl -sI https://你的域名/products/category-a | head -3

# ④ 正常页面 200
curl -sI https://你的域名/products/category-a/ | head -1

# ⑤ 中文路径的 404 必须是中文页
curl -s https://你的域名/zh/this-does-not-exist/ | grep -o '<html lang="[^"]*"'
# 期望 zh-CN；返回 en 说明 dist/zh/404.html 没有生成

# ⑥ 型号旧路径 301 实际跳转（en/zh、带/不带斜杠；条数见 dist/_redirects）
#    多 app 仓库必须传 --app <id>，否则默认读 industry 的 dist/_redirects
npm run check:redirects -- --app <id> --base https://你的域名
# 期望：规则数与实际跳转数一致；每条 301 → 200 → canonical 为扁平路径

# ⑦ 安全响应头存在（基线见 apps/<id>/public/_headers）
curl -sI https://你的域名/ | grep -iE 'x-content-type-options|referrer-policy|permissions-policy'

# ⑧ /api/inquiry 缺 token 返回 400（生产 fail-closed 正确行为；切勿移除 TURNSTILE_SECRET）
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://你的域名/api/inquiry \
  -H 'Content-Type: application/json' \
  -d '{"model":"A1","qty":"200","name":"Test","email":"test@example.com","locale":"en"}'
# 期望 400；503 表示 TURNSTILE_SECRET 缺失（严重配置错误）
# 注意：10 秒内连测超过 5 次会命中边缘限流返回 429（见「反垃圾与限流边界」），连测请间隔 >10 秒

# ⑨ D1 binding 指向本 app 自己的库（只读查询；<DB> 取该 app wrangler.toml 的 [[d1_databases]] 名称）
npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml --command "SELECT 1"
```

本节是线上部署后 smoke 的唯一 owner；`docs/production-acceptance.md` §2 与 `.github/workflows/ci.yml` 的本地 preview smoke 均指向此处或各自承担本地契约。

**线上 smoke 实测记录（2026-12-24，两域名均通过）**

| 项 | industry.hsyxonline.top | beauty.hsyxonline.top |
|---|---|---|
| ① 不存在路径 | 404 | 404 |
| ② `/404.html` 直访 | 301 | 301 |
| ③ 漏尾斜杠 | 308 | 308 |
| ④ 正常页 | 200 | 200 |
| ⑤ 中文 404 `<html lang>` | `zh-CN` | `zh-CN` |
| ⑥ `check:redirects -- --app <id> --base` | 112/112 通过 | 100/100 通过 |
| ⑦ 安全响应头 | `x-content-type-options`、`referrer-policy`、`permissions-policy` 均存在 | 同左 |
| ⑧ `/api/inquiry` 缺 token | 400（fail-closed） | 400（fail-closed） |
| ⑨ D1 binding 只读查询 | `ok=1` | `ok=1` |

> ⑥ 的线上跟随校验对 Cloudflare Pages 最终 3xx 归一到带尾斜杠路径做等价归一（`packages/tooling/check-redirects.mjs`），不把尾斜杠差异误报为跳转异常。
> R09 边缘限流已启用并实测（`400×5 → 429×3`，见「反垃圾与限流边界」）；待真人浏览器提交补 R10/R06 真实 Turnstile 项。

① 返回 200 最严重：说明误配了通配 200 rewrite 或 SPA fallback，全站每个错误网址都会变成首页副本。
`public/_redirects` 里**不要**写 `/* /index.html 200` 之类的兜底规则。

② 的 301 只作用于对 `/404.html` 的**直接请求**；Pages 内部渲染 404 时读取
`404.html` 不经过 `_redirects`，二者互不干扰（本地 `wrangler pages dev` 实测：
不存在路径返回 404，`/404.html` 返回 301）。不要为了排查 ① 而删掉这几条直访规则。

---

## 6. 路由规则：`_headers` 与 `_redirects`

两份文件随产物上传，与页面同版本发布、可回滚：

| 规则 | 位置 | 作用 |
|---|---|---|
| 404 产物 `no-store` | `public/_headers` | 404 页禁止被边缘缓存固化；共 3 条路径：`/404.html`、`/zh/404.html`、`/zh/404/index.html` |
| 404 产物直访 301 | `public/_redirects` | 同样 3 条，避免错误页被当成正常页收录 |
| 尾斜杠补齐 | Cloudflare Pages 自动处理 | 目录式产物（`/x/index.html`）由 Pages 默认的 `auto-trailing-slash` 补齐，不要写通配 rewrite 覆盖 |
| `_astro/` 长缓存 | `public/_headers` | 文件名带 hash，可缓存一年 |
| sitemap 与 robots 不缓存 | `public/_headers` | 新页面能被及时发现 |
| 旧链接 301 | `public/_redirects` + 构建期生成 | 手工规则用精确路径匹配，不写正则；型号旧路径 `/products/<品类>/<型号>/` 由 `packages/tooling/model-redirects.mjs` 在 `build:done` 追加到 `dist/_redirects`（含 `/zh` 与不带斜杠形式），源文件不重复维护 |

`_astro/` 只写 `Cache-Control`、不叠加 `expires`；同一路径被两条规则匹配时响应头会被合并
（如 `no-store, no-store`），所以 sitemap 只写通配 `/sitemap-*.xml` 一条，不再单列
`/sitemap-index.xml`。HTML 页面沿用 Pages 默认缓存，不额外配置规则。

### 分语言 404

| 请求路径 | Pages 使用 | 来源 |
|---|---|---|
| `/zh/...` 的无效路径 | `dist/zh/404.html` | `apps/<id>/src/pages/[lang]/404.astro` 产出 `dist/zh/404/index.html`，构建守卫复制为 `404.html` |
| 其他无效路径 | `dist/404.html` | `apps/<id>/src/pages/404.astro`（Pages 根目录 404 约定） |

**新增语言时**不需要建页面文件，也不需要改构建脚本：`[lang]/404.astro` 的 `getStaticPaths`
按 `routing.ts` 的 `LOCALES` 自动产出该语言的 404，`build-guard.mjs` 同步按 `LOCALES` 复制。
只需给两份规则文件各补 2 条（`<新前缀>/404.html` 与 `<新前缀>/404/index.html`）：

1. `public/_headers`：两条 `no-store`；
2. `public/_redirects`：两条直访 301（分别指向 `<新前缀>/`）。

`dist/zh/404.html` 由 `npm run build` 生成，仓库快照与 `src/` 里不存在该文件。

---

## 7. 上线前必须替换（全仓唯一权威清单）

`README.md`、`docs/上手指南.md` 与架构方案 HTML 都指向本节，不另存副本。

| 项 | 位置 | 说明 |
|---|---|---|
| 域名 | `apps/<id>/astro.config.mjs` 的 `site` | 唯一来源，canonical / sitemap / robots 全从它推导 |
| 域名绑定 | Cloudflare Pages 自定义域 | 与 `site` 保持一致 |
| Pages 部署域名 | `CF_PAGES_URL` → 稳定化 | Git 集成注入的 `CF_PAGES_URL` 带提交哈希，`apps/<id>/astro.config.mjs` 会剥掉哈希前缀得到稳定的 `*.pages.dev` 域名，避免 canonical/sitemap 指向临时部署地址 |
| Pages 项目名 | 各 app 的 `apps/<id>/wrangler.toml` 的 `name`（industry 为 `apps/industry/wrangler.toml`） | 与控制台项目名一致，全仓唯一 |
| D1 数据库 ID | 各 app 的 `apps/<id>/wrangler.toml` 的 `database_id` | `d1 create` 输出的真实值（已回填；换库时同步更新） |
| D1 表 | `ops/migrations/0001_create_inquiries.sql`、`0002_add_rate_limit.sql`、`0003_add_notification_status.sql` | 上线前在线上库按序执行（`0003` 一次性、执行前核对列不存在；命令见 §2） |
| ICP 备案号 | `apps/<id>/content/config/site.json` 的 `icp` | 填真实备案号；留空则不渲染页脚备案行。占位号（`XXXXXXXX`）会被占位守卫拦下 |
| 索引开关 | `apps/<id>/content/config/site.json` 的 `noindex` | 当前按站点决定保持 `true`（站点对外可见但不进搜索引擎索引）；这不是占位缺陷，发布闸门不强制改 `false`。若决定开放索引，改 `false` 并显式用 `REQUIRE_NOINDEX_FALSE=1` 过闸，sitemap/canonical 会随构建自动产出 |
| 品牌标识 | `apps/<id>/public/logo.png` | 当前为占位图 |
| 分享图 | `apps/<id>/public/og-default.webp` | 占位图，1200×630 |
| 型号主图 | `apps/<id>/public/images/models/<型号编码>.webp` | 占位图，运营同名覆盖 |
| app 资产 | `apps/<id>/public/` | 各 app 自持图片/PDF；缺文件默认只告警，发布闸门 `REQUIRE_REAL_CONTENT=1` 升级为错误 |
| 公司信息 / 组织实体 | `apps/<id>/content/config/organization.json` | 名称、地址、联系方式；中文描述与地址在 `locales.zh` |
| 站名与标题后缀 | `apps/<id>/content/config/site.json` | 占位品牌名 |
| Turnstile site key（公开，构建期） | 构建环境变量 `PUBLIC_TURNSTILE_SITE_KEY`（Pages 构建环境变量 / 本地 `.env`） | 注入前端 widget；留空则不渲染。不是密钥，不写入 Secrets |
| Turnstile secret（运行期 Secrets） | Cloudflare Pages Secrets `TURNSTILE_SECRET` | 与 site key 取自同一 widget、必须配套；服务端门禁只看本项是否存在：缺失时 fail-closed 返回 503 拒绝提交（本地需同时设 `ENVIRONMENT=development` + `TURNSTILE_DEV_BYPASS=1` 才可绕过，代码层强约束开发环境；bypass 严禁进生产，`check:secrets` 会阻断），存在但请求无 token 时直接 400 |
| 邮件通知 Secrets（运行期） | Cloudflare Pages Secrets `CF_EMAIL_TOKEN` / `CF_ACCOUNT_ID` / `MAIL_FROM` / `MAIL_TO` | 走 Cloudflare Email Sending REST API；任一凭证缺失则跳过通知，线索保持 `status='new'`；发信域名须先 onboard，收件箱在 Free 档须为已验证目标地址（见 §9） |
| 凭证（Wrangler 直传） | 环境变量 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | 仅 Wrangler 直传需要，不进仓库 |

替换后按第 5 节的 `curl` 清单逐条实测。`REQUIRE_REAL_DOMAIN=1` 时构建守卫还会扫描上表的占位串，未替换即中断发布（默认只告警）。`CI=true` 或 `REQUIRE_REAL_DOMAIN=1` 时，
`site` 仍是 `example.com` 会直接构建失败——这是故意的域名守卫。

**发布前过闸（手动，必须全绿才可发布）：**
```sh
REQUIRE_REAL_CONTENT=1 npm run validate -- --app <id>   # 占位词 / 跨字段冲突 / 关键词分工
SITE_URL=https://你的域名 REQUIRE_REAL_DOMAIN=1 npm run build -- --app <id>   # 品牌 / 域名 / 公司占位
```
`noindex` 由站点自行决定，不在发布闸门强制：当前站点保持 `true`（不对外索引，sitemap 不产出），`release.yml` 不带 `REQUIRE_NOINDEX_FALSE=1`。若决定开放索引，在过闸命令与 `release.yml` 显式加 `REQUIRE_NOINDEX_FALSE=1`（build-guard 默认不启用该闸门，`npm run deploy` 也不检查 noindex）。
**发布前须手动从 `main` ref 触发 `.github/workflows/release.yml`（`workflow_dispatch`，非 main 首步失败；严格闸门阻断，真实域名校验 + 生产 Secrets 名称核验 + 禁止项检查），记录日志中的 `GATE_SHA` 并在 push 前核对 main 未前进，再完成 `docs/production-acceptance.md` 的真实环境验收；随后 push 到 `main` 由 Pages Git 集成自动部署**；CI 绿不等于可上线。Secrets 核验查名称是否齐全、且无生产禁止项 `TURNSTILE_DEV_BYPASS`，值的正确性仍靠真实提交 E2E，配置前置见 `docs/runbooks/secrets.md`「发布闸门自动核验」。

---

## 8. 常见运维操作

| 想做什么 | 命令 / 位置 |
|---|---|
| 看当前账号与权限 | `npx wrangler whoami` |
| 看 D1 库列表 | `npx wrangler d1 list` |
| 本地调 D1，不碰线上 | 命令加 `--local`、去掉 `--remote` |
| 看表结构 | `wrangler d1 execute <DB> --remote --command "PRAGMA table_info(inquiries);"` |
| 看 Pages 部署历史 / 回滚 | `npx wrangler pages deployment list` / Cloudflare 控制台 |
| 看构建期校验是否通过 | 部署日志里的 `validate-content.mjs` 与 `check-links.mjs` 输出 |
| 抓取与访问趋势 | Cloudflare Web Analytics（无需再维护访问日志轮转） |
| 数据备份 | 第 4 节的 `wrangler d1 export` |

---

## 9. Cloudflare Email Sending（询盘通知）

> **从零配置的完整步骤（邮件 + Turnstile）见 `docs/runbooks/email-sending-setup.md`**——
> 它是操作步骤的唯一 owner，本文只保留技术参考（端点、错误语义、降级），不重复步骤以免漂移。

询盘 API 通过 **Cloudflare Email Sending REST API** 发通知（Pages Functions 无 `send_email` binding，
该 binding 仅 Workers 可用）。发送链路在 `apps/<id>/functions/api/inquiry.ts` 的 `notifyByEmail`，
凭证走运行期 Secrets；DB 写入成功即返回，通知经 `waitUntil` 异步执行，失败只写 `notification_status='failed'`
（配置缺失写 `config_missing`）、不丢线索。

### 9.1 发送端点与请求

```
POST https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/email/sending/send
Authorization: Bearer {CF_EMAIL_TOKEN}
Content-Type: application/json

{ "to": "{MAIL_TO}", "from": "{MAIL_FROM}", "subject": "新询盘：...", "text": "..." }
```

- 成功 = HTTP 200 且响应 `success === true`；**200 仅表示受理，不代表最终送达**，应查 Email Service
  Activity log 与收件箱确认。`message_id` 只打到 Functions 日志，不写库、不记录询盘正文。
- 409（`email.sending_not_ready`，域名 onboarding 进行中）/ 429（限流）等待 250ms 重试一次；
  401/403（含 10208 `recipient_plan_restricted`）等其余错误不重试，直接写
  `notification_status='failed'` 并记录 `notification_error`（见 `inquiry.ts`）。
- 外部调用统一 5 秒超时（与 Turnstile 一致）。

### 9.2 配置步骤

见 `docs/runbooks/email-sending-setup.md`（含套餐、域名 onboarding、收件邮箱验证、API Token 权限、
两站 Secrets、Turnstile 的 site key / secret、重新部署、端到端验证）。要点速记：

- Free 档只能发给账号内「已验证目标地址」；任意收件人需 Workers Paid。
- site key 走**构建期**（Git 集成配在 Pages 构建环境变量；仅本地 CLI 读 `apps/<id>/.env`），secret 走**运行期 Secrets**；
  改完任一项都须**重新部署**两站才生效。
- 端到端验证须同时满足：浏览器提交成功并收到邮件、curl 无 token 返回 400、D1 `status='new'`。

### 9.3 故障降级

- 临时停发（不重新部署）：删除 `CF_EMAIL_TOKEN` Secret，通知跳过、线索保持 `status='new'`，
  由运维按受控流程人工处理。
- 彻底回退：`git revert` 恢复旧 webhook 实现与旧 Secrets 清单（仓库历史可查）。
