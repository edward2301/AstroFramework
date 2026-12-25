# Changelog

## Unreleased — 2026-12-25

### Added

- 新增 `packages/inquiry/runtime-config.json`，集中声明询盘必需 Secrets、公开构建变量与 Turnstile action；`check-secrets`、初始化脚本与 Secrets 卫生检查共用该清单。
- 新增询盘真实 SQLite 集成测试，执行 `0001`～`0003` 迁移并覆盖写入、去重、限流窗口与通知状态。
- 新增运行配置契约测试与架构守卫子路径回归测试。

### Changed

- 补齐生产配置门禁：`RATE_LIMIT_HMAC_SECRET`、`TURNSTILE_EXPECTED_HOSTNAME`、`TURNSTILE_EXPECTED_ACTION` 纳入必需 Secret 清单。
- 发布构建与 Cloudflare Pages 构建缺少 `PUBLIC_TURNSTILE_SITE_KEY` 时直接阻断。
- 两个 app 的 `static.ts` 切断对 `render.ts` 的循环导入。
- 架构守卫支持识别 `@astro-framework/<appId>/...` 子路径。
- 统一文档、规则与技能中的单 D1 设计表述：每 app 一份 D1，不设独立 staging / preview 库，本地用 `--local`，Pages 预览复用生产绑定。

### Fixed

- 修正 `QuoteBody.astro` 中“缺少 site key 仍可降级提交”的过期说明。
- 修正 handler 与运维文档中的旧 Secrets 清单、占位值说明及 SHA-256 注释。
- 清理远程 D1 遗留的 `notification_outbox` 表及索引。

### Verified

- `npm run test`：37 个测试文件、387 个用例通过。
- `npm run test:all`：37 个测试文件、387 个用例通过。
- `npm run lint`：通过。
- `npm run check:architecture`：通过。
- `npm run check:docs`：文档对账与 17 个 skill 自检通过。
- `npm run build:all`：`industry` 与 `beauty` 构建成功。
- 严格模式缺少 `PUBLIC_TURNSTILE_SITE_KEY` 时构建按预期阻断。
- `check:secrets`：两个 Pages 项目 8 个必需 Secrets 齐全、无生产禁止项。
- 真实浏览器询盘验证：两个站点均通过 Turnstile，D1 写入成功，通知状态为 `submitted`，两封邮件已确认收到；测试询盘与限流记录随后已清理。
- 远程 D1 结构与 `ops/migrations/0001`～`0003` 逐项比对一致，两个库当前 `inquiries` / `rate_limits` 均为 0 行。
