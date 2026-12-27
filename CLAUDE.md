# CLAUDE.md

> 适用版本：Node 以 `.nvmrc` 为准 · Astro 7.x（见 `package.json`）


## 环境

Node 版本以 `.nvmrc` 为准，`.node-version` 与 `package.json` 的 `engines` 同步约束。Astro 7 的硬性下限写在 `node_modules/astro/package.json` 的 `engines` 里，低版本构建会直接拒绝。Windows/PowerShell 下先 `nvm use`（或 fnm/volta）再构建。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` / `npm run build` | 本地开发 / 构建（串起 check + validate + 链接检查） |
| `npm run check` / `npm run test` / `npm run test:all` | 类型检查 / Vitest 单测（默认 app / 全 app） |
| `npm run validate` / `npm run check:docs` | 内容体检 / 文档对账 + skill 自检 |
| `npm run check:architecture` | 架构边界守卫（本地 / CI 质量门） |
| `npm run check:redirects` / `npm run check:layout` | 301 校验 / 全站布局体检（本地手动质量门） |
| `npm run deploy` | 本地构建并直传（Git 集成为主，仅备用） |

完整命令表与“什么时候用”见 `docs/上手指南.md` §2.2（owner）；质量门与执行时机见 §8。`.github/workflows/ci.yml` 是单 job `checks`：push `main` / PR 自动跑类型检查、单测、文档对账、架构守卫与 lint，不负责部署（仍走 Cloudflare Pages Git 集成）。构建守卫挂在 `astro:build:start` / `astro:build:done`，直接 `astro build` 也绕不过。部署、D1、询盘运行见 `ops/deploy/cloudflare/{README,d1,inquiry}.md`；`CI=true` 仅拒绝占位域名，`REQUIRE_REAL_DOMAIN=1` 同时拒绝占位域名与占位内容。

运营在 `apps/<id>/` 目录内启动 Claude Code 时，Claude Code 按启动目录加载项目设置，各自 app 的 `.claude/settings.json` 会把「脚手架/对方 app 不可写、管理员技能隐藏（清单见 `skillOverrides`）、整仓可读」作为护栏生效；从仓库根启动的管理员不受此限。操作见 `docs/上手指南.md` §2.2.1，设计归属见 `docs/开发框架设计.md` §9.4。

**护栏拦下写入后，禁止提权诱导**：在 app 会话里改脚手架/对方 app/根文件被护栏拒绝时，不得把改动转写成仓库外的补丁（如 `d:/tmp/*.patch`）、不得让用户去仓库根执行 `git apply`、不得让用户重开仓库根会话来绕过。正确做法是如实报告边界，并说明该改动属管理员职责、请在仓库根会话由管理员执行。护栏是项目边界，不是待绕过的障碍。

## 技能索引

项目级技能在 `.claude/skills/`，按任务族分组（`/skills` 查看触发描述）：

- 架构：`framework-arch`（全站架构与脚手架总管，判定「改什么 → 去哪个 skill」）
- 内容录入：`content-model` · `content-category` · `content-application-case` · `content-resources` · `seo-copy`
- 视觉/版式/UI：`site-design`（多 app 视觉改版与版式工作流）· `layout-body` · `ui-component` · `nav-footer` · `page-entry`
- 质量与多语言：`validate-fix` · `add-locale`
- 项目扩展：`add-app`（新增独立项目/app，手工建 `apps/<id>/` 并登记 registry，页面代码各 app 自有、可自由设计；须一并生成该 app 的 `.claude/settings.json` 护栏）· `add-industry`（换一个 app 的行业 preset/垂直站，框架代码不动）
- 运维：`deploy-ops`
- 文档同步：`doc-sync`

## 规则索引

详细规则按主题拆分在 `.claude/rules/`，无 `paths` 的规则文件启动时自动加载（始终生效）：

- `architecture.md` — 单向数据流、双语与 i18n、校验脚本、关键修改点速查
- `seo.md` — SEO 约束（本仓核心目标）
- `ai-collaboration.md` — AI 协作规则（用户明确要求，永久生效）
