-- 版本化 migration：询盘限流计数表（0001 之后只追加，禁止修改已发布迁移）。
-- 本地演练：npx wrangler d1 execute <DB> --local --config apps/<id>/wrangler.toml --file=ops/migrations/0002_add_rate_limit.sql
-- 生产执行：npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml --file=ops/migrations/0002_add_rate_limit.sql
-- 幂等：CREATE TABLE IF NOT EXISTS——已建表的库重跑不破坏数据。
--
-- 为什么单独建表： inquiries 是「每次提交一行」的日志表，无法用它做「窗口内次数」的原子计数器。
-- 本表每个 email_hash 一行，配合应用层的单条 UPSERT … RETURNING 原子维护窗口计数，
-- 消除原「先 SELECT COUNT(*) 再 INSERT」的 TOCTOU 竞态（并发同邮箱提交可各自查得未超限而全部通过）。

CREATE TABLE IF NOT EXISTS rate_limits (
  email_hash TEXT PRIMARY KEY,          -- 规范邮箱的 SHA-256，仅用于计数，不存明文、不认证
  window_start TEXT NOT NULL,           -- 当前计数窗口起点（datetime('now')）
  count INTEGER NOT NULL DEFAULT 0      -- 当前窗口内已受理的提交次数
);
