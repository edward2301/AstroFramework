---
name: add-app
description: "新增独立项目（app）：手工在 apps/<id>/ 建独立站（自有 src 页面代码 + 内容树 + 行业配置 + Pages Functions + 域名），登记 app-registry，再定制成可独立部署的 Cloudflare Pages 项目。当用户说「新增项目 / 新增 app / 新开一个站 / 多项目并存」时使用；只换一个 app 的行业用 add-industry，只补单条内容用 content-*。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 这是跨仓库的结构改动：先列出将新增/改写的路径等用户确认，再动手。
> 2. 每 app = 一个独立部署单元（Pages 项目 / wrangler.toml / 内容树 / 行业配置 / 域名），与 `add-industry` 的「改一个 app 部署什么」分工明确。
> 3. 没有生成器：每个 app 自己持有完整 `apps/<id>/src/**`（页面代码），可自由设计；新 app 从现有 app 复制起点后各自演化，不共享页面设计。

# 新增独立项目（app）

## 目标与边界
- 负责把新的独立 app 接入框架：在 `apps/<id>/` 建全套文件（`apps/<id>/src/**` 页面代码、`content/**` 内容、`functions/`、静态资产、五个根配置 `package.json` / `tsconfig.json` / `astro.config.mjs` / `wrangler.toml` / `opencode.json`），使其能独立 `build:all` / `deploy`。
- **app 完全自治**：页面代码（路由 / Body / 组件 / 布局 / lib / data / i18n / 样式）都在各 app 自己的 `apps/<id>/src/**`，各 app 之间互不约束、不共享设计。共享底座只有 `packages/core`（纯逻辑）、`packages/tooling`（构建/校验脚本）、`packages/content/schema.ts`（内容 schema 工厂）。
- **不修改共享底座**：集合清单、SEO 输出链路、校验机制、路由与语言分发沿用 `packages/*`。若要改这些，属框架变更，判定归 `framework-arch`。

## 事实源
- app 注册表：`@astro-framework/core/app-registry`（`AppDef` 字段：id / packageName / dir / srcDir / publicDir / functionsDir / contentDir / industryConfig / wranglerConfig / pagesProject / distDir / default）。新 app 必须在此登记；`pagesProject` / `distDir` / `wranglerConfig` 全仓唯一。
- 路径助手：`getAppContext()`（tooling 统一入口）；脚本分发 `run.mjs`（`--app <id>` / `--all`）。
- 每 app 配置：`apps/<id>/wrangler.toml`（`pages_build_output_dir = "dist"`；D1 只有一份，不设独立 staging / preview 库；本地用 `--local` 隔离，Pages 预览与生产共用同一远程绑定；运行期 Secrets 只走 Pages Secrets + `.dev.vars`，**不得有 `[vars]` 同名键**，见 `check-doc-sync` 的 Secrets 绑定卫生检查）、`apps/<id>/astro.config.mjs`（`site` 域名唯一来源；静态 import `./src/lib/seo/lastmod.ts` 与 `./src/data/industry.config.ts`）、`apps/<id>/src/data/config/load.ts`（静态 import 该 app 行业 JSON，禁止按 host/env 选）。
- 每 app 内容：`apps/<id>/content/{data,pages,config,dict}`（schema 复用 `packages/content/schema.ts` 的 `createSchema(..., { contentRoot })`）。
- 每 app Functions 与路由规则：`apps/<id>/functions/`、`apps/<id>/public/_headers`、`apps/<id>/public/_redirects`。
- 每 app 运营护栏：`apps/<id>/opencode.json`（整仓可读、脚手架/其它 app/自身 OpenCode 配置不可写、仓库外目录访问需审批、7 个管理员技能隐藏；edit/skill deny 与 external_directory ask 清单和根插件配合）。边界规则的事实源在 `docs/开发框架设计.md` §9.4，操作见 `docs/上手指南.md` §2.2.1；新增 app 必须生成这份文件，否则运营在该目录启动 OpenCode 时只剩根插件兜底且管理员技能不会隐藏。插件的 app 清单来自 `app-registry`，无需改插件。
- 部署约定：Root directory = `apps/<id>/`；install 在仓库根跑（唯一 lockfile 在根）。多个 Pages 项目共用同一 Git 仓库时，Build watch paths 的 include 为自身 `apps/<id>/*` + `packages/*` + 根级 `package.json` / `package-lock.json` / `.nvmrc` / `.node-version`，exclude 为另一个 app 的 `apps/<id>/*`；`*` 可跨目录匹配，不用 `**`。每仓库最多 5 个 Pages 项目。详见 `ops/deploy/cloudflare/README.md`。

## 步骤

**动手前一次性确认：**
1. 新 app 的 `id`（英文短名，避开已登记的 `industry` / `beauty`）、域名、行业 preset；D1 固定为每 app 独立一份，不设独立 staging / preview 库。
2. 逐个列出将写入 `apps/<id>/` 的路径清单并获得确认（用户资产规则）。
3. 确认 `app-registry` 中 `pagesProject` / `distDir` / `wranglerConfig` 不与既有 app 冲突。

**执行：**
1. **建起点**：复制一个现有 app 的 `apps/<id>/src/**` + `functions/**` + `apps/<id>/public/{_headers,_redirects,favicon.svg}` 到 `apps/<id>/`，作为可自由设计的起点；之后按目标业务独立演化，不要求与来源 app 一致。同时复制一个现有 app 的 `apps/<id>/opencode.json` 到新 app：把对方 app 规则改为**除新 app 外所有已登记 app**（按 `appIds()` 逐个写 `**/apps/<其它>/**` 与 `../<其它>/**`，均为 `action: "edit"`、`effect: "deny"`）；保留自身配置的 Location 相对规则（`opencode.json`、`opencode.jsonc`、`AGENTS.md`、`.opencode/**` 等）与 `**/...` 根相对/绝对兜底；保留其余 edit deny（`packages`、`.github`、`docs`、`ops`、`templates`、`.vscode`）、`external_directory: ask` 与 7 个 `action: "skill"` deny。根 `.opencode/plugins/guard-scaffold-write.js` 与 `packages/tooling/shared/guard-scaffold-write.mjs` 自动从 `app-registry` 取 app 清单，无需改脚本。
2. **建内容**：复制最小必需 `content/**`（config / dict / pages / data/about stub），按目标业务录入——品牌（`content/config/site.json` / `organization.json`）、行业与内容（`add-industry` / `content-*`）、SEO 文案（`seo-copy`）；示例结构见顶层 `templates/`。
3. **改身份**：`package.json` 的 name、`wrangler.toml` 的 name / database_name / database_id（全 0 占位由 `deploy-ops` 回填）、`astro.config.mjs` 的 `site` 与 `contentGuard({ app })`、`apps/<id>/src/content.config.ts` 中 `__APP_ID__` 占位注释。
4. **登记一处**：在 `packages/core/src/app-registry.ts` 追加 `AppDef`（GitHub Actions 只有一个 `checks` job，无需调整矩阵；`appIds()` 自动包含新 app）。新 app 从起点复制的 SEO 输出、`_headers` / `_redirects`、询盘入口等单点链路文件须与其他 app 保持一致（`packages/tests/app-shared-contract.test.ts` 守卫）。
5. **同步 lockfile**：`npm install --package-lock-only`，再用 `npm ci --dry-run` 确认。漏掉这步本地测试仍会过，但 Cloudflare Pages 的 `npm ci` 会因 lockfile 缺 workspace 失败。
6. 上 Cloudflare 建独立 Pages 项目（Root=`apps/<id>/`、install/build/watch paths 见事实源），Secrets 按 app 配置。
7. 跑「验证」确保新 app 独立构建、与既有 app 产物互不交叉。

## 不变量
- 一个 app 的一次部署只有一个 `INDUSTRY` + 一套语言 + 一个 origin；禁止运行时按 host/env 选 app 或行业。
- `app-registry` 是 app 事实源；tooling / 根脚本一律经 `getAppContext()`，不得在脚本里散落 `apps/industry` 或 `apps/<id>` 硬编码。
- 每 app 独立 D1 / Secrets / 内容树；每 app 只有一份 D1，不设独立 staging / preview 库；本地用 `--local` 隔离，Pages 预览与生产共用该远程绑定；共享底座 `packages/*` 不夹带任何 app 的内容或页面设计。
- app 的 `pagesProject` / `distDir` / `wranglerConfig` 全仓唯一；每仓库最多 5 个 Pages 项目。
- 新增 workspace 后 `package-lock.json` 必须同步；`npm ci --dry-run` 通过才算完成。
- 不移动既有 `apps/<id>/content/**` 用户资产；跨 app 迁移另立变更并逐路径确认。

## 验证
```sh
npm ci --dry-run                # lockfile 与 package.json 一致（云端 gate）
npm run check:docs              # 文档对账 + skill 自检
npm run lint
npm run test:all
npm run validate:all
npm run check:all
npm run build:all               # 产出多棵互不交叉的 dist
```
退出标准：wrangler `[vars]` 无 Secret 同名键（check #9）；新 app 与既有 app 均全绿、各自 `dist` 无交叉；新 app 的 `opencode.json` 已生成、edit deny 的「其它 app」清单完整（含 `**/apps/<其它>/**` 与 `../<其它>/**`）、自身配置相对规则与 `external_directory: ask` 完整、7 个 `skill` deny 与既有 app 一致（`packages/tests/app-settings-guard.test.ts` 当前写死既有 app，新增后应同步扩展该测试或人工核对）。

## 移交
- 换该 app 的行业 → `add-industry`
- 批量内容录入 → `content-model` / `content-category` / `content-application-case` / `content-resources`
- SEO 文案 → `seo-copy` · 导航 → `nav-footer` · 页面条目 → `page-entry`
- 版式 → `layout-body` / `site-design`
- 部署执行 / D1 回填 → `deploy-ops`
- 校验失败 → `validate-fix` · 文档同步 → `doc-sync`
