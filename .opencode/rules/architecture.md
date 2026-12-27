# 架构

> 本文是 **always-on 规则**（由根 `opencode.json` 的 `instructions` 加载 `.opencode/rules/*.md`）：下面的精简决策树每次会话自动生效，无需触发词。它是 `.opencode/skills/framework-arch/SKILL.md` 的**只读速查镜像**；决策树与契约索引的维护权（含「知识回写与修正权」）归 framework-arch 技能，两者冲突以该技能的完整版为准。

## 改什么 → 去哪个 skill

动手前先判「改的是内容还是结构」：内容（业务事实）→ 对应 `content-*` / `seo-copy`；结构（版式/装配/路由）→ 按 `.opencode/skills/framework-arch/SKILL.md` 的决策树路由，不越权合并执行。

## 数据流（单向）

```
apps/<id>/content/data/** → apps/<id>/src/content.config.ts → apps/<id>/src/lib/content/*
  → apps/<id>/src/lib/pages/render.ts（分发）→ catalog-assembly.ts / editorial-assembly.ts（家族装配；共享类型/辅助/投影在 page-types.ts / page-helpers.ts / spec-projection.ts，page-assembly-shared.ts 聚合导出）
apps/<id>/content/pages/*.json → static.ts（静态页装配）· render.ts（静态页分发）· lib/nav.ts（导航/页脚派生）
  → apps/<id>/src/lib/pages/routes.ts → apps/<id>/src/pages/<版式>/ (+ [lang]/ 镜像) → apps/<id>/src/layouts/PageShell.astro → apps/<id>/src/layouts/BaseLayout.astro
```


- 页面组件不直接调 `getCollection`，一律经 `apps/<id>/src/lib/content/` 的具体模块（每集合一个，不设 barrel）。`localize.ts` 负责语言视图与字段回落；`relations.ts` 负责反向引用索引；`site.ts` 是布局层唯一允许的内容查询（`getSiteNav`）。
- **内容集合**（清单以 `packages/core/src/collections.ts` 的 `CONTENT_COLLECTIONS` 为准）：models/categories/applications/cases/downloads/about 为 JSON，guides/faqs 为 Markdown（默认语言在根目录，其他语言按 `<lang>/` 分文件）。集合定义与字段/长度约束 owner 是 `packages/content/schema.ts`，数量区间与枚举取值来自各 app `content/config/vertical.json`（结构由 `packages/core/src/config-schema.ts` 约束）；`apps/<id>/src/content.config.ts` 只是注入 `reference` / `contentRoot` 的薄壳。downloads 无独立 SEO，只有可选 `locales.<lang>.title`。
- **`draft: true`** 不生成路由、不进列表、不参与关联解析；已发布条目引用草稿会在体检中被报出（默认软告警，`REQUIRE_REAL_CONTENT=1` 升级为错误）。

## 行业配置层

- 框架与内容的边界：类型、集合清单（`CONTENT_COLLECTIONS`）、版式清单（`apps/<id>/src/lib/pages/page-types.ts` 的 `BodyKey`、`apps/<id>/src/data/pages/schema.ts` 的 layout 判别联合与 `apps/<id>/src/pages/` 路由）、SEO 输出链路、校验不变量是**架构**，固定不动；文字、数值、枚举取值、维度规则、栏目映射、关键词分工、旧路径迁移是**内容**，进 `IndustryConfig`。
- `packages/core/src/config-schema.ts` 的 zod schema 是配置结构唯一 owner；`packages/core/src/industry-types.ts` 只转发类型；行业取值在各自 app 的 `content/config/vertical.json`（默认 app 为 `apps/industry/content/config/vertical.json`）；该 app 的 `src/data/config/load.ts` 静态 import 是真正激活点。运行时代码只 import 本 app 的 `src/data/industry.config.ts`——**一个 app = 一个独立站，一次部署一个 INDUSTRY**；多行业 = 换配置 + 换内容 + 分别部署，多 app 共存 = 各自独立配置/内容/域名/部署（见 `add-app`）。禁止按 host/env 选行业或 app。
- 字段名（`specs` / `purchaseInfo` / `status` …）是架构，不配置化；行业只换字段的取值、枚举与显示标签。配置必须可 JSON 序列化，禁止函数与 RegExp 对象；枚举写成键控对象（`{"active": true}`），由 `config/load.ts` 从键恢复字面量类型。
- **零代码切换的边界**：仅当新行业完全沿用现有页面 id 与集合清单（见 `content.config.ts`）时才只改配置与内容。若增删页面或集合，必须先走框架变更（改 `lib/content/*` 集合名、`render.ts` 的 `switch (input.kind)` 分发、`editorial-assembly.ts` 的 `pageDef('applications'/'caseStudies'/'guides'/'faq')`、`nav.ts` 的 key 分支、`validate-content.mjs` 的集合名），再走 `add-industry`。这些硬编码属架构边界，不是泄漏。
- 算法只有一个家：分桶在 `packages/core/src/evaluate.ts`，栏目读取在 `apps/<id>/src/lib/pages/sectionSources.ts`，301 生成在 `packages/tooling/model-redirects.mjs`。不要把逻辑写回 preset 或变成第二套实现。
- 通用字典值在 `apps/<id>/content/dict/common.json`，跨行业一致；领域字典值在 `apps/<id>/content/dict/domain.json`，由行业填充（`dict/*.ts` 仅为类型与加载适配）。`conditions` / `clusterLabels` 等动态键的键集合必须与配置声明的 id 一一对应。

## 双语与 i18n

- `packages/core/src/routing.ts` 是语言与路径映射的唯一来源（`LOCALES`、`LOCALE_PREFIX`、`LOCALE_LABELS`、`LOCALE_META`、`localizePath`/`parsePath`/`alternatePaths`）。`apps/<id>/astro.config.mjs` 的 i18n 与 sitemap locales 直接从这里导入，无需另改。
- `LOCALE_PREFIX` 等是 `Record<Locale,…>`，漏加会编译失败；新增语言的完整清单见 `.opencode/skills/add-locale/SKILL.md`（含 tests 语言断言），指南 §4 是索引版。
- 译文按形态分两类：参数型写在条目的 `locales.<lang>`，补充字段可缺省回落；guides/faqs 按目录分语言。`REQUIRED_TRANSLATION` 必填字段与整块缺译由构建脚本判错。
- 界面文案值在 `apps/<id>/content/dict/{common,domain}.json`（`ui.ts` 只是合并出口）；导航/页脚标签在条目 `nav.label`；页面级 SEO 在条目 `seo`。

## 校验脚本（packages/tooling/）

脚本职责、失败级别、执行时机以 `docs/上手指南.md` §8 为准；实现与细则 owner 是 `packages/tooling/*.mjs` 头部注释。必须遵守的约束：

- 组件不得直接调用 `getCollection` / `getEntry` / `getEntries`（`check-architecture.mjs` AST 检查）；packages 不引用 app、app 不互引、core 不引用 astro。
- 内容体检（`validate-content.mjs`）失败即构建中断；可升级软校验（缺图、引用草稿/失效引用、维度参数、h1、关键词分工、占位词、`datasheet`/资料文件缺失等）默认告警，`REQUIRE_REAL_CONTENT=1` 升级为错误；孤儿图片/资料、空品类、空集合、缺 `updated` 等固定告警，不随严格模式升级。对比表列缺失时构建不报错，对应单元格渲染 `—`，是本仓最易踩的坑；型号 id 不得与品类 id 相同（两者同为 `/products/` 下一段）。
- `build-guard.mjs` 在 `astro:build:start` 跑域名/占位/询盘构建变量守卫、内容体检与文档对账；在 `astro:build:done` 补分语言 404、用 `model-redirects.mjs` 把旧 `/products/<品类>/<型号>/` 301 写进 `dist/_redirects`、查内链并做样式完整性检查（`check-css-scope.mjs`：页面用到的 `data-astro-cid-*` 必须在该页 CSS 里有规则）。直接 `astro build` 也绕不过这些守卫。

## 关键修改点速查

完整表见 `docs/上手指南.md` §5；这里只列速查。

| 要改什么 | 位置 |
|---|---|
| 域名 | `apps/<id>/astro.config.mjs` 的 `site`（唯一来源） |
| 公司信息 | `apps/<id>/content/config/organization.json`（`organization.ts` 为适配层） |
| 导航与页脚 | 页面条目的 `nav` 字段（`apps/<id>/content/pages/*.json`） |
| 页面 SEO | `apps/<id>/content/pages/*.json` 的 `seo` |
| 设计变量 | `apps/<id>/src/styles/tokens.css` 与 `global.css` |
| 型号 URL | `/products/<modelId>/`（`apps/<id>/src/data/routes.ts` 的 `detailPath.model`）；旧三层路径由构建期生成 301 |
| 加新语言 | 从 `packages/core/src/routing.ts` 的 `LOCALES` 起；完整清单见 `add-locale` 技能 |
| 新增 app | `packages/core/src/app-registry.ts`（登记）+ `apps/<id>/`；走 `add-app` 技能。每 app = 一个 Pages 项目、一份 wrangler.toml、一份内容树、一个域名；一次部署仍只产出一个 app（一个 INDUSTRY + 一套语言 + 一个 origin） |
| 部署 | 各 app 的 `apps/<id>/wrangler.toml`、`ops/deploy/cloudflare/README.md` |
| D1 | 各 app 的 `apps/<id>/wrangler.toml` 的 `[[d1_databases]]`（每 app 独立库，不设 staging / preview 库，预览复用生产绑定）；命令见 `ops/deploy/cloudflare/d1.md` |
