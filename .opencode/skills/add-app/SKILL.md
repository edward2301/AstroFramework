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
- 负责用生成器在 `apps/<id>/` 生成完整起点（页面代码骨架、行业模板内容、`functions/`、静态资产、根配置 `package.json` / `tsconfig.json` / `astro.config.mjs` / `wrangler.toml` / `opencode.json`），并自动登记 `packages/core/src/app-registry.ts`、回写既有 App 的 `opencode.json`、同步 `package-lock.json`。
- **app 完全自治**：页面代码都在各 app 自己的 `apps/<id>/src/**`，生成后各自演化、互不约束；共享底座只放 `packages/core`（纯逻辑）、`packages/tooling`（脚本）、`packages/content/schema.ts`（schema 工厂）、`packages/inquiry` 与 `packages/tests`。
- **不修改共享底座**：集合清单、SEO 输出链路、校验机制、路由与语言分发沿用 `packages/*`；确需改变时走 `framework-arch` 判定。

## 事实源
- app 注册表：`packages/core/src/app-registry.ts`（`AppDef` 字段定义在此，生成器追加记录；一致性检查 `npm run check:app-config`）。
- 机器模板：`packages/tooling/app-templates/`（结构与维护规则见 `packages/tooling/app-templates/README.md`，与运营填写模板 `templates/` 用途不同）；新增行业模板目录按目录发现，不改生成器分支。
- 生成器实现与参数 owner：`packages/tooling/add-app.mjs`（参数：`--id` / `--name` / `--template` 必需；`--from` 代码来源 App 默认 default App；`--domain` 默认 `https://<pages-project>.pages.dev`；`--pages-project` 默认等于 `id`；`--dry-run` 预览——细节以 `--help` 为准）。
- 每 app 配置与资产：`apps/<id>/wrangler.toml`（`pages_build_output_dir = "dist"`，D1 一份 `DB`，`database_id` 初始全零占位，**运行期 Secrets 不得写同名 `[vars]`**）、`apps/<id>/astro.config.mjs`（`site` 域名唯一来源）、`apps/<id>/content/` 与 `apps/<id>/public/`（生成器只放基础 `_headers`/`_redirects`/favicon，真实图片与品牌由运营补）。
- 护栏与部署约定：生成的 `opencode.json` 由模板 `packages/tooling/app-templates/base/files/opencode.json` 与当前 `APPS` 派生并同步既有 app；机制与边界见 `docs/开发框架设计.md` §9.4，运营协议见 `docs/上手指南.md` §2.2.1。Pages Root directory = `apps/<id>/`、watch paths 与上线配置按 `ops/deploy/cloudflare/README.md` §1 执行（平台 Pages 项目数上限取舍见 `docs/开发框架设计.md` §8.4）。

## 步骤

**动手前一次性确认：**
1. 收集参数：新 app `id`（避开已登记 App）、站点名称、行业模板目录名（当前 `industrial` / `beauty` 或新增目录）、可选域名与 Pages 项目名（D1 边界按不变量）。
2. 先执行 dry-run，把输出的新增/修改文件清单、站点地址、D1 占位说明一次性交给用户确认：
   `npm run add-app -- --id <id> --name "<站点名>" --template <industry> --dry-run`
3. 确认 `pagesProject` 不与既有 App 冲突（`npm run check:app-config` 也会校验）。

**执行：**
1. 用户确认后去掉 `--dry-run` 正式生成。生成器不覆盖已有文件；中途失败自动删除本次新建目录并恢复 `packages/core/src/app-registry.ts`、既有 App 的 `opencode.json` 与 `package-lock.json`（回滚实现以 `packages/tooling/add-app.mjs` 为准）。
2. 生成后先跑快速核对：`npm run check:app-config`、`npm run check:new-app`（临时沙盒验收）。
3. **人工补齐业务与上线配置**：
   - 内容与设计：按 `content-*` / `seo-copy` 填写 `apps/<id>/content/**`（若新目录模板尚未填 preset，按 `add-industry` 补齐）、补真实公司信息与 `apps/<id>/public/` 资产；确认开放索引后再把 `content/config/site.json` 的 `noindex` 改为 `false`（默认模板为 `true`）；需要自定义页面设计时直接改本 app `apps/<id>/src/**`。
   - 部署资源：按 `ops/deploy/cloudflare/README.md` 创建 Pages 项目、独立 D1（回填 `apps/<id>/wrangler.toml` 真实 `database_id`）、Secrets 与域名绑定（执行交 `deploy-ops`）。
4. 发布前跑下方完整「验证」清单。

## 不变量
- 一次部署只有一个 `INDUSTRY` + 一套语言 + 一个 origin；禁止按 host/env 选 app 或行业。
- `app-registry` 是 app 事实源；tooling / 根脚本经 `getAppContext()` 解析路径，不散落硬编码 `apps/industry`。
- **单 D1 边界**：每 app 独立一份 D1（独立 `database_id`）、Secrets 与内容树，不设独立 staging / preview 库；本地演练用 `--local`，Pages 预览复用生产绑定（取舍与运维细则见 `ops/deploy/cloudflare/d1.md` §1）。
- `pagesProject` / `distDir` / `wranglerConfig` 全仓唯一；新增 workspace 后 `package-lock.json` 必须同步（`npm ci --dry-run` 通过）。
- 共享契约文件（`apps/<id>/functions/api/inquiry.ts`、`apps/<id>/public/_headers`、`apps/<id>/public/_redirects`、SEO 组件与 `lib/seo` 单点链路）由生成器从参考 App 复制，由 `packages/tests/app-shared-contract.test.ts` 守护，不手工另写一套。
- 不移动既有 `apps/<id>/content/**` 用户资产；机器模板不得包含真实域名、D1 ID、邮箱、Turnstile Secret 或品牌。

## 验证
新增 App 的完整验收清单（本清单为生成器验收 owner，其他文档指向此处）：
```sh
npm run check:app-config        # 注册表/workspace/wrangler/D1 一致性
npm run check:new-app           # 临时沙盒生成验收（不污染 apps/）
npm run check:version           # 统一版本
npm run check:docs              # 文档对账 + skill 自检
npm run lint
npm run test:all
npm run validate:all
npm run check:all
npm run build:all               # 所有 app（含新 App）独立构建产物
npm ci --dry-run                # lockfile 与 package.json 一致
```
退出标准：上述命令全绿；`wrangler.toml` 无 Secret 同名 `[vars]`；新 app 的 `opencode.json` 权限与技能 deny 和模板/既有 app 契约一致（由 `app-settings-guard.test.ts` 与 `check:new-app` 验证）。

## 移交
- 换该 app 的行业 → `add-industry`
- 批量内容录入 → `content-model` / `content-category` / `content-application-case` / `content-resources`
- SEO 文案 → `seo-copy` · 导航 → `nav-footer` · 页面条目 → `page-entry`
- 版式 → `layout-body` / `site-design`
- 部署执行 / D1 回填 / Secrets → `deploy-ops`
- 校验失败 → `validate-fix` · 文档同步 → `doc-sync`
