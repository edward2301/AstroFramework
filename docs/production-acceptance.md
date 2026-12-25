# 生产发布验收清单

> 用真实域名执行；命令细节见 [Cloudflare 运维入口](../ops/deploy/cloudflare/README.md) 与 [d1.md](../ops/deploy/cloudflare/d1.md) / [inquiry.md](../ops/deploy/cloudflare/inquiry.md)。历史实测记录以 git 历史为准，本节只保留发布前 live 清单与待人工确认项。

## 0. 发布入口

- [ ] 合并/push 前从 `main` ref 手动触发 `.github/workflows/release.yml`（`workflow_dispatch`，非 main 首步失败）；输入目标 app 与真实 `site_url`，严格闸门任一步失败不得发布。
- [ ] 记录 Actions run 链接与日志里的 `GATE_SHA`；push 前核对 main 当前 SHA 与该 SHA 一致，前进则重跑。
- [ ] 合并后核对 Cloudflare Pages 部署的 commit SHA 与 `GATE_SHA` 一致；三者不一致则停止发布并排查。
- [ ] 完成下方人工验收；CI 绿只是工程门禁，不代表可上线。发布模型：push `main` → Pages Git 集成自动 build + deploy；`release.yml` 不直接部署。

> **分支保护核验（2026-12-25）**：`main` 的必需检查为 `global-checks` / `checks (industry)` / `checks (beauty)`，`strict=true`、`enforce_admins=true`、`required_approving_review_count=1`，禁止强推与删除分支。管理员账号（`viewerPermission=ADMIN`）创建临时 PR 实测为 `REVIEW_REQUIRED` / `BLOCKED`，无法绕过人工审批；测试 PR 已关闭，临时分支已删除。

## 1. 域名、页面与 SEO

- [ ] 各 app 的 `astro.config.mjs` 的 `site` 已是真实域名，与 Cloudflare 自定义域一致；`wrangler.toml` 的 `database_id` 非占位。
- [ ] 线上 smoke 全部通过（命令见 [ops README](../ops/deploy/cloudflare/README.md) §3）：404、`/404.html` 直访 301、尾斜杠、正常页 200、中文 404、安全响应头、无 token 询盘返回 400、D1 只读查询。
- [ ] 404 为 `noindex`，不输出 canonical / hreflang / og:url / JSON-LD；尾斜杠、robots、sitemap 行为与 `site.json` 的 noindex 设置一致。
- [ ] SEO 技术项：`noindex=true` 时不输出 canonical/hreflang/JSON-LD；若改为 `false`，验证 canonical 自引用、en / zh-CN / x-default 三语 hreflang 与 sitemap 排除 404。
- [ ] `REQUIRE_NOINDEX_FALSE=1` 仅在决定开放索引时使用；默认保持当前站点决定。

## 2. 运行配置与数据

- [ ] `npm run check:secrets -- --app <id>` 通过：清单中的 8 个运行期 Secrets 齐全，生产无 `TURNSTILE_DEV_BYPASS`。名称核验不等于值正确，值由下方 E2E 确认。
- [ ] `PUBLIC_TURNSTILE_SITE_KEY`、`SITE_URL` 已在两个 Pages 项目的构建环境变量配置；构建期变量改动已重新 build，运行期 Secret 改动已重新部署。
- [ ] D1 按 [d1.md](../ops/deploy/cloudflare/d1.md) 完成迁移，表结构、列默认值、非空约束、主键与索引与 `ops/migrations` 一致；无遗留测试表/索引。
- [ ] 真实浏览器询盘 E2E（两个 app 各一次，带 Turnstile token）：HTTP 200 → D1 记录 `status='new'`、`cta_id='header'`（从 `?cta=header` 进入）、`notification_status='submitted'`、`provider_message_id` 非空 → 收件箱收到通知并含 CTA 行。
- [ ] 无 token 的 `POST /api/inquiry` 返回 400；10 秒内连发超过 5 次命中边缘 429，正常单次提交不受影响。
- [ ] 测试询盘与测试限流数据验证后从 D1 清理；备份/导出文件不入库。

## 3. 仍需人工确认

- [ ] 邮件失败状态与人工补发：受控触发配置缺失/发送失败时 `notification_status='failed'` 或 `config_missing` 可观察，按 `d1.md` / `inquiry.md` 补发不重复建单（Activity log 可选，以收件箱 + `provider_message_id` 交叉确认）。
- [ ] 移动端真机提交与字段错误提示可读（本地 390px 视口与 Playwright 已覆盖自动化部分）。
- [ ] 无障碍人工读屏/对比度走查按 [a11y-checklist.md](a11y-checklist.md) SOP 完成并留记录。
- [ ] 隐私政策、consent 策略、GSC/分析、线索漏斗目标由业务/法务确认并记录。
- [ ] D1 备份恢复演练含数据行；RPO/RTO 目标由业务确认后写入 `ops/deploy/cloudflare/d1.md`。
- [ ] 运营确认 `MAIL_TO` 与发信域名 onboarding 状态；长期使用不过期的专用 Email Sending Token，泄露或进入会话后立即轮换。

## 4. 已记录的最新验证（2026-12-25）

- `check:secrets`：industry / beauty 两个 Pages 项目 8 个必需 Secrets 齐全、无生产禁止项。
- 真实浏览器提交：两个 app 均通过 Turnstile，D1 写入，通知状态 `submitted`，两封邮件已确认收到；测试询盘与限流记录已清理。
- 远程 D1 结构已与 `ops/migrations/0001`～`0003` 逐项核对一致；遗留 `notification_outbox` 已删除。
- 以上为 2026-12-25 验证结论；历史命令与输出以 git 提交记录为准。
