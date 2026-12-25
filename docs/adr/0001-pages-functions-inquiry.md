# ADR 0001：询盘链路采用 Pages Functions + D1

- 状态：已接受
- 日期：2026-12-11
- 关联：审计报告 R1；提升计划阶段 1

## 背景

改造前，询盘表单只有客户端 `mailto:`（`apps/<id>/src/components/pages/QuoteBody.astro`），没有服务端接收、持久化或通知。对于承接真实广告、SEO 或展会流量的站点，mailto 是唯一通道意味着：用户没有邮件客户端就丢线索、无法统计、邮件失败无重试、无法反垃圾。当时 D1 仅是 `apps/<id>/wrangler.toml` 里的占位 binding，站点代码并未连接——这些是本决策要解决的问题，不是现状。该阶段曾把 `wrangler.toml` 上移到仓库根作为单点配置；这一决定后来已被 ADR 0002 逆转，现为每个 app 各自持有 `apps/<id>/wrangler.toml`。

## 决策

在现有 Cloudflare Pages 项目上增加 `apps/<id>/functions/api/inquiry.ts`（Pages Functions），处理 `POST /api/inquiry`：

1. **静态内容与动态 API 边界**：Astro 继续负责可索引的静态页面；Pages Functions 只承接询盘这类动态 API，不引入 SSR adapter 或前端框架。
2. **写入顺序**：服务端校验 → D1 持久化 → 邮件通知。数据库写入成功即视为询盘已接收；通知失败只记录状态、不影响线索保留，可后续补发。
3. **存储**：复用 `wrangler.toml` 已有的 D1 binding `DB`（现为 app 同名库 industry / beauty），新增版本化 migration 管理 `inquiries` 表，不引入 CRM 后台。
4. **反垃圾**：字段白名单 + 长度限制 + 邮箱格式 + honeypot + Turnstile siteverify + 同邮箱时间窗限流 + 请求体大小限制 + 时间窗去重。Turnstile secret 只放 Cloudflare Secrets；site key 是公开值，由构建期 `PUBLIC_TURNSTILE_SITE_KEY` 注入前端 widget。**只要服务端配了 secret，请求就必须带有效 token**：token 缺失直接拒绝 400、token 存在则调用 siteverify 校验——绝不能「配了 secret 却因 token 缺失而放行」，否则攻击者省略 `cfTurnstileResponse` 字段即可绕过人机验证（fail-open）。secret 未配置时 fail-closed 返回 **503 拒绝提交**，绝不静默跳过；本地联调须显式设 `TURNSTILE_DEV_BYPASS=1` 才绕过（该开关严禁进生产）。site key 与 secret 必须同时配置、取自同一 widget：只配 secret 不配 site key 会让 widget 不渲染、所有询盘被拒——这是配置错误，应在部署时发现而非用放行掩盖。
5. **表单**：改为 `fetch('/api/inquiry', {method:'POST'})`，提供 submitting / success / error / retry 状态与字段级错误提示；彻底移除 mailto 提交路径，侧栏保留直邮与电话作为联系入口。
6. **隐私**：只收集完成询盘必要字段，不记录 IP、设备指纹等无关个人信息。

## 理由

- 不迁移到 Workers Static Assets：现有 Pages 静态托管已满足需求。
- 不引入大型客户端框架或 CMS：只为一条询盘 API 增加复杂度不划算。
- 先持久化再通知：邮件供应商短暂故障不应造成线索丢失。
- 用 `zod`（项目依赖，见 `package.json`）做校验，不新增运行时依赖；校验纯函数归 `packages/core/src/validate.ts`。

## 后果

- 新增 `apps/<id>/functions/`、`ops/migrations/` 目录与 Pages Function 运行时代码。
- D1 `database_id` 已回填真实值；Turnstile keys 与 Email Sending API Token 已在 Cloudflare 配置并验证（见 `ops/deploy/cloudflare/inquiry.md`），示例/占位值只保留在 `templates/`。
- 表单提交文案与 i18n 键需同步更新（en/zh）。
- 测试需覆盖纯校验函数与端到端提交 → D1 → 邮件链路。

## 备选方案（未采纳）

- 独立 Worker + Queue：运维复杂，超出当前规模需求。
- 第三方表单服务（Formspree 等）：数据落在外部，不符合数据最小化与自有 D1 要求。
- 保留 mailto 为主通道：无法保证线索可靠入库与统计，审计 R1 明确要求替换。

## 后续演进（2026-12）

- 通知通道由「供应商无关的通用 webhook」迁移到 **Cloudflare Email Sending REST API**
  （Pages Functions 无 `send_email` binding）；实现与云端配置见 `ops/deploy/cloudflare/inquiry.md`。
  本文上文提到的「邮件供应商 API key」即指今天的 Email Sending API Token。
- 上文「Turnstile keys / API key 仍为占位值」是**当时的历史状态**：现已在 Cloudflare 配置真实值并验证
  （见 `ops/deploy/cloudflare/inquiry.md`）；占位/测试值仅保留在示例内容模板 `templates/`，各 app 自行录入真实值。
- Turnstile secret 缺失由「跳过验证」改为 **503 fail-closed**，本地联调须显式设 `ENVIRONMENT=development` + `TURNSTILE_DEV_BYPASS=1`。
- D1 结构现由版本化迁移组成：`0001_create_inquiries.sql`（inquiries 表，幂等）、`0002_add_rate_limit.sql`（rate_limits 表，幂等）、`0003_add_notification_status.sql`（通知状态列，一次性追加、不可重跑）；后续只追加新编号。
- 限流邮箱摘要由裸 SHA-256 改为带密钥 HMAC-SHA-256（`RATE_LIMIT_HMAC_SECRET`，缺失时 handler fail-closed 返回 503）；迁移 `0002` 内联注释按冻结约定保留旧描述，见 `ops/deploy/cloudflare/d1.md` §2。
- 共享 handler 已收敛到 `packages/inquiry/src/handler.ts`（两 app 入口只 re-export），见 ADR 0004。
