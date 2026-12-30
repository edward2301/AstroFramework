# 询盘运行：Secrets、Turnstile、邮件与限流

> 适用：Pages Function `apps/<id>/functions/api/inquiry.ts`（复用 `packages/inquiry/src/handler.ts`）。D1 初始化与数据运维见 [d1.md](d1.md)；部署流程见 [README.md](README.md)。
> 架构决策背景：[ADR 0001](../../../docs/adr/0001-pages-functions-inquiry.md)（Pages Functions 询盘）与 [ADR 0004](../../../docs/adr/0004-inquiry-shared-handler.md)（共享 handler）。

## 1. 链路与实现

```text
浏览器表单 → Turnstile token → Pages Function
  → 字段校验 / honeypot / 请求体上限
  → Turnstile siteverify（生产校验 hostname + action）
  → D1 限流 + 5 分钟去重 + 写入 inquiries
  → waitUntil 调 Cloudflare Email Sending
```

实现位于 `packages/inquiry/src/handler.ts`；各 app 的 Functions 入口只 re-export 它。数据库写入成功即返回；邮件失败只更新 `notification_status`（缺配置为 `config_missing`），线索不丢。应用层用 60 秒 / 4 次的邮箱 HMAC 限流与 5 分钟去重；外部调用统一 5 秒超时，邮件对 409 / 429 重试一次（常量与重试策略以 `handler.ts` 头部为准）。

## 2. 运行期 Secrets

键集合唯一来源是 `packages/inquiry/runtime-config.json`；手动发布检查 `npm run check:secrets -- --app <id>` 只核验名称，不读取值。

| 名称 | 用途 |
|---|---|
| `TURNSTILE_SECRET` | Turnstile siteverify 服务端密钥 |
| `RATE_LIMIT_HMAC_SECRET` | 限流邮箱摘要的 HMAC 密钥；缺失时返回 503 |
| `TURNSTILE_EXPECTED_HOSTNAME` | siteverify 期望 hostname（每个 app 各自域名） |
| `TURNSTILE_EXPECTED_ACTION` | siteverify 期望 action（`astro-inquiry`） |
| `CF_EMAIL_TOKEN` | Cloudflare API Token，需 Email Sending 权限 |
| `CF_ACCOUNT_ID` | Email Sending URL 中的 Cloudflare 账号 ID |
| `MAIL_FROM` | 发件地址（显示用，需已 onboard 的域名） |
| `MAIL_TO` | 通知收件邮箱（Free 档须为已验证目标地址） |

公开的 `PUBLIC_TURNSTILE_SITE_KEY` 是**构建期变量**，不是 Secret；Cloudflare Pages 构建（`CF_PAGES=1`）或显式 `REQUIRE_INQUIRY_READY=1` 的构建缺失时会被 `build-guard` 阻断。Turnstile 的 site key 与 secret 必须来自同一 widget 并配套：只配 secret 不配 site key 时服务端返回 400；只配 site key 不配 secret 时返回 503。

Secrets / 构建变量变更后必须重新部署（Git 集成 push `main` 或 Pages 控制台「重试部署」）；构建期变量改动需要重新 build，运行期 Secret 改动需要重新部署。

## 3. 配置步骤

### 3.1 一条命令写入 Secrets

```sh
# 环境变量提供值；hostname 必填，action 固定取 runtime-config
TURNSTILE_SECRET=... RATE_LIMIT_HMAC_SECRET=... TURNSTILE_EXPECTED_HOSTNAME=<app 域名> \
CF_EMAIL_TOKEN=... CF_ACCOUNT_ID=... MAIL_FROM=... MAIL_TO=... \
bash ops/setup-cloudflare.sh --secrets-only --app <id>
```

脚本在写入任何 Secret 之前，会把 `TURNSTILE_EXPECTED_HOSTNAME` 与该 app `apps/<id>/wrangler.toml` `[vars]` 的 `SITE_URL` 生产域名交叉校验；不一致、`SITE_URL` 缺失或仍是占位域名时直接失败，不写入任何 Secret。`check:secrets` 只能核验名称（值加密不可读），域名值的一致性由这一步与真实浏览器 E2E 兜底。

或手工逐项写入（每个 app 各一次）：

```sh
npx wrangler pages secret put <NAME> --project-name <app>
```

禁止把运行期键写进 `wrangler.toml` 的 `[vars]`（同名 var 会替换并删除线上 Secret；`check:docs` 会阻断）。本地联调用 app 内 `.dev.vars`；跳过 Turnstile 必须同时设置 `ENVIRONMENT=development` 与 `TURNSTILE_DEV_BYPASS=1`，且严禁进入生产 Secrets。

### 3.2 Email Sending 前置

1. Cloudflare 控制台 → 邮件发送 → 接入发信主域，等待 onboarding 完成（期间 409 属正常）。
2. 邮件路由 → 目标地址：添加收件邮箱并点击验证邮件；Free 档只能发给已验证地址。
3. 创建 API Token：Account → Email Sending → Edit；需要管理地址时再加 Email Routing Addresses 权限。值只显示一次。
4. 将 token / account id / 发件地址 / 收件邮箱分别写入 `CF_EMAIL_TOKEN` / `CF_ACCOUNT_ID` / `MAIL_FROM` / `MAIL_TO`。

### 3.3 Turnstile 前置

- 在 Turnstile 创建 widget（托管模式，hostname 覆盖各 app 域名），记下 Site Key 与 Secret Key。
- 两个 app 的 Pages 构建环境变量分别写同一 `PUBLIC_TURNSTILE_SITE_KEY=<Site Key>`。
- Secret Key 写入 `TURNSTILE_SECRET`；每个 app 分别写自己的 `TURNSTILE_EXPECTED_HOSTNAME`，`TURNSTILE_EXPECTED_ACTION=astro-inquiry`。
- `TURNSTILE_DEV_BYPASS` 只允许本地，不得进入生产 Secrets；`check:secrets` 会阻断。

## 4. Email Sending 接口与错误语义

```text
POST https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/email/sending/send
Authorization: Bearer {CF_EMAIL_TOKEN}
{ "to": "{MAIL_TO}", "from": "{MAIL_FROM}", "subject": "...", "text": "..." }
```

- 成功 = HTTP 200 且响应 `success === true`；**200 仅表示受理，不代表送达**，须查收件箱与 Email Sending Activity log。
- 409 / 429（含 10206 / 10004）短暂等待后重试一次；401 / 403（含 10208 收件地址未验证）、网络失败等直接写 `notification_status='failed'` 与 `notification_error`（失败原因记为 `HTTP <status> / code <code>` 或网络/超时原因），不重试。
- 故障处理：
  - `10208`：核对 `MAIL_TO` 是否逐个字符等于已验证目标地址。
  - `10204`：发信域名 onboarding 未完成。
  - 401 / 10000：令牌无效、过期或缺少 Email Sending 权限；更新 Secret 后重新部署。
  - 线索已入库但通知失败：按 `notification_status='failed'` 或 `config_missing` 查询后人工补发，不重发前端请求。

## 5. 反垃圾与限流边界

- **应用层**：按规范邮箱 HMAC 摘要做 60 秒 / 4 次原子限流（超限 429）；去重键含邮箱 / 型号 / 数量 / 工况 / 公司 / 备注，5 分钟窗口；请求体 16 KB 上限；Turnstile 失败关闭。按邮箱限流可被更换邮箱绕过，严格限额依赖边缘策略。
- **边缘层**：生产在 `hsyxonline.top` 单个 zone 对 `/api/inquiry` 启用一条 IP 限流规则 `inquiry-rate-limit`（10 秒窗口 / 5 次 / Block），同时覆盖两个子域。Free 档没有 60 秒窗口、Managed Challenge 或 Log 动作；规则在 Dashboard 维护，OAuth token 没有 rulesets 写权限。
- 自定义规则（POST-only / JSON-only / empty UA）与 Bot Fight Mode 暂缓，等真实流量或垃圾询盘再启用；不要对页面路径加 Challenge。
- 共享出口 IP 可能共享计数，出现误伤时停用或删除该规则即可，无需发版。

验证：

1. 10 秒内连发 8 次 `POST /api/inquiry`：前 5 次到应用层（缺 token 400），第 6 次起边缘 429。
2. 正常浏览器提交（带 Turnstile token）应 HTTP 200 且 D1 新增记录。
3. 应用层同邮箱第 5 次提交返回 429（需带真 token）。
4. 在 Cloudflare Security / Analytics 查看命中；规则变更记录在下方台账。

| Zone | 规则名 | 表达式 / 阈值 | 动作 | 启用日期 | 备注 |
|---|---|---|---|---|---|
| `hsyxonline.top` | `inquiry-rate-limit` | URI 路径等于 `/api/inquiry`；IP / 10 秒 / 5 次 | Block | 2026-12-24 | 覆盖 industry / beauty；自定义规则暂缓 |

## 6. 验证与上线检查

1. 浏览器打开 `/contact/quote/`，确认 Turnstile widget 显示并通过，提交成功并收到邮件。
2. 无 token 的 curl 应返回 400「人机验证失败」；返回 503 表示 `TURNSTILE_SECRET` 缺失，切勿为方便测试移除 secret。
3. 查询 D1 对应记录：`status='new'`、`notification_status='submitted'`、`provider_message_id` 非空；收件箱确认到达。
4. 发布前执行 `npm run check:secrets -- --app <id>`，确认清单中的 Secrets 名称齐全且无 `TURNSTILE_DEV_BYPASS`。
5. 测试询盘与测试限流记录验证后清理；生产 D1 不保留测试数据。

### 安全事项

- Token / Secret 进入聊天记录、日志或截图后应立即轮换，并同步更新两个 Pages 项目与本地 `.dev.vars`，再重新部署。
- 长期建议使用不过期的专用 API Token（仅 Email Sending 必要权限）；当前令牌若为临时/可刷新类型，验收后轮换。
- 运行期密钥只在 Cloudflare Secrets 与本地 `.dev.vars`，绝不进入仓库、构建日志或前端产物。
