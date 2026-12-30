# B2B 多行业出口品牌站

> 适用版本：Node 以 `.nvmrc` 为准 · Astro 7.x（见 `package.json`）

## 项目是什么

B2B 多行业出口品牌站脚手架（当前实例：工业品 `industry`、美妆个护 `beauty`）。Astro 静态构建，页面部署到 Cloudflare Pages；询盘由 Pages Functions 写入每个 app 自己的 Cloudflare D1，运维用 Wrangler CLI 查询、导出与备份。英文在根路径（`/products/a1/`），中文在 `/zh` 下。

## 多 app 与架构边界

**一个 app = 一个独立站**：自带页面代码、内容树、D1、域名；共享底座只有 `packages/*`。

- 每个 app（`apps/*`）= 一个 Cloudflare Pages 项目 = 一份 `wrangler.toml` = 一份内容树 = 一份 D1 = 一个域名；每 app 只有一份 D1，不设独立 staging / preview 库。页面代码（路由 / Body / 组件 / 布局 / lib / data / i18n / 样式）都在自己的 `apps/<id>/src/**`。
- 共享底座仅 `packages/core`、`packages/tooling`、`packages/content`、`packages/inquiry` 与 `packages/tests`。新增 app 用 `npm run add-app` 生成（见 [docs/上手指南.md](docs/上手指南.md) §11 与 `add-app` 技能）。
- 改动业务事实只进对应 app 的 `content/**`；框架契约（集合、页面 id、字段名、SEO/i18n 输出链路）才动共享底座，按 `framework-arch` 判定。
- 一次部署只产出一个 app（一个 `INDUSTRY` + 一套语言 + 一个 origin）；app 清单与路径事实源是 `packages/core/src/app-registry.ts`。

完整设计与共享准入规则见 [docs/开发框架设计.md](docs/开发框架设计.md)；操作见 [docs/上手指南.md](docs/上手指南.md)。

## 文档地图

| 文档 | 看什么 |
|---|---|
| [docs/上手指南.md](docs/上手指南.md) | 命令、改哪里、内容/页面步骤、新增 App、校验、排错 |
| [docs/开发框架设计.md](docs/开发框架设计.md) | 分层、模块、多 app、共享边界与准入、内容/i18n/SEO/配置约束 |
| [AGENTS.md](AGENTS.md) | AI 会话入口：边界、常用命令、技能与规则索引 |
| [CHANGELOG.md](CHANGELOG.md) | 统一版本规则（文首）与框架版本变更记录 |
| [ops/deploy/cloudflare/README.md](ops/deploy/cloudflare/README.md) | Pages 项目、域名、构建、部署、回滚、smoke、路由规则、上线占位 |
| [ops/deploy/cloudflare/d1.md](ops/deploy/cloudflare/d1.md) | D1 绑定、迁移、查询、备份恢复、保留期、结构核对 |
| [ops/deploy/cloudflare/inquiry.md](ops/deploy/cloudflare/inquiry.md) | Secrets、Turnstile、Email Sending、限流与反垃圾 |
| [docs/production-acceptance.md](docs/production-acceptance.md) | 发布前验收清单与待人工确认项 |
| [docs/源码深度复评.md](docs/源码深度复评.md) | 架构评估与问题关闭记录（原评分基线溯源 + 已同步的工程事实口径） |
| [docs/运营与指标.md](docs/运营与指标.md) | 指标口径、D1 采集、性能预算、实验与内容节奏 |
| [docs/a11y-checklist.md](docs/a11y-checklist.md) | 无障碍检查清单与走查 SOP |
| [docs/adr/](docs/adr/) | 决策理由与当前落地状态（当前约束以设计/运维为准）：[0001](docs/adr/0001-pages-functions-inquiry.md) · [0002](docs/adr/0002-multi-project-apps.md) · [0003](docs/adr/0003-template-packs.md) · [0004](docs/adr/0004-inquiry-shared-handler.md) |
| [packages/tooling/app-templates/README.md](packages/tooling/app-templates/README.md) | `add-app` 机器模板结构、代码来源与维护规则（非运营内容模板） |
| [templates/README.md](templates/README.md) | 运营内容录入模板用法（非脚手架模板） |

## 部署与质量门

生产发布走 Cloudflare Pages Git 集成（push 到 `main` 自动 build + deploy）；D1、Secrets、域名、回滚与上线占位见 [ops/deploy/cloudflare/README.md](ops/deploy/cloudflare/README.md)。Push/PR 的 CI（`.github/workflows/ci.yml`）为并行 `checks` 与 `build` 两 job，不负责部署；执行项与本地校验见 [docs/上手指南.md](docs/上手指南.md) §8。AI 协作边界与护栏见 [AGENTS.md](AGENTS.md)。

## 环境与命令

Node 版本以 `.nvmrc` 为准（`package.json` 的 `engines` 同步约束）；先 `nvm use`（或 fnm/volta）。

| 命令 | 作用 |
|---|---|
| `npm run dev` / `npm run build` | 开发服务器 / 构建（`check` → 构建守卫 → 产物检查） |
| `npm run check` / `npm run test` | 类型检查 / 单测 |
| `npm run validate` / `npm run check:docs` | 内容体检 / 文档对账 + skill 自检 |
| `npm run check:app-config` / `npm run check:version` | App 配置一致性 / 统一版本检查 |
| `npm run check:architecture` | 架构边界守卫 |
| `npm run add-app` / `npm run content:import` | 新增 App 生成器 / 内容批量导入 |
| `npm run check:redirects` / `npm run check:layout` | 301 / 全站布局体检 |
| `npm run check:secrets` | 生产 Secrets 名称核验 |
| `npm run deploy` | 构建并上传（无 Git 集成时备用） |

完整命令见 [docs/上手指南.md](docs/上手指南.md) §2.2，质量门与构建守卫执行时机见同文件 §8（挂在 `astro:build:start` / `astro:build:done`，直接 `astro build` 也绕不过）。域名与占位规则见 [Cloudflare 运维入口](ops/deploy/cloudflare/README.md) §5。

## 目录

```text
apps/<id>/                            app（src / content / public / functions / wrangler.toml）
packages/core|tooling|tests|content|inquiry  跨 app 共享底座
ops/deploy/cloudflare/                Pages 部署 / D1 / 询盘运维手册
docs/                                 上手、设计、验收、指标、无障碍与 ADR
.github/workflows/ci.yml              双 job 工程质量门 checks + build（不部署）
AGENTS.md                             AI 入口（边界、命令与索引）
opencode.json                         根配置（instructions 加载规则）
.opencode/                            rules/（规则）· skills/（技能）· plugins/（app 会话护栏）
packages/tooling/app-templates/       add-app 机器模板（行业配置 + 基础配置）
templates/                            运营内容录入模板（非脚手架模板）
```

## 录入内容

型号、品类、应用、案例、资料存 JSON，指南与问答存 Markdown；中文按 `zh/` 分文件。型号参数用 `specs` 单源，自然语言值在 `locales.<lang>.value` 覆盖；字段与校验以 `apps/<id>/src/content.config.ts`、`packages/content/schema.ts` 与 `packages/tooling/validate-content.mjs` 为准，录入步骤与技能见 `docs/上手指南.md` §6–§7 与 `content-*` / `content-resources` 技能。

## 上线前必须替换

占位资产、部署配置与环境变量闸门的完整清单见 [ops/deploy/cloudflare/README.md](ops/deploy/cloudflare/README.md) §5（质量门索引见 [docs/上手指南.md](docs/上手指南.md) §8）；发布前按 [docs/production-acceptance.md](docs/production-acceptance.md) 验收。
