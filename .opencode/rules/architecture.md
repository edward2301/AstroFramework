# 架构

> 本文是 **always-on 规则**（由根 `opencode.json` 的 `instructions` 加载 `.opencode/rules/*.md`）：下面的架构硬约束每次会话自动生效，无需触发词。它是 `.opencode/skills/framework-arch/SKILL.md` 的**只读速查镜像**；决策树、硬编码偏离清单与契约索引的维护权（含「知识回写与修正权」）归 framework-arch 技能，两者冲突以该技能的完整版为准。

## 改什么 → 去哪个 skill

动手前先判「改的是内容还是结构」：内容（业务事实）→ 对应 `content-*` / `seo-copy`；结构（版式/装配/路由）→ 按 `.opencode/skills/framework-arch/SKILL.md` 的决策树路由，不越权合并执行。

## 数据流（单向）

```
apps/<id>/content/data/** → apps/<id>/src/content.config.ts → apps/<id>/src/lib/content/*
  → apps/<id>/src/lib/pages/render.ts（分发）→ catalog-assembly.ts / editorial-assembly.ts（家族装配；共享类型/辅助/投影在 page-types.ts / page-helpers.ts / spec-projection.ts，page-assembly-shared.ts 聚合导出）
apps/<id>/content/pages/*.json → static.ts（静态页装配）· render.ts（静态页分发）· lib/nav.ts（导航/页脚派生）
  → apps/<id>/src/lib/pages/routes.ts → apps/<id>/src/pages/<版式>/ (+ [lang]/ 镜像) → apps/<id>/src/layouts/PageShell.astro → apps/<id>/src/layouts/BaseLayout.astro
```

- 页面组件不直接调 `getCollection` / `getEntry` / `getEntries`（`check-architecture.mjs` AST 检查），一律经 `apps/<id>/src/lib/content/` 的具体模块（每集合一个，不设 barrel）；packages 不引用 app、app 不互引、core 不引用 astro。`localize.ts` 负责语言视图与字段回落，`relations.ts` 负责反向引用索引，`site.ts` 是布局层唯一允许的内容查询（`getSiteNav`）。
- **内容集合**（清单以 `packages/core/src/collections.ts` 的 `CONTENT_COLLECTIONS` 为准）：models/categories/applications/cases/downloads/about 为 JSON，guides/faqs 为 Markdown（默认语言在根目录，其他语言按 `<lang>/` 分文件）。集合定义与字段约束 owner 是 `packages/content/schema.ts`，数量区间与枚举取值来自各 app `content/config/vertical.json`（结构由 `packages/core/src/config-schema.ts` 约束）；`apps/<id>/src/content.config.ts` 只是注入 `reference` / `contentRoot` 的薄壳。downloads 无独立 SEO，只有可选 `locales.<lang>.title`。
- **`draft: true`** 不生成路由、不进列表、不参与关联解析；已发布条目引用草稿的告警/严格模式级别按 `docs/上手指南.md` §8 执行。型号 id 不得与品类 id 相同（同为 `/products/` 下一段）。

## 行业配置层

- 框架与内容的边界：类型、集合清单（`CONTENT_COLLECTIONS`）、版式清单（`apps/<id>/src/lib/pages/page-types.ts` 的 `BodyKey`、`apps/<id>/src/data/pages/schema.ts` 的 layout 判别联合与 `apps/<id>/src/pages/` 路由）、SEO 输出链路、校验不变量是**架构**，固定不动；文字、数值、枚举取值、维度规则、栏目映射、关键词分工、旧路径迁移是**内容**，进 `IndustryConfig`。
- `packages/core/src/config-schema.ts` 的 zod schema 是配置结构唯一 owner；`packages/core/src/industry-types.ts` 只转发类型；行业取值在各自 app 的 `content/config/vertical.json`；该 app 的 `src/data/config/load.ts` 静态 import 是真正激活点。运行时代码只 import 本 app 的 `src/data/industry.config.ts`——**一个 app = 一个独立站，一次部署一个 INDUSTRY**；多行业 = 换配置 + 换内容 + 分别部署，多 app 共存 = 各自独立配置/内容/域名/部署（见 `add-app`）。禁止按 host/env 选行业或 app。
- 字段名（`specs` / `purchaseInfo` / `status` …）是架构，不配置化；行业只换字段的取值、枚举与显示标签。配置必须可 JSON 序列化，禁止函数与 RegExp 对象；枚举写成键控对象（`{"active": true}`），由 `config/load.ts` 从键恢复字面量类型。
- **零代码切换的边界**：仅当新行业完全沿用现有页面 id 与集合清单时才只改配置与内容；增删页面或集合必须先走框架变更再按 `add-industry` 接入。具体硬编码改动点清单见 `.opencode/skills/framework-arch/SKILL.md` 的「活跃硬编码偏离」。
- 算法只有一个家：分桶在 `packages/core/src/evaluate.ts`，栏目读取在 `apps/<id>/src/lib/pages/sectionSources.ts`，301 生成在 `packages/tooling/model-redirects.mjs`。不要把逻辑写回 preset 或变成第二套实现。
- 通用字典值在 `apps/<id>/content/dict/common.json`，跨行业一致；领域字典值在 `apps/<id>/content/dict/domain.json`，由行业填充（`dict/*.ts` 仅为类型与加载适配）。`conditions` / `clusterLabels` 等动态键的键集合必须与配置声明的 id 一一对应。

## 双语与 i18n

- `packages/core/src/routing.ts` 是语言与路径映射的唯一来源（`LOCALES`、`LOCALE_PREFIX`、`LOCALE_LABELS`、`LOCALE_META`、`localizePath`/`parsePath`/`alternatePaths`）。`apps/<id>/astro.config.mjs` 的 i18n 与 sitemap locales 直接从这里导入，无需另改。
- `LOCALE_PREFIX` 等是 `Record<Locale,…>`，漏加会编译失败；新增语言的完整清单见 `.opencode/skills/add-locale/SKILL.md`，索引见 `docs/上手指南.md` §4。
- 译文按形态分两类：参数型写在条目的 `locales.<lang>`，补充字段可缺省回落；guides/faqs 按目录分语言。`REQUIRED_TRANSLATION` 必填字段与整块缺译由构建脚本判错。
- guides/faqs 的关系字段只在默认语言文件声明，非默认语言文件留空以触发 `guides.ts` / `faqs.ts` 按 slug 回落；`image` 语言无关但不跨语言回落，各语言文件写同一路径（细则见 `docs/开发框架设计.md` §5.4）。
- 界面文案值在 `apps/<id>/content/dict/{common,domain}.json`（`ui.ts` 只是合并出口）；导航/页脚标签在条目 `nav.label`；页面级 SEO 在条目 `seo`。

## 校验脚本（packages/tooling/）

脚本职责、失败级别与执行时机以 `docs/上手指南.md` §8 为准；实现与细则 owner 是 `packages/tooling/*.mjs` 头部注释。必须遵守的约束：

- 内容体检（`validate-content.mjs`）硬错误中断构建；软告警与严格模式（`REQUIRE_REAL_CONTENT=1`）行为以 `docs/上手指南.md` §8 为准，不在代码里绕过。
- 对比表 `comparisonParams` 含型号 `specs` 中不存在的 id 时，构建不报错、对应单元格渲染 `—`（见 `packages/tooling/validate-content.mjs` §4），必须靠人工核对。
- `build-guard.mjs` 挂在 `astro:build:start` / `astro:build:done`，直接 `astro build` 也绕不过这些守卫；禁止另开不带守卫的构建入口。

## 关键修改点速查

改哪里完整速查表见 `docs/上手指南.md` §5。架构级入口：app 登记与路径走 `packages/core/src/app-registry.ts`（新增 app 用 `add-app`），语言与路径映射走 `packages/core/src/routing.ts`（新增语言用 `add-locale`），域名走各 app `astro.config.mjs` 的 `site`（运维配置见 `ops/deploy/cloudflare/README.md`）。
