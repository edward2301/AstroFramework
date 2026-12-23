# B2B 多行业出口品牌站

> 适用版本：Node 以 `.nvmrc` 为准 · Astro 7.x（见 `package.json`）

## 目录

- [项目是什么](#项目是什么)
- [多 app 与架构边界](#多-app-与架构边界)
- [分 app 独立维护（护栏）](#分-app-独立维护护栏)
- [文档地图](#文档地图)
- [发版与验收](#发版与验收)
- [部署与 Secrets](#部署与-secrets)
- [环境与命令](#环境与命令)
- [目录结构](#目录结构)
- [录入内容](#录入内容)
- [上线前必须替换](#上线前必须替换)
- [为什么选 Cloudflare](#为什么选-cloudflare)

## 项目是什么

B2B 多行业出口品牌站脚手架（当前实例：工业品 `industry`、美妆个护 `beauty`）。Astro 静态构建，产物托管在 Cloudflare Pages，内容以文件形式随代码同仓；页面静态无运行期服务端，询盘等交互由 Pages Functions 写入 Cloudflare D1，运维用 Wrangler CLI 查询、导出与备份。

英文在根路径（`/products/a1/`），中文在 `/zh` 前缀下（`/zh/products/a1/`）；路由与装配管线见 `docs/上手指南.md` §5.1 与 `docs/开发框架设计.md` §3，实现落在 `apps/<id>/src/lib/pages/routes.ts`。

## 多 app 与架构边界

**一个 app = 一个独立站**：自带页面代码、内容树、D1、域名；共享底座只有 `packages/*`。

- 每个 app（`apps/*`）= 一个 Cloudflare Pages 项目 = 一份 `wrangler.toml` = 一份内容树 = 一份 D1 = 一个域名；页面代码（路由 / Body / 组件 / 布局 / lib / data / i18n / 样式）都在自己的 `apps/<id>/src/**`，可自由设计。
- 共享底座仅 `packages/core`（纯逻辑）、`packages/tooling`（构建/校验脚本）与 `packages/content/schema.ts`（内容 schema 工厂）。新增独立项目按 `add-app` 手工建 app 并登记 app-registry / CI / release。
- 改动业务事实只进对应 app 的 `content/**`；改动框架契约（集合清单、页面 id、字段名、SEO / i18n 输出链路）才动共享底座，按 `framework-arch` 技能判定。运行时只读当前 app 的内容树与行业配置，禁止按 host/env 选 app 或行业。
- 一次部署只产出一个 app 的静态站（一个 `INDUSTRY` + 一套语言 + 一个 origin），SEO/i18n 单源不变；app 清单与路径事实源是 `packages/core/src/app-registry.ts`。

完整模型见 `docs/开发框架设计.md` §1.2、owner 归属见 `docs/共享代码边界.md` §1–2、规则速查见 `.codebuddy/rules/architecture.md`。

## 分 app 独立维护（护栏）

**运营在 `apps/<id>/` 目录内启动 codebuddy，只维护自己项目**；脚手架由管理员从仓库根维护。

- 每个 app 自带 `.codebuddy/settings.json`：整仓可读（便于理解框架），脚手架（`packages/*`、根配置、`.codebuddy`、`docs/` 等）与另一个 app 不可写，7 个管理员技能隐藏；管理员从仓库根启动不受此限。
- 实现为 `permissions.deny` + `PreToolUse` 钩子，是**启发式护栏而非硬锁**——覆盖常见越界写（含 Bash 重定向、`git apply`、MCP 参数路径），变量间接、被调用脚本内部写等仍可绕过。
- 被拦后须如实报告边界、交管理员在仓库根会话执行，**不得改写成仓库外补丁诱导绕过**（根 `.codebuddy/CODEBUDDY.md` 规则约束）。

实现与限制见 `docs/上手指南.md` §2.2.1，设计归属见 `docs/共享代码边界.md` §3。

## 文档地图

| 文档 | 看什么 |
|---|---|
| [`docs/上手指南.md`](docs/上手指南.md) | 怎么跑、改哪里、报错怎么修 |
| [`docs/开发框架设计.md`](docs/开发框架设计.md) | 分层、模块职责与实现约束（§6 SEO / §7 技术约束） |
| [`docs/共享代码边界.md`](docs/共享代码边界.md) | 实体关系唯一维护方、共享/app owner 归属与准入规则 |
| [`ops/deploy/cloudflare/README.md`](ops/deploy/cloudflare/README.md) | 部署与 D1 运维；上线前占位清单见 §7 |
| [`docs/adr/`](docs/adr/) | 架构决策记录（询盘 API 边界见 0001） |
| [`docs/runbooks/`](docs/runbooks/) | 发布/回滚/事故、D1 备份恢复、Secrets 轮换 |
| [`docs/production-acceptance.md`](docs/production-acceptance.md) | 生产发布验收与 smoke checklist |
| [`docs/运营与指标.md`](docs/运营与指标.md) | 指标口径、性能预算、转化实验、内容节奏与趋势记录 |
| [`docs/a11y-checklist.md`](docs/a11y-checklist.md) | 无障碍基线与人工走查记录 |
| [`docs/改进计划.md`](docs/改进计划.md) | 架构优化报告拆解、任务台账（P0–P3）、现状差异、外部阻塞与实施顺序 |
| [`docs/kv-migration-prerequisites.md`](docs/kv-migration-prerequisites.md) | Workers KV 缓存数据预案：静态文件不迁 KV，缓存能力预留且未接入业务 |

## 发版与验收

- 两个 Pages 项目连接同一 GitHub 仓库，默认每次提交都同时构建。用 Cloudflare Pages 的 Build watch paths 过滤：每个项目只 include 自身 `apps/<id>/*`、共享底座 `packages/*` 与根级 `package.json` / `package-lock.json` / `.nvmrc` / `.node-version`，并 exclude 另一个 app 目录；`*` 可跨目录匹配（不用 `**`）。极端情况会绕过过滤强制构建。
- 只改 `docs/**` / `.codebuddy/**` / `README.md` 等 watch paths 之外的文件时，Cloudflare 仍生成部署记录，但标记为 **skipped**（不构建、不更新 canonical，可在 Dashboard 删除）。核对是否被过滤看部署记录的 `is_skipped` / `skip_reason`（如 `path_config`），不看项目配置——API 的 `build_config` 不暴露 watch paths；令牌用仓库根 `.dev.vars` 的 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`。
- **CI（`global-checks` / 各 app `checks` 矩阵）与 `release.yml` 是发布前的闸门，不直接部署；push 到 `main` 才由 Cloudflare Pages Git 集成自动部署。** 发布前须从 `main` ref 手动过阻断式 `.github/workflows/release.yml`（非 main 首步失败，日志记录 `GATE_SHA`），核对 main SHA 未前进，并按 `docs/production-acceptance.md` 验收；Release Gate 必须在发布前运行，不能在自动部署后补跑。

watch paths 配置见 `ops/deploy/cloudflare/README.md` §1.3，发布入口见 `docs/production-acceptance.md` §0。

## 部署与 Secrets

- 静态产物托管在 **Cloudflare Pages**，不依赖 Node 运行；缓存头、404 直访与旧链接 301 由各 app 的 `apps/<id>/public/_headers` / `apps/<id>/public/_redirects` 随产物发布。**交互数据存 Cloudflare D1**：询盘由 Pages Functions 写入，静态页面本身不连库。环境配置、D1 建表、部署、回滚与部署后 curl 清单见 `ops/deploy/cloudflare/README.md`。
- 线上凭证走 Cloudflare Pages Secrets（唯一清单见 `docs/runbooks/secrets.md`）；生产 Secret 缺失时询盘 API **fail-closed 返回 503**，本地跳过人机验证需同时 `ENVIRONMENT=development` 与 `TURNSTILE_DEV_BYPASS=1`（仅本地，生产严禁），邮件凭证留空则仅写入 D1。仓库根 `.dev.vars` 可存 Cloudflare 运维凭据（不入库）；运行期 Secrets 不写 `wrangler.toml` 的 `[vars]` 同名键（`npm run check:docs` 检查），`database_id` 是资源标识符、须随配置入库。
- **发布边界（重要）**：当前仓库为 GitHub 公有库，已在 `main` 启用服务端分支保护（要求 PR + 必需检查 `global-checks` / `checks (industry)` / `checks (beauty)` + 审批、禁止直接 push），`production` Environment 可配 `required_reviewers`；CI 是合并门禁，`release.yml` 是发布前严格闸门（不直接部署），push/合并 `main` 后由 Cloudflare Pages Git 集成自动部署。真实发布与验收按 `docs/production-acceptance.md` 执行；云端保护规则的启用与核对见 `docs/改进计划.md` R13。

## 环境与命令

Node 版本以 `.nvmrc` 为准（`package.json` 的 `engines` 同时约束 node 与 npm），先 `nvm use`（或 fnm/volta）；版本不对是环境问题，不是代码问题。

| 命令 | 作用 |
|---|---|
| `npm run dev` / `npm run build` | 开发服务器 / 构建（check + 内容体检 + 链接检查） |
| `npm run check` / `npm run test` | 类型检查 / 单测 |
| `npm run validate` / `npm run check:docs` | 内容体检 / 文档对账 + skill 自检 |
| `npm run check:architecture` | 架构边界守卫（CI 阻断） |
| `npm run check:redirects` / `npm run check:layout` | 301 / 全站布局体检（CI 阻断） |
| `npm run check:secrets` | 生产 Secrets 核验（Release Gate 强制项） |
| `npm run deploy` | 构建并部署（常规生产发版走 push `main`） |

完整命令表与“什么时候用”见 `docs/上手指南.md` §2.2（owner）/ `package.json`；质量门、执行时机与 CI 细节见 `docs/上手指南.md` §2.2；域名来源与占位域名守卫见 `ops/deploy/cloudflare/README.md` §1.3（owner）。构建守卫 `packages/tooling/build-guard.mjs` 把内容体检、分语言 404 与链接检查挂在 `astro:build:start` / `astro:build:done`，**直接 `astro build` 也绕不过**。

## 目录结构

```
apps/<id>/                            app（src / content / public / functions / wrangler.toml）
packages/core|tooling|tests|content   跨 app 共享底座
ops/deploy/                           Cloudflare Pages / D1 运维手册
docs/                                 设计、指南、运行手册与验收清单
.codebuddy/                           AI 入口、规则与技能
```

完整目录树与每个文件职责见 `docs/开发框架设计.md` §3；此处只列顶层。部署相关文件见 `ops/deploy/cloudflare/README.md`。

## 录入内容

型号、品类、应用、案例、资料存 JSON，指南与问答存 Markdown。型号参数用 `specs`（`id`/`group`/`value`/`featured`/`label?`/`locales?`）单源：数值、单位、编码等语言中性值只录一次，自然语言值在 `locales.<lang>.value` 覆盖，缺省回落源语言（英文视图始终用源值）；标签在字典 `model.spec.<id>` 按语言翻译。正文型内容按目录分语言（`foo.md` / `zh/foo.md`），缺文件即构建失败；`downloads` 无独立 SEO，只有可选 `locales.<lang>.title`。

所有集合支持 `draft`（不路由、不进列表、不参与关联解析）；`seoTitle` 只写本体，后缀由 `apps/<id>/src/lib/seo/branding.ts` 单点拼接，`seoTitle` / `seoDescription` 由编辑撰写、程序只校验。

提交前校验清单见 `docs/上手指南.md` §9 与 `packages/tooling/validate-content.mjs`；最容易踩的三条：

- 对比表列（稳定参数 ID）在型号 `specs` 中找不到对应 id 时，对应单元格渲染 `—`，构建不报错。
- 参数型译文整块缺失或必填字段缺失、正文型语言文件未配对：判错。
- `<img>` 必须有 `width` / `height` / `alt` / `loading`；图片路径缺失默认告警，`REQUIRE_REAL_CONTENT=1` 才中断（见指南 §9）。

## 上线前必须替换

占位资产（品牌标识、分享图、型号主图、公司信息、站名后缀）与部署配置
（域名及自定义域、Pages 项目名、D1 数据库 ID、D1 表、凭证）的完整清单见
[`ops/deploy/cloudflare/README.md`](ops/deploy/cloudflare/README.md) 第 7 节，这是唯一权威清单；
本文件不另存副本，避免改一处漏一处。

## 为什么选 Cloudflare

静态托管与询盘动态能力收敛到同一套 Cloudflare 服务：边缘分发、自动 HTTPS、不可变版本回滚、缓存规则随产物发布、Pages Functions 写 D1。相较「自托管服务器 + 自建数据库」，这套方案在起步速度、运维负担与性能上限上都更优；架构分层与取舍见 [`docs/开发框架设计.md`](docs/开发框架设计.md) §1、§7，决策记录见 [`docs/adr/`](docs/adr/)，后续优化与风险闭环见 [`docs/改进计划.md`](docs/改进计划.md) §7、§9。
