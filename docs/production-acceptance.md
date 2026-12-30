# 生产发布验收清单

> 用真实域名执行；命令细节见 [Cloudflare 运维入口](../ops/deploy/cloudflare/README.md) 与 [d1.md](../ops/deploy/cloudflare/d1.md) / [inquiry.md](../ops/deploy/cloudflare/inquiry.md)。历史实测记录以 git 历史为准，本节只保留发布前 live 清单与待人工确认项。

## 0. 发布入口

- [ ] 推送前在本地跑工程检查：类型检查 `npm run check:all`（各 app `astro check`，单 app 用 `npm run check`）、`npm run check:docs`、`npm run check:architecture`、`npm run lint`、`npm run test:all`、`npm run build -- --app <id>`；涉及布局与结构契约时另跑 `npm run check:layout -- --app <id> 1600` / `390` 与 `npm run test:visual`。`.github/workflows/ci.yml` 会在 push `main` / PR 上并行运行 `checks`（App 配置、统一版本、内容体检、单测、文档对账、架构守卫、lint、新 App 验收与类型检查）与 `build`（`build:all`）；布局/视觉检查、Secrets 核验与严格构建仍需本地或手动执行。部署仍由 Pages Git 集成触发；是否阻断合并/直推由 GitHub 分支保护配置决定。
- [ ] 需要生产 Secrets 核验时运行 `npm run check:secrets -- --app <id>`；需要严格构建时运行 `REQUIRE_REAL_CONTENT=1 npm run validate -- --app <id>` 与 `SITE_URL=https://<domain> REQUIRE_REAL_DOMAIN=1 npm run build -- --app <id>`。
- [ ] 推送 / 合并后核对 Cloudflare Pages 部署的 commit SHA 与预期发布 SHA 一致，并确认该 commit 的 `checks` 与 `build` 状态均为通过。
- [ ] 完成下方人工验收；本地检查与 Pages 构建守卫只是工程门禁，不代表可上线。

> **分支保护现状**：2026-12-25 曾移除全部 Actions 工作流与旧必需检查；2026-12-27 恢复 `.github/workflows/ci.yml`，现为并行 `checks` 与 `build` 两 job。`main` 当前仍无 required status checks、允许直接 push（推送前跑本地检查；CI 在 push 后运行，**不会阻止** Pages 自动部署）；如要让 CI 成为合并闸门，需在 GitHub 仓库 Settings → Branches 启用「Require a pull request before merging」并把 `checks` / `build` 设为必需检查。仍保留 `enforce_admins=true`、禁止强推与删除分支。

## 1. 域名、页面与 SEO

- [ ] 各 app 的 `astro.config.mjs` 的 `site` 已是真实域名，与 Cloudflare 自定义域一致；`wrangler.toml` 的 `database_id` 非占位。
- [ ] 线上 smoke 全部通过（命令见 [ops README](../ops/deploy/cloudflare/README.md) §3）：404、`/404.html` 直访 301、尾斜杠、正常页 200、中文 404、安全响应头、无 token 询盘返回 400、D1 只读查询。
- [ ] 404 为 `noindex`，不输出 canonical / hreflang / og:url / JSON-LD；尾斜杠、robots、sitemap 行为与 `site.json` 的 noindex 设置一致。
- [ ] SEO 技术项：`noindex=true` 时不输出 canonical/hreflang/JSON-LD；若改为 `false`，验证 canonical 自引用、全部语言 + `x-default` 的 hreflang 与 sitemap 排除 404。
- [ ] `REQUIRE_NOINDEX_FALSE=1` 仅在决定开放索引时使用；默认保持当前站点决定。

## 2. 运行配置与数据

- [ ] `npm run check:secrets -- --app <id>` 通过：`packages/inquiry/runtime-config.json` 清单中的运行期 Secrets 齐全，生产无 `TURNSTILE_DEV_BYPASS`。名称核验不等于值正确，值由下方 E2E 确认。
- [ ] `TURNSTILE_EXPECTED_HOSTNAME` 与该 app `wrangler.toml` `[vars]` 的 `SITE_URL` 生产域名一致（初始化脚本写入前已交叉校验；手工写入时人工核对）。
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
- [ ] D1 备份恢复演练含数据行；询盘保留策略以 `ops/deploy/cloudflare/d1.md` §6.1 为准（当前不设保留期、不做自动清理），RPO/RTO 暂不设目标。
- [ ] 运营确认 `MAIL_TO` 与发信域名 onboarding 状态；长期使用不过期的专用 Email Sending Token，泄露或进入会话后立即轮换。

## 4. 已记录的最新验证（2026-12-25）

- `check:secrets`：industry / beauty 两个 Pages 项目运行期必需 Secrets 齐全、无生产禁止项。
- 真实浏览器提交：两个 app 均通过 Turnstile，D1 写入，通知状态 `submitted`，两封邮件已确认收到；测试询盘与限流记录已清理。
- 远程 D1 结构已与 `ops/migrations/0001`～`0003` 逐项核对一致；遗留 `notification_outbox` 已删除。
- 以上为 2026-12-25 验证结论；历史命令与输出以 git 提交记录为准。
