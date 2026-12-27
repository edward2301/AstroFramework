---
name: framework-arch
description: "全站架构与脚手架总管：判定「改什么 → 去哪个 skill」、执行内容可配置原则与硬编码偏离修正、维护技能决策树与移交链。当用户说「改架构 / 数据流 / 页面装配 / 脚手架 / 内容可配置 / 该去哪个 skill / 硬编码 / 该不该抽配置 / skill 分工 / 框架偏离」时使用；视觉版式去 site-design，文案去 seo-copy，文档同步去 doc-sync。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 本技能只做「路由 + 原则 + 决策」，不亲自改视觉、内容、文案、部署——把任务交给下游 skill 执行。
> 2. 判定「改什么 → 去哪个 skill」时，先查下方决策树，命中即转交；判定不了再回来问用户。

# 全站架构与脚手架总管

## 目标与边界

- **负责**：全站架构决策（数据流、i18n、页面装配、路由、SEO 约束、内容可配置原则）、技能分工与路由、硬编码偏离的识别与修正。
- **不负责**：具体视觉/版式（→ `site-design`）、单页版式（→ `layout-body`）、令牌与组件（→ `ui-component`）、内容字段（→ `content-*`）、SEO 文案（→ `seo-copy`）、导航（→ `nav-footer`）、部署（→ `deploy-ops`）、文档同步（→ `doc-sync`）。
- 本技能是**入口与裁决**，不是执行者；具体契约仍由 `.opencode/rules/` 与各下游 skill 持有，本技能只索引、不复制。

## 脚手架与内容可配置原则

本项目是**脚手架**：品类、型号、应用、案例、指南、FAQ、下载、SEO 文案都是可配置内容，改内容不改代码。

- **内容可配置**：内容落在 `apps/<id>/content/data/**`（JSON/Markdown）、`apps/<id>/content/config/*.json`（行业配置/组织/站点事实）、`apps/<id>/content/pages/*.json`（页面条目）、`apps/<id>/content/dict/*.json`（文案），运营改内容不碰代码。
- **代码是骨架**：`apps/<id>/src/lib/pages/**`（render 分发 + static/家族装配：page-assembly-shared / catalog-assembly / editorial-assembly）、`apps/<id>/src/components/**`（版式）、`apps/<id>/src/i18n/ui.ts`（字典合并出口）、`packages/core/src/config-schema.ts`（配置结构）、`apps/<id>/src/data/pages/schema.ts`（页面契约）只承载结构与交互，不承载业务事实。
- **业务事实只落 data/content**：认证标准、质量声明、示例型号、公司信息这类「会变的业务事实」只放在 `apps/<id>/content/config/organization.json` 或内容条目，不进 `ui.ts`、不进组件、不进装配层。
- **先登记后抽取**：一处硬编码可接受（记录在案），两处同源才抽配置。不要为「可配置」过度抽象——结构决策（路径→集合的映射、固定导航入口、展示截断长度）不属内容泄漏，不强行配置化。
- **识别偏离的口径**：问一句「运营要改这个值，需不需要动代码？」——需要动代码的业务事实，就是偏离；纯结构/版式约束，不是偏离。

## 架构契约索引（只指针，不复制）

| 主题 | 唯一事实源 |
|---|---|
| 数据流、内容集合、i18n、校验脚本、关键修改点 | `.opencode/rules/architecture.md` |
| SEO 约束（单一出口、域名、URL 形态、sitemap、noindex） | `.opencode/rules/seo.md` |
| AI 协作规则（最小改动、用户资产、写后必验） | `.opencode/rules/ai-collaboration.md` |
| 视觉/版式/IA/四页配方/lane 所有权 | `site-design` skill |
| 令牌与共享组件 | `ui-component` skill |
| 组织信息（公司名、资质、质量声明、认证标准） | `apps/<id>/content/config/organization.json` |
| 路由常量（`detailPath` 形态 / `ROUTES` key） | `apps/<id>/src/data/routes.ts`（URL 形态归 site-design；`detailPath` 接线归 layout-body；`ROUTES` key 归 page-entry；本 skill 只裁决） |
| 内容取数层（视图/回落/反向引用） | `apps/<id>/src/lib/content/{site,localize,relations}.ts` |
| 构建配置（i18n、sitemap、devTrailingSlash） | `apps/<id>/astro.config.mjs`（`site` 唯一来源归 deploy-ops） |

## 技能决策树（改什么 → 去哪个）

| 改什么 | 触发词 | 去 |
|---|---|---|
| 全站架构、数据流、装配、脚手架原则、skill 分工、硬编码偏离 | 架构 / 脚手架 / 可配置 / 该去哪个 skill / 硬编码 | **本 skill** |
| 新增独立项目（app）：app-registry 登记、wrangler.toml、内容树、域名、Root directory | 新增项目 / 新增 app / 新开一个站 / 多项目并存 | `add-app` |
| 新增/切换行业垂直站（preset、配置、激活点）——只改一个 app 部署什么 | 新增行业 / 换行业 / 换垂直 / 多行业框架 / 换皮 | `add-industry` |
| 视觉、版式、宽度、四页配方、型号 URL、产品目录 | 改版 / 风格不对 / 两边空白 / 全宽 / 型号层级 | `site-design` |
| 新页面版式、Body 组件、页面结构、带筛选的列表页 | 新版式 / 加 Body / 改页面结构 / layout | `layout-body` |
| 设计令牌、共享组件、按钮与卡片样式 | 调样式 / 按钮重复 / 设计变量 / 统一卡片 / design token | `ui-component` |
| 主导航、页脚栏目、面包屑、order | 导航顺序 / 页脚加链接 / 面包屑不对 / order 冲突 | `nav-footer` |
| 静态页与两段式栏目条目（path、seo、nav、section content） | 加一个页面 / 新增栏目页 / page entry / 加一栏 | `page-entry` |
| 型号 JSON（code、specs 参数单源、图片、译文） | 加一个型号 / 新增型号 / 改型号参数 / 停产替代 / model spec | `content-model` |
| 品类与对比表（comparisonParams、intro、selectionPoints） | 加品类 / 改对比列 / 对比表空列 / category intro | `content-category` |
| 应用方向与客户案例（condition、recommended、config） | 加应用 / 写案例 / case study / recommended | `content-application-case` |
| 指南、FAQ、下载资料及中英配对 | 写指南 / 加 FAQ / 上资料 / downloads / 中文配对 | `content-resources` |
| seoTitle、seoDescription、页面 meta 文案 | 写 SEO 标题 / 描述超长 / 标题重复 / meta 文案 | `seo-copy` |
| 新增语言（routing、字典、译文、seo、404、测试） | 加日语 / 加德语 / 新增语言 / third locale | `add-locale` |
| 部署、域名、CI、D1、上线 | 部署 / 上线 / wrangler / D1 备份 / pages deploy | `deploy-ops` |
| 校验/构建失败诊断与修复 | 校验失败 / 构建报错 / 断链 / 缺译 | `validate-fix` |
| 文档同步、文档过时 | 同步文档 / 文档过时 / 文档和代码不一致 | `doc-sync` |

**决策顺序**：先判断「改的是内容还是结构」——内容是业务事实 → 对应 `content-*`；结构是版式/装配/路由 → 本 skill 先裁决，再转下游。

## 受约束但不执行

以下主题由本 skill（连同 `.opencode/rules/`）定契约，但**执行归下游 skill**，本 skill 不越权：

- **SEO**：契约在 `.opencode/rules/seo.md`；文案由 `seo-copy` 执行。
- **i18n**：契约在 `.opencode/rules/architecture.md`；接入由 `add-locale` 执行。
- **导航**：结构由 `nav-footer` 执行。
- **部署**：由 `deploy-ops` 执行。

## 知识回写与修正权

本 skill 负责「skill 分工」层的维护——**修正其他 skill 的「移交」章节**、补全决策树、修正偏离记录：

- 可补各 skill 移交表缺失的下家，保持移交表与决策树一致。
- 可修正各 skill frontmatter 触发词与「去 X」转介，保持决策树与各 skill 自述一致。
- 硬编码偏离记录集中在本 skill 的「可配置原则」与下游 skill 的「常见失败」；识别到新偏离时，判定归属后回写。
- 边界：`AGENTS.md` 索引与 `docs/` 同步归 `doc-sync`，本 skill 只改 skill 内文件与 `.opencode/rules/architecture.md` 的指针。

## 活跃硬编码偏离（结构决策，不配置化）

- ~~`static.ts` 的 `sectionContent()` 路径→集合 if 链~~ **已数据化**：映射迁到行业配置的 `sections`，读取在 `apps/<id>/src/lib/pages/sectionSources.ts`。新增栏目 = 加页面条目 + 在配置里登记一段映射，`static.ts` 不改。
- `SectionBody.astro` 空态替代入口固定 products/certifications/quote 三项——站内固定入口，非业务内容，不配置化。
- `HomeBody.astro` 品类简介 80 字截断——展示层约束，非内容泄漏，不修。
- `QuoteBody.astro` 表单 7 字段与 `CatalogTable` / `SectionBody` 的列数——版式结构，与内联脚本/CSS 列宽绑定，配置化无内容收益，不修。
- 列数 4/5/3、区块顺序属版式契约；`CatalogTable` 的参数速览条数已接线到 `schema.model.keyParamCount`（唯一例外）。
- **集合清单与页面 id 硬编码**：`apps/<id>/src/lib/content/*` 的集合名（见 `content.config.ts`）、`render.ts` 的 `switch (input.kind)` 分发、`editorial-assembly.ts` 的 `pageDef('applications'/'caseStudies'/'guides'/'faq')`、`nav.ts` 的 `key === 'products'/'applications'/'contact'`、`validate-content.mjs` 的集合名——都属**架构边界**，不配置化。换行业时只有 IA（页面 id / 集合清单）完全沿用才零代码改动；若新行业要增删页面或集合，先按框架变更处理（改这些硬编码 + 装配/校验），再走 `add-industry`。这是「内容与结构分离」的边界，不是泄漏。

## 移交

- 视觉版式：`site-design` · 令牌组件：`ui-component` · 单页版式：`layout-body`
- 内容：`content-model` / `content-category` / `content-application-case` / `content-resources`
- 文案：`seo-copy` · 导航：`nav-footer` · 页面条目：`page-entry`
- 校验失败：`validate-fix` · 多语言：`add-locale` · 部署：`deploy-ops` · 文档同步：`doc-sync`
