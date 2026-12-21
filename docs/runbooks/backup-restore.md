# Runbook：D1 备份与恢复演练

> 数据库：app 同名 D1 库（industry / beauty，binding `DB`）。命令细节见 `ops/deploy/cloudflare/README.md` §4。

## 1. 备份策略（待生产环境确认后执行）

- 频率：建议每日一次全库导出，重大变更前额外导出一次。
- 保留：至少保留最近 7 份；备份文件不提交仓库（`.sql` 在 `.gitignore` 中忽略）。
- 存放：加密对象存储或受控目录，访问权限最小化。
- 责任人：运维/站点管理员。

## 2. 备份命令

```sh
npx wrangler d1 export industry --remote --output=backup-inquiries-<日期>.sql
```

本地演练用 `--local`。导出后校验文件非空、包含 `CREATE TABLE inquiries`。

## 3. 恢复演练步骤

1. 在**非生产**库执行：`wrangler d1 execute <预览库> --remote --file=backup-inquiries-<日期>.sql`。
2. 校验行数与关键字段：`SELECT COUNT(*), MIN(created_at), MAX(created_at) FROM inquiries;`。
3. 抽查若干条询盘的 email / model / status 与备份一致。
4. 记录演练耗时、数据完整性结论与发现的问题。
5. 演练完成后清理临时备份文件。

## 4. 恢复要点

- 先备份当前生产数据，再执行恢复，避免二次覆盖。
- Schema 变更只追加新编号迁移文件（`ops/migrations/0001_create_inquiries.sql` 已发布不可改；`0002_add_rate_limit.sql` 建 `rate_limits`；`0003_add_notification_status.sql` 拆分通知状态），按序在目标库执行；`0001`/`0002` 用 `CREATE ... IF NOT EXISTS` 可安全重跑，`0003` 是一次性 `ALTER TABLE ADD COLUMN`（执行前核对列不存在、不可重跑），恢复后确认表结构与迁移序列一致。
- 恢复期间询盘 API 可能短暂不可用，提前公告或择低峰执行。
- 恢复后跑 `docs/production-acceptance.md` 的 `POST /api/inquiry` 项。

## 5. 演练记录模板

| 日期 | 备份文件 | 目标库 | 耗时 | 行数一致 | 问题 | 执行人 |
|---|---|---|---|---|---|---|
| 2026-12-16 | backup-industry-20261216.sql（801 B，含 `CREATE TABLE inquiries`） | industry-restore-test（临时，演练后已删） | 约 30s（导出 8s + 建库 6s + 恢复 16s） | ✅ 0=0（生产库当前无数据，表结构恢复正确、num_tables=1） | 无 | AI（经授权） |

> 本次为**空库**演练：验证了备份→建库→恢复→校验→清理的完整流程与表结构正确性；因生产 `inquiries` 当前 0 行，未能验证数据行逐条一致。待生产有真实数据后应再演练一次含数据行的恢复。
