# AGENTS.md

> 适用版本：Node 以 `.nvmrc` 为准 · Astro 7.x（见 `package.json`）


## 环境

Node 版本以 `.nvmrc` 为准，`.node-version` 与 `package.json` 的 `engines` 同步约束。Astro 7 的硬性下限写在 `node_modules/astro/package.json` 的 `engines` 里，低版本构建会直接拒绝。Windows/PowerShell 下先 `nvm use`（或 fnm/volta）再构建。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` / `npm run build` | 本地开发 / 构建（`check` → 构建守卫 → 产物检查） |
| `npm run check` / `npm run test` / `npm run test:all` | 类型检查 / Vitest 单测（默认 app / 全 app） |
| `npm run validate` / `npm run check:docs` | 内容体检 / 文档对账 + skill 自检 |
| `npm run check:app-config` / `npm run check:version` | App 配置一致性 / 统一版本检查（本地 / CI 质量门） |
| `npm run check:architecture` | 架构边界守卫（本地 / CI 质量门） |
| `npm run check:redirects` / `npm run check:layout` | 301 校验 / 全站布局体检（本地手动质量门） |
| `npm run add-app` / `npm run content:import` | 新增 App 生成器 / 内容批量导入（参数见 `--help` 或 `docs/上手指南.md`） |
| `npm run deploy` | 本地构建并直传（Git 集成为主，仅备用） |

完整命令表与“什么时候用”见 `docs/上手指南.md` §2.2（owner）；质量门与执行时机见 §8。`.github/workflows/ci.yml` 是并行两 job：`checks`（push `main` / PR 自动跑 App 配置、统一版本、内容体检、单测、文档对账、架构守卫、lint、新 App 验收与类型检查）与 `build`（`build:all`），不负责部署（仍走 Cloudflare Pages Git 集成）。构建守卫挂在 `astro:build:start` / `astro:build:done`，直接 `astro build` 也绕不过。部署、D1、询盘运行见 `ops/deploy/cloudflare/{README,d1,inquiry}.md`；`CI=true` 仅拒绝占位域名，`REQUIRE_REAL_DOMAIN=1` 同时拒绝占位域名与占位内容。新增 App 的生成步骤见 `.opencode/skills/add-app/SKILL.md`（命令细节以生成器 `--help` 为准）。

运营在 `apps/<id>/` 目录内启动 OpenCode 时，OpenCode 沿目录向上合并根 `opencode.json`（`instructions` 加载 `.opencode/rules/*.md`）与本 app 的 `opencode.json`（`permissions` 与管理员技能 `skill` deny），并自动加载根 `.opencode/plugins/guard-scaffold-write.js`；根 `AGENTS.md` 与 `.opencode/skills/` 仍然可见。各 app 的 `opencode.json` 把「脚手架/其它 app/自身 OpenCode 配置不可写、仓库外目录访问需审批、7 个管理员技能隐藏」作为声明式护栏：`edit` 资源以当前 Location 为基准，自身配置用 `opencode.json`、`.opencode/**` 等裸相对路径，其它 app 用 `../<other>/**`，并保留 `**/...` 兜底根相对/绝对路径；仓库外目录用 `external_directory: ask` 要求审批。插件复用 `packages/tooling/shared/guard-scaffold-write.mjs` 拦截仓库内 shell、文件工具与 MCP 写入，整仓可读；声明式规则与插件各自独立生效，不能因插件存在就省略配置规则。从仓库根启动的管理员会话不加载 app 配置，插件也不会启用限制。操作见 `docs/上手指南.md` §2.2.1，设计归属见 `docs/开发框架设计.md` §9.4。

**护栏拦下写入后，禁止提权诱导**：在 app 会话里改脚手架/对方 app/根文件被护栏拒绝时，不得把改动转写成仓库外的补丁（如 `d:/tmp/*.patch`）、不得让用户去仓库根执行 `git apply`、不得让用户重开仓库根会话来绕过。正确做法是如实报告边界，并说明该改动属管理员职责、请在仓库根会话由管理员执行。护栏是项目边界，不是待绕过的障碍。

## 技能索引

项目级技能在 `.opencode/skills/`，OpenCode 按目录自动发现，按任务族分组（在会话的 skill 列表查看触发描述）：

- 架构：`framework-arch`（全站架构与脚手架总管，判定「改什么 → 去哪个 skill」）
- 内容录入：`content-model` · `content-category` · `content-application-case` · `content-resources` · `seo-copy`
- 视觉/版式/UI：`site-design`（多 app 视觉改版与版式工作流）· `layout-body` · `ui-component` · `nav-footer` · `page-entry`
- 质量与多语言：`validate-fix` · `add-locale`
- 项目扩展：`add-app`（用生成器新增独立项目/app：行业模板 + 参考 App 代码骨架，自动登记 registry 与 `opencode.json` 护栏；页面代码各 app 自有、可自由设计）· `add-industry`（换一个 app 的行业 preset/垂直站，框架代码不动）
- 运维：`deploy-ops`
- 文档同步：`doc-sync`

## 规则索引

详细规则按主题拆分在 `.opencode/rules/`，由根 `opencode.json` 的 `instructions` 通配加载（始终生效）：

- `architecture.md` — 单向数据流、双语与 i18n、校验脚本、关键修改点速查
- `seo.md` — SEO 约束（本仓核心目标）
- `ai-collaboration.md` — AI 协作规则（用户明确要求，永久生效）
