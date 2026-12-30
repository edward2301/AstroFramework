# ADR 0001：询盘链路采用 Pages Functions + D1

- 状态：已接受（多 app 配置归属由 ADR 0002 调整，共享 handler 由 ADR 0004 收敛）
- 日期：2026-12-11
- 关联：当时外部审计材料（审计 R1）与规划材料（阶段 1，均未入库，仅作历史背景）；[ADR 0002](0002-multi-project-apps.md) · [ADR 0004](0004-inquiry-shared-handler.md)；当前实现约束见 [开发框架设计](../开发框架设计.md) 与 [inquiry.md](../../ops/deploy/cloudflare/inquiry.md)

## 背景

改造前，询盘表单只有客户端 `mailto:`（`apps/<id>/src/components/pages/QuoteBody.astro`），没有服务端接收、持久化或通知：用户没有邮件客户端就丢线索、无法统计、邮件失败无重试、无法反垃圾。当时 D1 仅是占位 binding，站点代码并未连接——这些是本决策要解决的问题，不是现状。该阶段曾把 `wrangler.toml` 上移到仓库根作为单点配置；这一归属后来被 [ADR 0002](0002-multi-project-apps.md) 逆转，现为每个 app 各自持有 `apps/<id>/wrangler.toml`。

## 决策

在 Cloudflare Pages 项目上提供 `apps/<id>/functions/api/inquiry.ts`（Pages Functions），处理 `POST /api/inquiry`：

1. **静态内容与动态 API 边界**：Astro 负责可索引静态页面；Pages Functions 只承接询盘这类动态 API，不引入 SSR adapter 或前端运行时框架。
2. **写入顺序**：服务端校验 → D1 持久化 → 邮件通知。数据库写入成功即视为询盘已接收；通知失败只记录通知状态、不影响线索保留，可后续补发。
3. **存储**：使用各 app `wrangler.toml` 的 D1 binding `DB`（库名与 ID 以该配置为准），用 `ops/migrations/` 版本化迁移管理表结构，不引入 CRM 后台。
4. **反垃圾与人机验证**：字段白名单 + 长度/邮箱格式 + honeypot + Turnstile siteverify（生产校验 hostname/action）+ 限流 + 请求体上限 + 去重。Turnstile secret 只放 Cloudflare Secrets；site key 为公开构建变量 `PUBLIC_TURNSTILE_SITE_KEY`。**配置 secret 后请求必须带有效 token**：缺 token 返回 400，token 无效拒绝；secret 缺失时 fail-closed 返回 **503** 绝不静默跳过。本地联调须显式同时设 `ENVIRONMENT=development` 与 `TURNSTILE_DEV_BYPASS=1` 才能绕过（严禁进入生产）；site key 与 secret 必须配套。
5. **表单**：改为 `fetch` POST `/api/inquiry`，提供 submitting / success / error / retry 状态与字段级错误提示；移除 mailto 提交路径，侧栏保留直邮与电话作为联系入口。
6. **隐私**：只收集完成询盘必要字段，不记录 IP、设备指纹等无关个人信息。

## 理由

- 不迁移到 Workers Static Assets：现有 Pages 静态托管已满足需求。
- 不引入大型客户端框架或 CMS：只为一条询盘 API 增加复杂度不划算。
- 先持久化再通知：邮件通道短暂故障不应造成线索丢失。
- 用 `zod`（项目依赖，见 `package.json`）做校验，不新增运行时依赖；校验纯函数归 `packages/core/src/validate.ts`。

## 后果

- 新增各 app 的 `apps/<id>/functions/`、`ops/migrations/` 目录与 Pages Function 运行时代码。
- 运行期 Secrets、构建期 site key 与域名交叉校验由配置契约与构建守卫检查（键集合 owner：`packages/inquiry/runtime-config.json`；具体配置命令见 `ops/deploy/cloudflare/inquiry.md` §2–§3）。
- 表单文案与 i18n 键随语言维护；上线前须按 [production-acceptance.md](../production-acceptance.md) 做真实浏览器 E2E（名称核验不能替代 Secrets 值与送达验证）。
- 测试覆盖纯校验函数、配置契约、SQL 集成与入口契约。

## 备选方案（未采纳）

- 独立 Worker + Queue：运维复杂，超出当前规模需求。
- 第三方表单服务（Formspree 等）：数据落在外部，不符合数据最小化与自有 D1 要求。
- 保留 mailto 为主通道：无法保证线索可靠入库与统计。

## 后续演进与当前落地口径

以下取代早期过渡形态，当前事实只保留结论并指向 owner（不复制配置清单）：

- **通知通道**：已由早期通用 webhook 改为 **Cloudflare Email Sending REST API**（Pages Functions 无 `send_email` binding）；邮件失败写 `notification_status`（`submitted` / `failed` / `config_missing` 等）而不改询盘主状态。接口、重试与错误码见 `ops/deploy/cloudflare/inquiry.md` §4。
- **人机验证与本地开关**：服务端严格执行上述 fail-closed 与显式开发绕过双变量约定，配置与跨域校验细节见 `ops/deploy/cloudflare/inquiry.md` §2–§3。
- **D1 结构迁移**：改为追加式版本化 SQL 迁移（只追加新编号、不修改已发布迁移）；当前全部迁移文件、登记位置与初始化步骤见 `ops/deploy/cloudflare/d1.md` §2。
- **限流摘要**：邮箱限流摘要已由裸 SHA-256 改为带密钥 HMAC-SHA-256（`RATE_LIMIT_HMAC_SECRET`）；历史迁移文件内联注释按冻结约定不改，原因见 `ops/deploy/cloudflare/d1.md` §2 注记。
- **共享实现**：两 app 的 Pages Function 入口已收敛为薄导出，共享 handler 位于 `packages/inquiry/src/handler.ts`，见 [ADR 0004](0004-inquiry-shared-handler.md)。
