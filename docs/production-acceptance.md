# 生产发布验收清单

> 用真实域名执行；占位域名在 `CI=true` / `REQUIRE_REAL_DOMAIN=1` 下会被构建守卫拒绝。
> 命令细节见 `ops/deploy/cloudflare/README.md` §5 与 `docs/runbooks/deploy-rollback-incident.md`。

## 0. 发布入口（先过闸门）

- [ ] 在 push 到 `main` 前手动触发 `.github/workflows/release.yml`（`workflow_dispatch`），
      **必须从 `main` ref 触发**（非 main 会在首步失败），输入目标 app 与真实 `site_url`；
      该流程严格闸门**阻断**，任一步失败不得 push。
- [ ] 记录本次 Gate 的 Actions run 链接与日志里的 `GATE_SHA`（被检查的 commit）；push 前核对
      `main` 当前 SHA 与该 SHA 一致，若 `main` 已前进则重新运行 Gate。
- [ ] 留痕勾稽：用 `gh run list --commit "$GATE_SHA"` 记录同 SHA 的 CI run URL，合并/推送后核对 Cloudflare Pages deployment 的 commit SHA 与 `GATE_SHA` 一致；三者不一致则停止发布并排查。
> **勾稽记录（2026-12-23，PR #1）**：合并 commit `5db7ad9`；CI run `https://github.com/edward2301/AstroFramework/actions/runs/51307244901`（`global-checks` / `checks (industry)` / `checks (beauty)` 全 success）；Cloudflare Pages 生产部署 industry `4a109d08-1808-4ed0-baf8-d0d6c1c3813f`、beauty `c506f1ec-db67-4f46-9847-1ec497a9d2a1`（均 `deploy/success`）。
> **发布模型**：`main` 的 push 即生产部署触发动作（Cloudflare Pages Git 集成自动 build + deploy）。`main` 已由公有库服务端分支保护守住（要求 PR + 必需检查 + 审批，直接 push 会被拒绝）；`release.yml` 是发布前严格闸门，不直接部署，须先过闸门 + 完成本清单人工验收，再合并/推送到 `main`。闸门通过只对本次检出的 SHA 有效，不是永久"发布许可"，云端保护配置见 `docs/改进计划.md` R13。
> **production Environment 审批规则适用**：公有库支持 `required_reviewers`，`release.yml` 的 `environment: production` 在审批通过后才运行并读取生产 Secrets；云端配置与核对见 `docs/改进计划.md` R13。
- [ ] 已阅读 §6「真实内容与 Secrets」清单，真实域名/品牌/ICP 等占位项已按结论处理；`noindex` 按站点决定保持 `true`（非占位项，见 §6 与本节 noindex 项）。
- [x] CI 绿只代表工程构建与必需检查通过，**不代表**可上线；合并门禁另要求审批，上线仍须过 `release.yml` 与本清单人工验收。

## 1. 域名与传输

- [x] `apps/<id>/astro.config.mjs` 的 `site` 为真实域名（唯一来源）。
- [x] HTTPS 可用，证书有效，HTTP → HTTPS 跳转正常。
- [x] `apps/<id>/wrangler.toml` 的 `database_id` 已回填真实值，非全零占位。

## 2. 页面与路由

线上部署后 smoke 命令（404 / 404.html 301 / 尾斜杠 3xx / 正常页 200 / 中文 404 /
`check-redirects.mjs` / 安全响应头 / `/api/inquiry` 错误响应 / D1 binding 指向）
唯一 owner 为 `ops/deploy/cloudflare/README.md` §5「部署后验证」，本文不重复命令。

- [x] 404 页为 `noindex`，不输出 canonical / hreflang / og:url / JSON-LD（noindex 页不声明语言版本与结构化数据）。
- [x] 尾斜杠行为一致（308 归一）。
- [x] `robots.txt` 可访问（`Disallow: /`）；当前 `noindex=true` 下不生成 sitemap（`/sitemap-index.xml` 等返回 404 属预期，404 页更不会进 sitemap）。若日后将 `noindex` 改为 `false`，须重新验证 sitemap 生成与 404 排除。

## 3. SEO 技术

- [x] 当前 `noindex=true`：canonical / hreflang alternate / og:url 不输出，与 SEO 规则一致（已实测）；若改 `noindex=false`，须验证 canonical 自引用与三语 hreflang（en / zh-CN / x-default）齐全。
- [x] en / zh 页 `og:locale` 按语言正确（en_US / zh_CN）；noindex 下不声明完整 hreflang alternate 属正确行为。
- [x] Product 结构化数据不输出虚构价格或 Offer（noindex 下 JSON-LD 整体不输出，已核实）。

## 4. 询盘链路（关键）

```sh
curl -X POST https://<域名>/api/inquiry \
  -H 'Content-Type: application/json' \
  -d '{"model":"A1","qty":"200","name":"Test","email":"test@example.com","locale":"en"}'
# 期望 {"ok":true,...}；随后在 D1 查询到记录，且 Cloudflare Email Sending Activity log 有 message_id、收件箱收到通知。
# 注意：生产已配 TURNSTILE_SECRET 时（fail-closed），此 curl 因无 token 会返回 400「人机验证失败」——
#       这是正确行为。带 Turnstile 的端到端验收须用浏览器真实提交（widget 生成 token）。
#       切勿为方便 curl 临时移除 secret：缺 secret 时服务端 fail-closed 返回 503，不会放行。
```

- [x] Turnstile secret / Cloudflare Email Sending 四项 Secrets 已配置（见 §6 与 ops README §9）。
- [x] 发信域名已 onboard（自动 SPF/DKIM/DMARC）、收件箱为已验证目标地址（Free 档）、API Token 已建——2026-12-19 实测：Email Routing 返回已验证地址 `hsyx_com@foxmail.com`，真实提交后收件箱收到通知（见上方实测记录）。DNS 的 SPF/DKIM/DMARC 记录未能独立核验（本机 DNS 查询超时 + DNS API 缺权限），onboarding 自动配置属间接证据。
- [ ] 邮件失败时 D1 记录保留、`notification_status='failed'`（缺配置为 `config_missing`，受理为 `submitted`）；409/429 重试一次的逻辑可观察。
- [x] `0001_create_inquiries.sql`、`0002_add_rate_limit.sql`、`0003_add_notification_status.sql` 已在两生产库按序执行（`0001` 含 `cta_id`，`0002` 建限流计数表，`0003` 拆分通知状态）；`0003` 实测结果见下方「0003 迁移核验记录」。
- [ ] 带 `?cta=header` 提交后 D1 的 `cta_id='header'`，邮件正文含 CTA 行（真实提交 E2E，待人工）。
- [ ] 移动端可完成提交，错误提示关联字段。

**0003 迁移核验记录（2026-12-19，只读实测）**

| 检查项 | industry 生产库 | beauty 生产库 |
|---|---|---|
| `notification_status` | TEXT，default `'pending'` | TEXT，default `'pending'` |
| `provider_message_id` | TEXT，default NULL | TEXT，default NULL |
| `notification_error` | TEXT，default NULL | TEXT，default NULL |
| `idx_inquiries_notification_status` 索引 | 存在 | 存在 |
| 残留 `status='notify_failed'` 行 | 0 | 0 |

查询方式：Cloudflare D1 REST API `POST /accounts/{account_id}/d1/database/{database_id}/query`，执行 `pragma_table_info('inquiries')`、`sqlite_master` 与 `COUNT(*)` 三类只读查询，两库均返回 `success=true`。当时 wrangler 的 D1 端点 `fetch failed`，故改用 API 直查；迁移脚本本身未改动，仍为只增不改。

**真实询盘 E2E 实测记录（2026-12-19，industry 生产库，脱敏）**

| 项 | 实测值 |
|---|---|
| 提交方式 | 真实页面浏览器提交（Turnstile widget token），industry 站 |
| 提交时间 | 2026-12-19 09:17:31 |
| 入库记录 | `id=6`，`model=A1`，`email=e2e-check-20261219@<测试邮箱域>`（已规范化小写），`status=new`，`cta_id=''` |
| 通知状态 | `notification_status='submitted'`，`notification_error=null`，`provider_message_id=<...@hsyxonline.top>` |
| 限流计数 | `rate_limits` 一行：`email_hash=04e597e2…`，`window_start=2026-12-19 09:17:31`，`count=1` |
| 邮件到达 | 收件箱已确认收到（含正文中的原始邮箱大小写） |
| beauty 库 | `inquiries` / `rate_limits` 均 0 行，未提交测试询盘 |

核验方式：Cloudflare D1 REST API 只读查询，与页面查询结果交叉核对一致。本轮未覆盖：`cta_id` 归因（带 `?cta=header` 的提交跳过）、失败态 `notification_status='failed'` 与人工补发（Pages Secret 值不可读、改错无法恢复，经授权讨论后取消）、移动端提交与错误提示、Activity log 单独核对（以 D1 `provider_message_id` + 收件箱到达替代）、WAF 规则（token 缺写权限，见文末章节）。

**真实询盘 E2E 实测记录（2026-12-24，industry 生产库，脱敏）**

| 项 | 实测值 |
|---|---|
| 提交方式 | 真人浏览器 `https://industry.hsyxonline.top/contact/quote/?cta=header` |
| 入库记录 | `id=7`，`model=A1`，`qty=250`，`email=r10-e2e-20261224@example.com`，`status='new'`，`cta_id='header'` |
| Turnstile（R10） | 生产 hostname/action 强校验通过，真 token 成功入库（自动化环境无法签发 token） |
| CTA 归因（C2） | `cta_id='header'` 生产生效（静态页改客户端读取 `?cta=` 后） |
| 限流摘要（R12） | `rate_limits` 新增 `email_hash=cf71b57c…`（HMAC-SHA-256，`count=1`） |
| 通知状态 | `notification_status='config_missing'`、`provider_message_id=null`、`notification_error=null`；收件箱未收到邮件 |
| 原因 | 生产运行期 `CF_ACCOUNT_ID` / `CF_EMAIL_TOKEN` / `MAIL_FROM` / `MAIL_TO` 至少一个为空（API 只回显名称、不回显值） |
| 恢复（已执行） | 用实测可发信的四项值重设两站 Secrets 并重部署（industry `4174b843`、beauty `b0781940`）；按 `docs/runbooks/deploy-rollback-incident.md` §5 对 `id=7` 补发，Email Sending 返回 `success=true`、`queued=["hsyx_com@foxmail.com"]`、`message_id=<BiiXZ1j5RHlchRBGRcpUWiwGpuKkHKTe5hnv@hsyxonline.top>`；D1 `notification_status='submitted'`、`provider_message_id` 同值、`notification_error=null` |
| 后续完整闭环（2026-12-24 06:18:38，`id=8`） | 真人浏览器新邮箱 `r10-email-verify-20261224@example.com` 提交 → `cta_id='header'`、`notification_status='submitted'`、`provider_message_id=<pHZzgoSfw8G9YBAlJzsRHiF70Zmazou4CgMw@hsyxonline.top>`、`rate_limits.email_hash=c5740fe3…`（HMAC-SHA-256）；收件箱 `hsyx_com@foxmail.com` 已确认收到邮件（含 `CTA: header`、备注 `R10/R06 email E2E`）。R10 / R06 C2 / R12 / 邮件送达全部通过 |
| 待办 | `CF_EMAIL_TOKEN` 当前为可自动刷新的 OAuth token，长期应换为 Dashboard 创建的「Email Sending: Edit」专用 API Token（不过期）；R06 剩余失败态 `failed`、移动端真机、Activity log 仍待人工窗口 |

## 5. 运维

- [ ] 邮件 SPF / DKIM / DMARC 已配置（Cloudflare Email Sending 域名 onboarding 自动完成，见 ops README §9）。
- [x] Secrets 未在仓库或构建日志中出现。
- [x] D1 备份与恢复演练已完成（见 `docs/runbooks/backup-restore.md`）。
- [x] 发布 / 回滚 / 事故 Runbook 已归档。

## 6. 真实内容与 Secrets（写入前逐项确认）

> 本节只列**精确路径与需核对的字段**，不固化真实值也不复制占位值。所有 `content/**`、`public/**`
> 资产属用户资产，写入或覆盖前必须逐项确认。各字段当前值以对应 app 的 `content/config/site.json`、
> `organization.json`、`pages/about.json` 与 `content/config/vertical.json` 为准（app config 是 owner，
> 本文档只给核对路径，不写具体值）。占位值由 `REQUIRE_REAL_CONTENT=1` 与 `REQUIRE_REAL_DOMAIN=1` 守卫拦截。

| 文件 | 需核对字段 | 核对说明（动态，以 app config 为准） |
|---|---|---|
| `apps/industry/content/config/site.json` | `name` / `shortName` / `titleSuffix` / `icp` | 品牌名、备案号逐字段业务签核；真实域名由 `SITE_URL` 注入；`noindex` 见下 |
| `apps/industry/content/config/organization.json` | 公司名 / 地址 / 电话 / 邮箱 / 成立年份 / 认证 | 逐字段与真实资质、联系方式核对 |
| `apps/industry/content/pages/about.json` | 正文品牌名 | 与 `site.json` 的 `name` 一致 |
| `apps/beauty/content/config/site.json` | `name` / `shortName` / `titleSuffix` / `icp` | 同上；并确认品牌定位（演示 / 可商用）已决策 |
| `apps/beauty/content/config/organization.json` | 公司名 / 地址 / 电话 / 邮箱 / 成立年份 / 认证 | 逐字段核对；邮箱不要与 industry 混用 |
| `apps/beauty/content/pages/about.json` | 正文品牌名 | 与 `site.json` 的 `name` 一致 |
| 两 app `content/config/vertical.json` | 占位检测正则 | 真实内容填完后复核 `placeholders` 是否仍命中 |

> `noindex` 不在上表：当前按站点决定保持 `true`（站点对外可见但不进搜索引擎索引），属主动决策而非待替换占位。发布闸门不强制改 `false`；若决定开放索引再改 `false` 并显式过 `REQUIRE_NOINDEX_FALSE=1`（见本节 noindex 核验项）。

上线核验项（每项都需真实环境证据，不以 CI 绿替代）：

- [x] 自定义域名已绑定；Cloudflare Pages 各环境已设置 `SITE_URL=https://<真实域名>`（`astro.config.mjs` 兜底为 `*.pages.dev`）。
- [x] 每 app 五个 Secrets（`TURNSTILE_SECRET` / `CF_EMAIL_TOKEN` / `CF_ACCOUNT_ID` /
      `MAIL_FROM` / `MAIL_TO`）已配置；`wrangler.toml` 的 `[vars]` 无同名键
      （`check:docs` 检查 #9 已守）；生产不得出现 `TURNSTILE_DEV_BYPASS`（本地联调还需
      `ENVIRONMENT=development` 同时满足才能绕过，代码层已强约束）。Release Gate 的
      `check:secrets` 核验这 5 个名称在生产 Pages 项目上存在（缺任一即阻断发布），
      并阻断生产禁止项 `TURNSTILE_DEV_BYPASS`，但**不核验值是否正确**；site key 配套、
      发信域名 onboard、收件箱验证仍须按下面两项真实提交确认。
- [x] Turnstile site key + secret 配套，真实表单提交通过 Siteverify（有 token → 200；
      secret 存在但无 token → 400）。
- [x] D1：`database_id` 已回填；迁移 `0001`、`0002`、`0003` 已按 `ops/deploy/cloudflare/README.md` §2 逐库按序执行，`0003` 的列 / 索引 / 历史数据已实测（见「0003 迁移核验记录」），不以仓库文档记载替代目标库实测。
- [x] 真实写入/查询验证：`rate_limits`、`notification_status` 在真实提交下的行为已通过（2026-12-19 实测记录）；`cta_id` 归因本轮跳过，仍未验收。
- [x] 邮件：Cloudflare Email Sending 受理（`status='new'`）、真实收件箱收到线索、D1 有 `provider_message_id` 与 `notification_status='submitted'`（2026-12-19 实测；Activity log 未单独核验，以 message id + 收件箱到达替代）。`notification_status='failed'` 补发流程本轮未演练。
- [x] 真实询盘 E2E：真实页面 POST → D1 记录 → 邮件到达，2026-12-19 已闭环（见实测记录）；失败补发环节本轮未演练。
- [x] `noindex` 按站点决定（当前保持 `true`，不对外索引；release workflow 不强制 `false`）；noindex=true 时 sitemap 不产出属正确行为，robots / 索引策略与之一致。若决定开放索引再改 `false` 并显式过 `REQUIRE_NOINDEX_FALSE=1` 闸门。
- [x] 备份恢复演练完成（`docs/runbooks/backup-restore.md`）。
- [ ] 隐私政策、consent 策略、GSC 与分析、线索漏斗真实数据目标已具备。

> **main 分支保护与 Environment 审批均适用**：本仓为 GitHub 公有库，分支保护 / Rulesets 与 Environment `required_reviewers` 均可用；`main` 要求 PR + 必需状态检查（`global-checks`、`checks (industry)`、`checks (beauty)`）+ 审批且禁止直接 push，CI 构成服务端合并门禁；先过 `.github/workflows/release.yml` 阻断步骤与 `production` Environment 审批、完成本清单人工验收，再合并到 `main` 触发生产部署。云端保护规则启用与核对见 `docs/改进计划.md` R13。

> **勾稽记录（2026-12-19）**：勾选依据为同日生产验收实测（域名 / HTTPS / 路由 / SEO / Secrets / D1 结构 / 静态扫描）与历史已完成记录 B4 / B5 / B6 / B9（2026-12-16 真实 E2E、备份演练、生产 smoke；台账见 `docs/改进计划.md` §5）。同日另完成一次真实询盘 E2E（industry 库，见 §4「真实询盘 E2E 实测记录」），据此勾选 rate_limits / notification_status 写入、邮件到达、E2E 主链路；`cta_id` 归因、失败态补发、移动端、Activity log 单独核验仍未覆盖。未勾选项保留为需真实提交证据或业务决策的人工项。

## 剩余人工验收清单（按类别整理）

> 以下为上文勾选后仍未覆盖的项，均需**真实环境操作或业务决策**，工程侧无法代做。按类别分组，每项给出执行方式与需留存的证据；完成后回到上文对应章节勾选原条目。编号 A/B/C/D 仅为本文整理用，不替代原清单章节号。其中 C4 / C5 的主链路（写入、通知状态、邮件到达）已于 2026-12-19 实测通过，`cta_id` 归因与失败补发仍未验证。

### A. 发布流程（2 项）

| # | 验收项（原章节） | 执行方式 | 需留存证据 |
|---|---|---|---|
| A1 | Release Gate 实跑（§0 第 1 项） | 在 push 到 `main` 前手动从 `main` ref 触发 `release.yml`（`workflow_dispatch`，非 main 首步失败），输入目标 app 与真实 `site_url`；任一步失败不得 push；push 前核对 main SHA 未前进，前进则重跑 | Actions run 链接 + 日志 `GATE_SHA` + 全部阻断步骤 success + main SHA 一致核对记录 |
| A2 | §6 占位项按结论处理（§0 第 2 项） | 逐字段核对两 app 的 `site.json` / `organization.json` / `about.json`（品牌名、ICP、公司名、地址、电话、邮箱、成立年份、认证），确认 `noindex` 保持 `true` 为主动决策 | 逐字段签核记录（历史编号 A10 / A11 / A12 / A13，台账见 `docs/改进计划.md` §5） |

### B. 发信配置（2 项）

| # | 验收项（原章节） | 执行方式 | 需留存证据 |
|---|---|---|---|
| B1 | 发信域名 onboard + 收件箱验证（§4） | Cloudflare Dashboard → Email Sending 完成域名 onboarding；Free 档确认 `MAIL_TO` 为已验证目标地址；确认 API Token 权限 | Dashboard 状态截图或记录 |
| B2 | SPF / DKIM / DMARC 生效（§5） | 随 onboarding 自动配置，用 DNS 查询验证三条记录已生效 | `dig` / DNS 查询结果 |

### C. 真实提交 E2E（6 项，需在浏览器 widget 生成 token）

> **执行约定**：用真实页面在浏览器提交（widget 生成 token）；curl 无 token 返回 400「人机验证失败」是 fail-closed 的正确行为，**不得**移除生产 `TURNSTILE_SECRET`。提交前记录时间、测试型号、测试邮箱、CTA 来源；收件箱检查含垃圾箱。D1 查询统一用 `npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml --command "<SQL>"`（`<DB>` 取该 app `wrangler.toml` 的 `[[d1_databases]]` 名称），两 app 各查一次。邮箱入库为 trim + lowercase 的规范值、原始大小写只进邮件正文（`inquiry.ts` 的 `emailHashFor`）；`rate_limits.email_hash` 是规范邮箱基于 `RATE_LIMIT_HMAC_SECRET` 的 HMAC-SHA-256。

| # | 验收项（原章节） | 执行方式（含核对 SQL） | 预期与留存证据 |
|---|---|---|---|
| C1 | 邮件失败状态可观察（§4） | 受控临时错配 `MAIL_TO`（或置无效 `CF_EMAIL_TOKEN`）→ 页面提交 → 查 `SELECT id, notification_status, notification_error FROM inquiries WHERE created_at >= '<提交时间>' AND email = '<规范邮箱>';` → 恢复配置；409/429 重试一次的逻辑一并看 Functions 日志 | `notification_status='failed'` 且 `notification_error` 非空（缺配置为 `config_missing`）；恢复记录 + D1 结果 |
| C2 | CTA 归因（§4） | 从带 `?cta=header` 的页面提交（静态页 CTA 由客户端从 `location.search` 读取）→ 查 `SELECT id, cta_id FROM inquiries WHERE created_at >= '<提交时间>' AND email = '<规范邮箱>';`，并看邮件正文 CTA 行 | `cta_id='header'`、邮件正文含 CTA 行；D1 记录 + 邮件截图。**2026-12-24 `id=8` 已通过** |
| C3 | 移动端提交与错误提示（§4） | 真机或浏览器移动端视口提交：成功一次、必填校验失败一次 | 成功写入 D1；失败时字段关联提示可读；截图或录屏。本地 390px 视口 + Playwright 已验必填校验（4 字段 `aria-invalid=true` + 提示可见）、非法邮箱拦截、合法表单 POST 载荷含 `ctaId='header'`，待生产真机提交 |
| C4 | 真实写入/查询（§6） | 提交后查 `SELECT id, cta_id, status, notification_status, provider_message_id FROM inquiries WHERE created_at >= '<提交时间>' AND email = '<规范邮箱>';`；再查 `SELECT email_hash, window_start, count FROM rate_limits WHERE email_hash = '<服务端按规范邮箱与 RATE_LIMIT_HMAC_SECRET 计算的 HMAC-SHA-256>';` | 唯一测试询盘；`status='new'`、`notification_status` 由 `pending` 进入 `submitted` 或预期失败态；`rate_limits` 计数为窗口内次数——结构核验不能替代；D1 查询结果。**2026-12-24 `id=8` 已通过**（`submitted`、`provider_message_id`、`email_hash=c5740fe3…`） |
| C5 | 邮件到达与 Activity log（§6） | 提交后查收件箱（含垃圾箱），并在 Cloudflare Email Sending Activity log 按时间/收件人定位 | 收件箱实际收到；Activity log 有 `provider_message_id` 与 `notification_status='submitted'`（受理 ≠ 送达，两者都须确认）；邮件截图 + log 记录。**2026-12-24 `id=8` 收件箱已确认收到**（含 CTA 行，截图见 §4）；Activity log Dashboard 尚未单独核对 |
| C6 | 端到端闭环（§6） | 真实页面 POST → D1 记录 → 邮件到达 → 受控触发一次失败 → 按 `docs/runbooks/deploy-rollback-incident.md` §5 人工补发，确认不重复建单 | 全链路可追踪；失败可观察；补发不重复创建询盘；完整链路记录（历史编号 B4 / B5，台账见 `docs/改进计划.md` §5） |

### D. 运营决策（1 项）

| # | 验收项（原章节） | 执行方式 | 需留存证据 |
|---|---|---|---|
| D1 | 隐私 / consent / 分析 / 漏斗（§6） | 定稿隐私政策与 consent 策略、决定是否接入 GSC 与分析、设定线索漏斗真实数据目标 | 业务确认记录（历史编号 A5 / A9 / A11 / B8 / C9，台账见 `docs/改进计划.md` §5、§9） |

> 前置提醒：C 组全部依赖真实 Turnstile widget token；curl 无 token 返回 400 是 fail-closed 的正确行为，**不得**为方便 curl 临时移除生产 `TURNSTILE_SECRET`（缺 secret 会 503 拒绝全部提交）。

## WAF 边缘限流验证（P2，已启用 2026-12-24）

> 规则口径与参数唯一 owner 为 `ops/deploy/cloudflare/README.md` §反垃圾与限流边界（X05 裁决 + Free 档 Dashboard 实际能力：每 zone 1 条限流规则，10 秒窗口 / 5 次 / 按 IP / 动作「阻止」，1 条覆盖两子域）。本文不另存规则值。
> 由 Dashboard 手动创建（`inquiry-rate-limit`，OAuth token 无 rulesets 写权限）；应用层按邮箱 HMAC 摘要限流（60 秒 / 4 次，超出返回 429）与业务去重继续生效。

**验证清单（按 ops README §反垃圾与限流边界的裁决参数执行）**

- [x] Dashboard 中规则可查，表达式为 `URI 路径等于 /api/inquiry`，状态「活动」。
- [ ] 正常提交（浏览器 widget token）通过，不被拦截，D1 正常写入（与 R10/R06 同窗口补验）。
- [x] 短时重复提交触发边缘层拦截：2026-12-24 两子域均实测 `400×5 → 429×3`（前 5 次到应用层 fail-closed，第 6 次起边缘 429）。
- [ ] 共享出口 IP（企业 / 办公室 / 移动运营商）场景未明显误伤正常询盘（上线后观察）。
- [ ] 应用层按邮箱限流仍正常（同邮箱第 5 次提交返回应用层 429，需带真 token 验证）。
- [x] 验后两 app 应用层限流回归验证不受影响（两域名 ⑧ smoke 均 400，规则未影响正常单次请求）。

**验收标准**：边缘规则可查、可验证、可维护；超限请求被拦截；正常用户不受明显影响；应用层邮箱限流仍工作。
