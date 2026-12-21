-- 版本化 migration 0003：询盘业务状态与邮件通知状态拆分。追加式，不修改 0001 / 0002。
-- 本地演练：npx wrangler d1 execute <DB> --local --config apps/<id>/wrangler.toml --file=ops/migrations/0003_add_notification_status.sql
-- 生产执行：同上改 --remote；执行前先 PRAGMA table_info(inquiries) 确认列不存在
--   （SQLite 的 ALTER TABLE ADD COLUMN 不支持 IF NOT EXISTS，本文件不可重复执行）。
--
-- notification_status 取值：
--   pending        尚未处理（默认）
--   submitted      邮件服务已受理请求（≠ 最终送达，须查 Activity log 与收件箱）
--   failed         通知请求失败，需检查或人工补发
--   config_missing 缺少邮件配置，没有执行发送
-- inquiries.status 只承载询盘生命周期：new / replied / closed。

ALTER TABLE inquiries ADD COLUMN notification_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE inquiries ADD COLUMN provider_message_id TEXT;
ALTER TABLE inquiries ADD COLUMN notification_error TEXT;

-- 历史数据迁移：旧 notify_failed 同时表达「线索已保留」与「通知失败」，拆到两列。
UPDATE inquiries SET status = 'new', notification_status = 'failed'
  WHERE status = 'notify_failed';

CREATE INDEX IF NOT EXISTS idx_inquiries_notification_status ON inquiries(notification_status);
