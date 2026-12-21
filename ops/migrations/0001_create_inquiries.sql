-- 版本化 migration 0001：询盘表初始结构（含 CTA 归因字段）。已发布，不可变；后续变更见 0002+。
-- 本地演练：npx wrangler d1 execute <DB> --local --config apps/<id>/wrangler.toml --file=ops/migrations/0001_create_inquiries.sql
-- 生产执行：npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml --file=ops/migrations/0001_create_inquiries.sql
-- 注意：迁移文件不可变——0001 已发布，禁止再修改本文件；后续 schema 变更只追加新编号文件（0002、0003…）。
-- 禁止在生产库直接改结构；本地演练与生产执行都用同一份只追加的迁移序列。
-- 幂等：CREATE TABLE IF NOT EXISTS + 索引 IF NOT EXISTS——已建表的库重跑本文件不会破坏数据或结构。

CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  locale TEXT NOT NULL DEFAULT 'en',
  model TEXT NOT NULL,
  qty TEXT NOT NULL,
  conditions TEXT,
  company TEXT,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'web',
  status TEXT NOT NULL DEFAULT 'new',
  dedupe_key TEXT,
  cta_id TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_inquiries_created_at ON inquiries(created_at);
CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(status);
CREATE INDEX IF NOT EXISTS idx_inquiries_dedupe_key ON inquiries(dedupe_key);
CREATE INDEX IF NOT EXISTS idx_inquiries_cta_id ON inquiries(cta_id);

-- status 阶段：new（已写入待处理）→ replied（运营已回复）；notify_failed 是邮件投递失败标记，
-- 线索已保留可补发。API 受理 ≠ 最终送达，须查 Email Sending Activity log 与收件箱确认。
