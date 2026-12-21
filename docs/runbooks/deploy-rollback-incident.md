# Runbook：发布、回滚与事故处置

> 适用：Cloudflare Pages 静态站点 + Pages Functions 询盘 API + D1。
> 与 `ops/deploy/cloudflare/README.md` 配套；本文记录流程，具体命令以该 README 为准。

## 1. 发布前检查

1. `main` 上 CI 全绿（工作流与门禁见 `.github/workflows/ci.yml` 与 `docs/上手指南.md` §2.2）。
2. `npm run build` 本地通过；`npm run check:redirects` 通过。
3. 若涉及 D1 结构变更：已追加新编号迁移文件（`0001` 已发布不可改，`0002_add_rate_limit.sql` 建 `rate_limits`，`0003_add_notification_status.sql` 拆分通知状态），且先在预览库按序验证：`0001`/`0002` 用 `CREATE ... IF NOT EXISTS` 可安全重跑；`0003` 是一次性 `ALTER TABLE ADD COLUMN`，执行前核对列不存在、不可重跑。
4. 若涉及询盘 API：Secrets（Turnstile / Cloudflare Email Sending 四项）已在 Cloudflare 配置，且不在仓库中。
5. 记录本次部署对应的 commit SHA。

## 2. 发布

- 常规：`npm run deploy`（构建后 `wrangler pages deploy`）。
- Pages Git 集成：合并到 `main` 自动部署；Root / 构建命令 / 产物目录见 `ops/deploy/cloudflare/README.md` §1.3。
- 发布后立即执行 `docs/production-acceptance.md` 的 smoke checklist。

## 3. 静态版本回滚

- Pages 控制台或 `wrangler pages deployment list` 找到上一个健康部署，执行回滚。
- 静态回滚不影响 D1；若数据也需回滚，见下节。
- 回滚后重跑 smoke checklist，确认询盘 API 仍可用（旧版本若不含 API，POST 会 404）。

## 4. D1 数据回滚边界

- **Pages 回滚不会回滚 D1**，两者必须分别处理。
- 优先用时间点恢复：先 `wrangler d1 export` 备份当前数据，再用备份文件 `--file` 恢复到目标状态。
- Schema 变更只追加新编号迁移文件（`0001` 已发布不可改，`0002_add_rate_limit.sql` 建 `rate_limits`，`0003_add_notification_status.sql` 拆分通知状态）并在目标库按序执行：`0001`/`0002` 用 `CREATE ... IF NOT EXISTS` 可安全重跑，`0003` 是一次性 `ALTER TABLE ADD COLUMN`（执行前核对列不存在、不可重跑）；禁止直接改生产库结构后不留记录。
- 恢复演练步骤见 `docs/runbooks/backup-restore.md`。

## 5. 事故处置

### 询盘提交失败（前端报错 / 500）

1. 查 Pages Functions 日志：`npx wrangler pages deployment tail`。
2. 按错误类别定位：D1_ERROR（表/字段/连接）、Turnstile（密钥或校验失败）、邮件通知失败。
3. 若 D1 已有记录但邮件未发：不必重发前端请求，按 `notification_status='failed'` 或 `notification_status='config_missing'` 查询后补发（`notification_status='submitted'` 仅表示邮件服务受理，须查 Activity log 与收件箱确认送达）；
   失败原因看 Pages Functions 日志（HTTP 状态 / 业务码 / timeout），API 是否受理查 Email Sending
   Activity log（受理 ≠ 最终送达）。补发成功后按 ops README §4 把 `status` 改为 `replied`。
4. 若 D1 无记录：检查 migration 是否已应用到生产库。
5. 恢复后再次跑 smoke checklist 的 `POST /api/inquiry` 项。

### 构建红灯

1. 读 CI 日志，定位是依赖安装、文档对账、内容体检、类型检查、单测还是构建阶段。
2. 依赖类问题先查 `npm ls lightningcss` 与 `.nvmrc` 版本；不要删 lockfile。
3. 修复后在独立分支验证，再合并。

## 6. 责任与记录

- 技术负责人：架构、CI、API、回滚决策。
- 运维/站点管理员：域名、Secrets、D1、恢复演练。
- 每次事故记录：时间、commit、部署版本、API 错误类别、线索写入状态、处置人与结果。
