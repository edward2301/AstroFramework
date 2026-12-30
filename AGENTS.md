# AGENTS.md

> 适用版本：Node 以 `.nvmrc` 为准 · Astro 7.x（见 `package.json`）

## 定位

AI 入口：只放每次会话必须知道的边界、常用入口与索引。操作细节见 `docs/上手指南.md`，架构与约束见 `docs/开发框架设计.md`，部署运维见 `ops/deploy/cloudflare/README.md`。

## 环境与常用命令

Node 以 `.nvmrc` 为准（`.node-version` 与 `package.json` engines 同步）；Windows/PowerShell 先 `nvm use`（或 fnm/volta）。

| 命令 | 作用 |
|---|---|
| `npm run dev` / `npm run build` | 本地开发 / 构建（`check` → 构建守卫 → 产物检查） |
| `npm run check` / `npm run test` / `npm run test:all` | 类型检查 / Vitest 单测（默认 app / 全 app） |
| `npm run validate` / `npm run check:docs` | 内容体检 / 文档对账 + skill 自检 |
| `npm run check:architecture` | 架构边界守卫 |
| `npm run add-app` / `npm run content:import` | 新增 App 生成器 / 内容批量导入 |
| `npm run deploy` | 本地构建并直传（Git 集成为主，仅备用） |

完整命令与质量门见 `docs/上手指南.md` §2.2、§8（构建守卫挂在 `astro:build:start` / `astro:build:done`，直接 `astro build` 也绕不过）；CI 与分支保护见 `ops/deploy/cloudflare/README.md` §1；新增 App 见 `.opencode/skills/add-app/SKILL.md`（参数以 `--help` 为准）。

## 协作与护栏

- 在 `apps/<id>/` 启动的会话中只改本 app；脚手架、其它 app、自身配置由护栏禁止写入，整仓可读，仓库外访问需审批。根会话为管理员会话，不受 app 护栏限制。机制见 `docs/开发框架设计.md` §9.4，操作见 `docs/上手指南.md` §2.2.1。
- **护栏拦下写入后，禁止提权诱导**：不得把改动转写成仓库外补丁（如 `d:/tmp/*.patch`）、不得让用户去仓库根执行 `git apply`、不得让用户重开仓库根会话绕过。正确做法是如实报告边界，说明该改动属管理员职责、请在仓库根会话由管理员执行。
- 生产由 Cloudflare Pages Git 集成在 push `main` 后自动构建部署，push 后不得报告「未部署」；永久约束见 `.opencode/rules/ai-collaboration.md`。

## 技能索引

项目级技能在 `.opencode/skills/`，按目录自动发现，按任务族分组：

- 架构：`framework-arch`
- 内容录入：`content-model` · `content-category` · `content-application-case` · `content-resources` · `seo-copy`
- 视觉/版式/UI：`site-design` · `layout-body` · `ui-component` · `nav-footer` · `page-entry`
- 质量与多语言：`validate-fix` · `add-locale`
- 项目扩展：`add-app` · `add-industry`
- 运维：`deploy-ops`
- 文档同步：`doc-sync`

## 规则索引

详细规则在 `.opencode/rules/`，由根 `opencode.json` 的 `instructions` 通配加载（始终生效）：

- `architecture.md` — 单向数据流、集合/配置/i18n 与校验硬约束（只读速查镜像）
- `seo.md` — SEO 约束（本仓核心目标）
- `ai-collaboration.md` — AI 协作规则（用户明确要求，永久生效）
