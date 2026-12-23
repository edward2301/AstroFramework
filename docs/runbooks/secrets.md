# Runbook：Secrets 清单与轮换

## 原则

- 生产密钥只放 Cloudflare Secrets / Pages 环境变量，**绝不进入仓库、构建日志或前端产物**。
- 生产、预览、本地数据与环境隔离；测试密钥与生产密钥分开。
- 新增密钥时同步更新本清单，并说明用途与轮换方式。

## 清单

| 名称 | 用途 | 配置位置 | 轮换周期 |
|---|---|---|---|
| `TURNSTILE_SECRET` | 询盘 API 的 Turnstile siteverify | Cloudflare Secrets | 泄露时立即 / 定期 |
| `CF_EMAIL_TOKEN` | Cloudflare Email Sending REST API 鉴权 Bearer token | Cloudflare Secrets | 泄露时立即 |
| `CF_ACCOUNT_ID` | Email Sending 的 Cloudflare 账号 id（URL 路径用） | Cloudflare Secrets（线上）；本地 `.dev.vars` | 变更时 |
| `MAIL_FROM` | Email Sending 发信地址（须为已 onboard 域名） | Cloudflare Secrets（线上）；本地 `.dev.vars` | 变更时 |
| `MAIL_TO` | 询盘通知收件箱（Free 档须为已验证目标地址） | Cloudflare Secrets（线上）；本地 `.dev.vars` | 变更时 |
| `TURNSTILE_EXPECTED_HOSTNAME` / `TURNSTILE_EXPECTED_ACTION` | 生产强制校验 siteverify 返回的 hostname 与 action（缺失即 fail-closed 400）；action 与前端 widget `data-action="astro-inquiry"` 一致 | Cloudflare Pages 构建/运行期变量（两 app 各配自身 hostname 与 `astro-inquiry`） | 域名或 widget 变更时 |
| `SITE_URL` | canonical / sitemap 的域名来源 | CI / 部署环境变量 | 域名变更时 |
| `CLOUDFLARE_API_TOKEN` / `ACCOUNT_ID` | Wrangler D1 运维 | 本地环境变量或仓库根 `.dev.vars`（gitignore + 仅当前用户可读；`set -a && source .dev.vars && set +a` 后跑 wrangler），均不入库 | 泄露时立即 |

**公开的 site key（不是密钥）**：`PUBLIC_TURNSTILE_SITE_KEY` 由构建期环境变量注入，
在询盘页渲染 Turnstile widget；它会出现在前端产物中，属正常现象，不是泄露。

> 当前这些值为占位/测试值；正式上线前由站点管理员在 Cloudflare 控制台或 `wrangler pages secret put`
> 配置真实值（每个 app 各一次，项目名取该 app `wrangler.toml` 的 `name`）。
> **Turnstile 必须 site key 与 secret 配套**：服务端门禁只看 `TURNSTILE_SECRET` 是否存在；
> 只配 `TURNSTILE_SECRET` 而不配 `PUBLIC_TURNSTILE_SITE_KEY` 时，widget 不渲染、请求不带 token，
> 服务端会直接返回 **400 拒绝全部询盘**，不是「跳过验证、不拒绝询盘」。
> **Secret 缺失时服务端 fail-closed 返回 503**（拒绝全部提交），绝不静默跳过人机验证；
> 本地联调要跳过验证，必须在本地 `.dev.vars` **同时**设 `ENVIRONMENT=development` 与
> `TURNSTILE_DEV_BYPASS=1`——代码层强约束开发环境，二者缺一不可；
> `TURNSTILE_DEV_BYPASS` 严禁进入生产 Secrets（发布闸门 `check:secrets` 会阻断）。
> 两侧都配上才启用真正的人机验证。

## 配置示例

```sh
# 每个 app 各执行一次；<app> 取该 app wrangler.toml 的 name：industry / beauty
npx wrangler pages secret put TURNSTILE_SECRET --project-name <app>
npx wrangler pages secret put CF_EMAIL_TOKEN --project-name <app>
npx wrangler pages secret put CF_ACCOUNT_ID --project-name <app>
npx wrangler pages secret put MAIL_FROM --project-name <app>
npx wrangler pages secret put MAIL_TO --project-name <app>

# 或一次性用脚本（5 个值从环境变量读，空值跳过）：
#   TURNSTILE_SECRET=... CF_EMAIL_TOKEN=... CF_ACCOUNT_ID=... \
#     MAIL_FROM=... MAIL_TO=... \
#     bash ops/setup-cloudflare.sh --secrets-only --app <app>
```

## 发布闸门自动核验

`.github/workflows/release.yml` 在文档对账之后、单测之前插入阻断步骤
`npm run check:secrets -- --app <app>`（`packages/tooling/check-secrets.mjs`）：

- 用 `wrangler pages secret list --project-name <app>` **只读 Secret 名称**，值始终是
  `Value Encrypted`，不进入日志；核对上表 5 个运行期 Secrets 是否齐全，缺任一即退出码 1。
- 同时检查生产禁止项：`TURNSTILE_DEV_BYPASS` 若出现在生产 Secrets 即退出码 1（该键只允许在
  本地 `.dev.vars`；`[vars]` 同名键文档同样禁止，发布闸门列不到 Dashboard vars，靠代码层
  `ENVIRONMENT=development` 闸门兜底）。
- 只保证「名称存在」，**不保证值正确**：Turnstile site key 是否配套、`MAIL_FROM` 是否
  onboard、`MAIL_TO` 是否验证，仍由 `docs/production-acceptance.md` 的真实提交 E2E 确认。
- 需先在仓库 Settings → Secrets and variables → Actions 配置两个 repository secrets：
  `CLOUDFLARE_API_TOKEN`（能读取 Pages 项目 Secrets 的 token）与 `CLOUDFLARE_ACCOUNT_ID`
  （token 覆盖多个账号时必填）。未配置 token 时闸门直接失败，不会静默跳过。
- 核验范围是当前 app 在生产环境的 Pages 项目；新增 Secret 时同步改本清单、
  `ops/setup-cloudflare.sh` 的写入项与 `check-secrets.mjs` 的 `REQUIRED_SECRETS`。

## 检查

1. 仓库与 git 历史扫描：确认无真实密钥（`git log -p` / 密钥扫描工具）。
2. 构建日志与前端产物扫描：确认无 `TURNSTILE_SECRET` / `CF_EMAIL_TOKEN` 等 Secret 字面量。
3. 轮换后跑 smoke checklist 的 `POST /api/inquiry`，确认通知与反垃圾仍工作。
4. 本地开发用 `.dev.vars`（已忽略），不得提交；键名以本文档列出的必需 Secrets 为准，在 `<app>/.dev.vars` 中填写；仓库不持有 `.dev.vars.example` 副本。
5. **本地 env 键写在 `apps/<id>/.dev.vars`**，Wrangler 本地开发会直接注入。**不要**把它们写进
   `wrangler.toml` 的 `[vars]`：变量名与 Secret 共用 binding 命名空间，同名 var 会替换并删除线上
   Secret（部署不会报错），不是「Secret 覆盖 var」；`check-doc-sync.mjs` 检查 #9 会阻止这种写法。

## 限流摘要数据保留策略

`rate_limits.email_hash` 是规范邮箱基于 `RATE_LIMIT_HMAC_SECRET` 的 HMAC-SHA-256 摘要，用于 60 秒窗口的原子限流计数。它是**带密钥的邮箱摘要 / 假名化标识**，不是匿名数据——仍可关联同一邮箱在密钥有效期内的多次提交，但无法被无密钥枚举推测。因此：

- 限流表只保存摘要，不保存明文邮箱；询盘主表仍按业务需要保存邮箱原文。
- 为 `rate_limits` 设短保留期，清理窗口起点超过 24 小时的行。清理前先只读确认影响范围：
  ```sql
  SELECT count(*) AS expired_rows FROM rate_limits WHERE window_start < datetime('now', '-1 day');
  ```
  再执行清理：
  ```sql
  DELETE FROM rate_limits WHERE window_start < datetime('now', '-1 day');
  ```
- 用**低频人工 SQL** 清理（如每周运维时执行），不要在每次询盘请求里附加全表清理——会给高频写路径增加无关写负载与锁竞争。
- `RATE_LIMIT_HMAC_SECRET` 轮换：先轮换 Secret 并在维护窗口清空 `rate_limits` 计数表，让近 60 秒窗口重新开始计数；handler 缺该 Secret 时 fail-closed 返回 503，不降级为裸 SHA-256。
