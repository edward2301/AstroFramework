---
name: validate-fix
description: "解读并修复 npm run validate、build、check-links、check:docs 的失败。当用户说「校验失败 / 构建报错 / 断链 / 缺译 / validate error / 构建不过 / 文档对账失败 / 文档漂移」时使用；内容改写回到对应 content-*，SEO 文案回 seo-copy，不得通过删校验或滥用例外绕过。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 先复现，再只读第一条错误；不要一次改全部。
> 2. 报告必须含命令、错误、修复文件、复验结果与 `Docs:` 行。

# 校验与构建失败诊断

## 目标与边界
- 负责把 `npm run validate`、`npm run build`、`npm run check-links`、`npm run check:redirects`、`npm run check:css`、`npm run check:docs` 的失败定位到责任技能与文件。
- 负责最小的内容/配置修复与复验。
- 不负责大规模内容改写（去对应 `content-*`），不负责重新设计校验规则（先提方案）。

## 事实源
- 内容体检：`packages/tooling/validate-content.mjs`（错误 exit 1，警告不阻断）。
- 构建守卫：`packages/tooling/build-guard.mjs`（`astro:build:start` 跑域名/占位与询盘构建变量守卫、内容体检、文档对账；`astro:build:done` 补分语言 404、写 301 并跑链接检查与样式完整性检查）。
- 链接检查：`packages/tooling/check-links.mjs`（`PENDING_ROUTES`、`SINGLE_LOCALE_ROUTES`）。
- 型号旧路径 301：`packages/tooling/model-redirects.mjs`、`packages/tooling/check-redirects.mjs`。
- 命令：`package.json` 的 `validate`、`check`、`test`、`build`、`check-links`、`check:redirects`、`check:css`、`check:docs`。
- 排查手册：`docs/上手指南.md` §9。

## 步骤
1. 原样复现失败命令，记录完整命令与第一条错误；不要先猜。
2. 判断失败阶段：内容体检、TypeScript、Vitest、链接检查、域名守卫、文档对账。
3. 按下方路由表定位责任技能与文件。
4. 做最小修复；一次只改一个变量。
5. 重跑同一命令；通过后再跑 `npm run validate && npm run check && npm run test`。
6. 若判断是规则本身不合理，单独提出脚本改动方案与测试，不静默改校验器。

### 错误路由表

| 错误 / 现象 | 去这里 |
|---|---|
| `Node.js vX is not supported by Astro` | `nvm use`（版本见 `.nvmrc`），不是代码问题 |
| 构建收尾打印 `Assertion failed: ... src\win\async.c` 且退出码 0 | 非代码问题：Node 24 Windows libuv 退出噪音，判定与处置见指南 §9；退出码非 0 或守卫日志缺失才按对应条目排查 |
| `标题与 ... 重复` / `缺少 seoTitle/seoDescription` / 填充桩 / 占位词 | `seo-copy` |
| `对比表列 ... 在 specs 中缺少对应参数 id` | `content-category` + `content-model` |
| `缺少中文译文` / `译文缺少字段` | 对应 `content-*`；新语言用 `add-locale` |
| `缺少中文版本，应新建 .../zh/xxx.md` / 正文为空 | `content-resources` |
| `型号编码 ... 与文件名 ... 不一致` | `content-model` |
| `型号 id ... 与品类 id 冲突` / `型号 id 不是合法 slug` | `content-model`（model id 是全局 URL 段，不能与品类同名） |
| 旧型号 URL `/products/<category>/<model>/` 404 / 301 缺失 | 查 `packages/tooling/model-redirects.mjs` 与 `build-guard` 的 `dist/_redirects`；不要手工改 dist |
| `category / replacement / recommended / config 引用 ... 不存在` | 对应 `content-*` |
| `图片 ... 在 public/ 下不存在` | `content-model` / `content-category` |
| `孤儿图片` / `未用资料`（public/ 下未被引用） | 挂到内容条目或删除多余文件；仅告警不阻断，对照 `templates/README.md` 的资源约定 |
| `指南 ... 缺少 updated 字段` | `content-resources`（补 frontmatter 的 updated 真实日期，影响 lastmod） |
| 部署前 smoke `noindex 站点不应输出 canonical/hreflang/JSON-LD/og:url` 或唯一 h1/hreflang 缺失 | `seo-copy` / `deploy-ops`：核对 `SEO.astro` 的 noindex 分支、`routing.ts` 的 alternatePaths 与 `site.json` 的 noindex 一致 |
| `<img> 缺少 width, height, alt, loading` | `ui-component` / `layout-body` |
| `路径 ... 格式不合法` / `order ... 重复` | `page-entry` / `nav-footer` |
| `[链接检查] 站内链接目标不存在` | 修链接；仅计划内页面才登记 `PENDING_ROUTES` |
| `[链接检查] 缺少语言版本` | 补页面/译文；仅确属单语言才登记 `SINGLE_LOCALE_ROUTES` |
| `[文档对账] ... 硬编码计数 / 写死依赖版本` | 改文档为指针（owner 见 `doc-sync`）；计数/版本以目录、`package.json` 为准 |
| `[文档对账] ... 命令表缺少 npm run ...` / `不在 上手指南 §2.2` | 同步 `docs/上手指南.md` §2.2（命令 owner）与 README/AGENTS.md 菜单 |
| `[文档对账] ... 引用不存在的仓库路径` / `相对链接指向不存在的文件` | 修文档路径/链接；确认文件是否已改名或删除，补入站引用 |
| `[文档对账] ... 迁移清单缺少` | 在 `ops/setup-cloudflare.sh` 与 `ops/deploy/cloudflare/d1.md` 登记新 migration |
| `[文档对账] ... 硬编码 zh-CN / 写死 locale / 内联译文回落` | 改用 `packages/core/src/routing.ts` 的 `LOCALE_META` 或 `localize.ts` 的视图函数 |
| `[文档对账] ... 过期短语 / 禁用 token` | 按报错改为 owner 指针，或注明历史说明 |
| `[文档对账] ... [vars] 不得声明 Secret 同名键` | 从 `apps/<id>/wrangler.toml` 的 `[vars]` 删除敏感键，改由 Pages Secrets + `.dev.vars` 管理 |
| `[seo] apps/<id>/astro.config.mjs 未配置 site` / 域名守卫 | `deploy-ops`（改 `apps/<id>/astro.config.mjs` 的 `site`） |
| TypeScript 报错（props/联合类型） | 改代码的 `layout-body` / `ui-component` / `page-entry` |
| `npm run lint` 报未使用变量 / astro / TS 规则 | 删未用导入或改名为 `_` 前缀（按提示修 `.astro` / TS / MJS）；规则配置在 `eslint.config.js` |

## 不变量
- 不编辑 `dist/`；链接检查读产物，修的是源文件，修完重新构建。
- 不删除、不弱化校验规则；规则缺陷先提方案。
- 警告不阻断构建；不要为了消警告改坏内容，逐条判断是否真实缺陷。
- `PENDING_ROUTES` 只用于已确认的计划内页面，并注明何时移除；它不是掩盖错链的免死金牌。
- `SINGLE_LOCALE_ROUTES` 只用于确属单语言的页面；不能拿来跳过翻译。
- 一次只改一个变量；不要把 SEO、内容、导航混在一次修复里。
- 常见失败：
  - 只改 `dist/` 里的 HTML：下次构建被覆盖，问题仍在。
  - 把错链登记进 `PENDING_ROUTES`：构建绿了，线上仍 404。
  - 为消 `image` 警告删掉图片字段：页面少图，问题没解决。

## 模板
复验命令见指南 §2.2；涉及产物链接时加 `npm run build` / `npm run check-links`。

报告格式（领域专用部分，通用 5 行与 `Docs:` 见 `.opencode/rules/ai-collaboration.md` 规则 6）：
```text
命令：npm run validate
第一条错误：<原文>
责任技能：<skill>
修复文件：<path>
复验：npm run validate（通过）/ npm run check && npm run test（通过）
```

## 验证
- 原失败命令通过。
- 全量质量门（见指南 §8）通过。
- 涉及产物链接时，`npm run build` 与 `npm run check-links` 通过。
- `git diff --stat` 只包含预期文件；没有 `dist/` 改动。
- 写后回读被改文件，确认没有引入重复键、缺语言或断链。

## 移交
- 内容数据：`content-model` / `content-category` / `content-application-case` / `content-resources`。
- SEO 文案：`seo-copy`。
- 页面/导航：`page-entry` / `nav-footer`。
- 样式/组件：`ui-component`。
- 版式/Body：`layout-body`。
- 语言接入：`add-locale`。
- 发布/域名：`deploy-ops`。
