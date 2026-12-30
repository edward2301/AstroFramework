---
name: add-app
description: "新增独立项目（app）：用生成器在 apps/<id>/ 建独立站（自有 src 页面代码 + 行业模板内容树 + 行业配置 + Pages Functions + 域名），自动登记 app-registry 与 opencode.json 护栏，再定制成可独立部署的 Cloudflare Pages 项目。当用户说「新增项目 / 新增 app / 新开一个站 / 多项目并存」时使用；只换一个 app 的行业用 add-industry，只补单条内容用 content-*。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 这是跨仓库的结构改动：先用 `--dry-run` 列出将新增/改写的路径，等用户确认后再落盘。
> 2. 每 app = 一个独立部署单元（Pages 项目 / wrangler.toml / 内容树 / 行业配置 / 域名），与 `add-industry` 的「改一个 app 部署什么」分工明确。
> 3. 页面代码与内容由生成器复制/重建起点，之后各 app 独立演化；生成器的参数、校验与回滚实现以 `packages/tooling/add-app.mjs` 与 `npm run add-app -- --help` 为准。

# 新增独立项目（app）

## 目标与边界
- 负责用生成器把新的独立 app 接入框架：在 `apps/<id>/` 生成完整起点（页面代码骨架、行业模板内容、`functions/`、静态资产、根配置 `package.json` / `tsconfig.json` / `astro.config.mjs` / `wrangler.toml` / `opencode.json`），并自动登记 `packages/core/src/app-registry.ts`、回写既有 App 的 `opencode.json`、同步 `package-lock.json`。
- **app 完全自治**：页面代码（路由 / Body / 组件 / 布局 / lib / data / i18n / 样式）都在各 app 自己的 `apps/<id>/src/**`，生成后各自演化、互不约束。共享底座只有 `packages/core`（纯逻辑）、`packages/tooling`（构建/校验/生成脚本）、`packages/content/schema.ts`（内容 schema 工厂）。
- **不修改共享底座**：集合清单、SEO 输出链路、校验机制、路由与语言分发沿用 `packages/*`。确需改变时走 `framework-arch` 判定，不借 add-app 顺手改。

## 事实源
- app 注册表：`packages/core/src/app-registry.ts`（`AppDef` 字段：id / packageName / dir / srcDir / publicDir / functionsDir / contentDir / industryConfig / wranglerConfig / pagesProject / distDir / default）。生成器追加记录；校验命令为 `npm run check:app-config`。
- 机器模板：`packages/tooling/app-templates/`（`base/files/` 公共配置骨架；`industries/<name>/` 行业模板，含 `industry.json`、`vertical.json` 与中性起点 `seed/`，说明见 `packages/tooling/app-templates/README.md`）。新增行业模板按目录发现，不改生成器分支。
- 生成器实现：`packages/tooling/add-app.mjs`；参数：`--id`（必需）、`--name`（必需）、`--template`（必需，模板目录名）、`--from`（页面代码来源 App，默认取 app-registry 的 `default: true` App）、`--domain`（默认 `https://<pages-project>.pages.dev`）、`--pages-project`（默认等于 `id`）、`--dry-run`。
- 每 app 配置：`apps/<id>/wrangler.toml`（`pages_build_output_dir = "dist"`；D1 只有一份 `DB`，不设独立 staging / preview 库；`database_id` 生成时为全零占位，上线前回填；运行期 Secrets 只走 Pages Secrets + `.dev.vars`，**不得有 `[vars]` 同名键**）、`apps/<id>/astro.config.mjs`（`site` 域名唯一来源）、`apps/<id>/src/content.config.ts`（引用共享 Schema，内容根指向本 app 的 `content/`）。
- 每 app 内容与资产：`apps/<id>/content/{config,dict,pages,data}`；公开资产在 `apps/<id>/public/`（生成器只放共享 `_headers` / `_redirects` / favicon，真实 logo / og 图 / 页面图片由运营补齐）。
- 每 app 运营护栏：`apps/<id>/opencode.json` 由生成器按当前 `APPS` 自动生成，拒绝编辑所有其它 App、共享底座与自身 OpenCode 配置，保留 `external_directory: ask` 与 7 个管理员技能 `skill` deny；边界规则 owner 见 `docs/开发框架设计.md` §9.4，操作见 `docs/上手指南.md` §2.2.1。生成器同时给既有 App 追加拒绝新 App 的规则。根插件自动从注册表取 app 清单，无需改脚本。
- 部署约定：Root directory = `apps/<id>/`；install 在仓库根跑（唯一 lockfile 在根）。Pages 项目、Build watch paths（include 自身 `apps/<id>/*` + `packages/*` + 根配置，exclude 其它 app；`*` 可跨目录匹配，不用 `**`）、D1、Secrets 与域名绑定按 `ops/deploy/cloudflare/README.md` 执行；每仓库最多 5 个 Pages 项目。

## 步骤

**动手前一次性确认：**
1. 收集参数：新 app 的 `id`（英文短名，避开已登记 App）、站点名称、行业模板（`industrial` / `beauty` 或新增模板目录）、域名与 Pages 项目名（可选，默认见上）；D1 固定为每 app 独立一份，不设独立 staging / preview 库。
2. 先跑预览命令并执行，把输出中的新增/修改文件清单、站点地址、D1 占位说明一次性交给用户确认：
   `npm run add-app -- --id <id> --name "<站点名>" --template <industry> --dry-run`
3. 确认 `pagesProject` 不与既有 App 冲突（`npm run check:app-config` 也会校验）。

**执行：**
1. 用户确认后去掉 `--dry-run` 正式生成（命令参数与预览一致）。生成器默认不覆盖任何已有文件；中途失败会删除本次新建的 `apps/<id>/` 并恢复 `packages/core/src/app-registry.ts`、既有 App 的 `opencode.json` 与 `package-lock.json`。
2. 生成后核对生成器输出：`npm run check:app-config`、`npm run check:new-app`（沙盒验收生成器与模板）。
3. **人工补齐业务与上线配置**：
   - 内容与品牌：按 `add-industry`（仅当要换行业 preset）与 `content-*` / `seo-copy` 填写 `apps/<id>/content/**`，把 `content/config/site.json` 的 `noindex` 改为 `false`、补真实公司信息与公开资产；SEO 标题/描述与导航按对应技能处理。
   - 部署资源：按 `ops/deploy/cloudflare/README.md` 创建独立 Pages 项目（Root=`apps/<id>/`）、独立 D1（回填 `apps/<id>/wrangler.toml` 的 `database_id`）、Pages Secrets 与域名；`deploy-ops` 负责执行。
4. 生成后如需自定义页面设计，直接改本 app 的 `apps/<id>/src/**` 与样式；发布前跑完整验证。

## 不变量
- 一个 app 的一次部署只有一个 `INDUSTRY` + 一套语言 + 一个 origin；禁止运行时按 host/env 选 app 或行业。
- `app-registry` 是 app 事实源；tooling / 根脚本一律经 `getAppContext()`，不得在脚本里散落 `apps/industry` 或 `apps/<id>` 硬编码。
- 每 app 独立 D1 / Secrets / 内容树；每 app 只有一份 D1，不设独立 staging / preview 库；共享底座 `packages/*` 不夹带任何 app 的内容或页面设计。
- `pagesProject` / `distDir` / `wranglerConfig` 全仓唯一；新增 workspace 后 `package-lock.json` 必须同步，`npm ci --dry-run` 通过才算完成。
- 共享契约文件（`apps/<id>/functions/api/inquiry.ts`、`apps/<id>/public/_headers`、`apps/<id>/public/_redirects`、SEO 组件与 `lib/seo/*`）由生成器从参考 App 复制，新增后由 `packages/tests/app-shared-contract.test.ts` 自动纳入一致性检查；不要手工另写一份。
- 不移动既有 `apps/<id>/content/**` 用户资产；跨 app 迁移另立变更并逐路径确认。
- 机器模板不得包含真实域名、D1 ID、邮箱、Turnstile Secret 或品牌；版本升级见 `docs/framework-upgrade.md`。

## 验证
```sh
npm run check:app-config        # 注册表/workspace/wrangler/D1 一致性
npm run check:new-app           # 临时沙盒生成验收（不污染 apps/）
npm run check:version           # 统一版本
npm run check:docs              # 文档对账 + skill 自检
npm run lint
npm run test:all
npm run validate:all
npm run check:all
npm run build:all               # 所有 app（含新 App）产出互不交叉的 dist
npm ci --dry-run                # lockfile 与 package.json 一致（云端 gate）
```

退出标准：新 app 与既有 app 均全绿；`wrangler.toml` 无 Secret 同名 `[vars]`；`apps/<id>/opencode.json` 的 edit deny 覆盖所有其它 App（`**/apps/<其它>/**` 与 `../<其它>/**`）、`external_directory: ask` 与 7 个 `skill` deny 与既有 App 一致；`app-settings-guard.test.ts` 按注册表自动覆盖全部 App。

## 移交
- 换该 app 的行业 → `add-industry`
- 批量内容录入 → `content-model` / `content-category` / `content-application-case` / `content-resources`
- SEO 文案 → `seo-copy` · 导航 → `nav-footer` · 页面条目 → `page-entry`
- 版式 → `layout-body` / `site-design`
- 部署执行 / D1 回填 / Secrets → `deploy-ops`
- 校验失败 → `validate-fix` · 文档同步 → `doc-sync`
