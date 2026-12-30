# 生产发布验收清单

> 用真实域名执行。本清单只拥有「发布前要勾选什么、通过标准是什么」；命令表、质量门与 CI 说明归 `docs/上手指南.md` §2.2/§8，发布序列、smoke 命令、占位清单与分支保护归 [ops README](../ops/deploy/cloudflare/README.md)，历史实测记录以 git 历史为准。

## 0. 发布入口

- [ ] 本地工程检查通过：按 `docs/上手指南.md` §8 完成类型检查、单测、文档对账、架构守卫、lint 与目标 app 构建；涉及布局/预算/视觉时另跑该节对应检查（完整命令见 `docs/上手指南.md` §2.2，CI 两 job 与分支保护说明见 `docs/上手指南.md` §8 与 [ops README](../ops/deploy/cloudflare/README.md) §1）。
- [ ] 严格闸门与 Secrets 名称核验按需执行：占位/严格构建命令见 [ops README](../ops/deploy/cloudflare/README.md) §5，Secrets 核验步骤与预期见 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) §6（名称核验不等于值正确，值由下方 E2E 确认）。
- [ ] 推送 / 合并 `main` 后核对 Cloudflare Pages 部署的 commit SHA 与预期发布 SHA 一致，并确认该 commit 的 CI `checks` 与 `build` 状态均通过；核对 Pages 自动部署事实（CI 不代替 Pages 部署，也不阻断它）。
- [ ] 完成下方 §1–§3 全部人工验收；本地检查与构建守卫只是工程门禁，不代表可上线。

## 1. 域名、页面与 SEO

- [ ] 各 app 的 `apps/<id>/astro.config.mjs` 中 `site` 已是真实域名并与 Pages 自定义域一致；`apps/<id>/wrangler.toml` 的 `database_id` 非全零占位。
- [ ] 线上 smoke 全部通过：按 [ops README](../ops/deploy/cloudflare/README.md) §3 的 curl 清单逐项实测，状态码、语言与响应头均符合该节预期。
- [ ] 404 验收：`html lang` 正确、`noindex` 生效且不输出 canonical / hreflang / `og:url` / JSON-LD；尾斜杠、robots 与 sitemap 行为符合 `.opencode/rules/seo.md` 约束。
- [ ] 索引开关验收：开放索引前 `site.json` 的 `noindex` 与预期一致；若改为 `false`，验证 canonical 自引用、全语言 + `x-default` hreflang 与 sitemap 排除 404（可选 `REQUIRE_NOINDEX_FALSE=1` 闸门见 `docs/上手指南.md` §8）。

## 2. 运行配置与数据

- [ ] `npm run check:secrets -- --app <id>` 通过：Secret 名称清单以 `packages/inquiry/runtime-config.json` 为准，生产无 `TURNSTILE_DEV_BYPASS`。
- [ ] 域名与变量配置核对通过：`TURNSTILE_EXPECTED_HOSTNAME` 与 `apps/<id>/wrangler.toml` 生产域名一致；`PUBLIC_TURNSTILE_SITE_KEY` 与 `SITE_URL` 已配置且改动后已重新 build / 部署（交叉校验与写入步骤见 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) §2–§3）。
- [ ] D1 结构与迁移核对通过：表、列、默认值、非空约束、主键与索引与 `ops/migrations/` 一致，无遗留测试表/索引（核对方法见 [d1.md](../ops/deploy/cloudflare/d1.md) §7）。
- [ ] 真实浏览器询盘 E2E（各 app 各一次，带 Turnstile token）：HTTP 200 → D1 记录 `status='new'`、对应入口 `cta_id`（如从 `?cta=header` 进入则为 `'header'`）、`notification_status='submitted'`、`provider_message_id` 非空 → 收件箱收到通知并含对应 CTA 行（错误码排查见 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) §4）。
- [ ] 反垃圾与限流行为符合预期：无 token `POST /api/inquiry` 返回 400（503 表示 Secret 缺失）；应用层与边缘层阈值表现与 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) §5 一致；测试询盘与测试限流数据验证后已从 D1 清理，导出文件未入库。
- [ ] D1 备份与恢复演练含真实数据行核对，导出文件不入库（流程见 [d1.md](../ops/deploy/cloudflare/d1.md) §5）。

## 3. 仍需人工确认

- [ ] 邮件失败状态与人工补发演练：受控触发发送异常时 `notification_status` 与线索保留行为符合 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) §4 预期，人工补发不重复建单。
- [ ] 移动端真机提交与字段错误提示可读（自动化部分已由布局/视觉检查覆盖）。
- [ ] 无障碍人工读屏/对比度走查按 [a11y-checklist.md](a11y-checklist.md) SOP 完成并留记录。
- [ ] 隐私政策、consent 策略、Search Console/分析与线索目标由业务/法务确认并记录。
- [ ] 询盘保留策略与备份/RPO 边界确认：当前口径与后续调整归 [d1.md](../ops/deploy/cloudflare/d1.md) §6 与 §6.1。
- [ ] `MAIL_TO` 验证与发信域名 onboarding 状态确认；长期使用专用最小权限 Token，令牌暴露后按 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) 安全事项轮换。
