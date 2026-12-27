---
name: add-industry
description: "新增或切换行业垂直站：复制行业 preset、填配置与内容、切换激活点，不动框架代码。当用户说「新增行业 / 换行业 / 换垂直 / 多行业框架 / 换皮」时使用；只补单条内容用 content-*，只改页面文案用 seo-copy。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 这是跨全站改动：先列出将改文件与内容范围，等用户确认后再写。
> 2. 一个 app = 一个独立站：不做「一个运行时服务多行业」，避免 sitemap / canonical / hreflang 在两个行业之间摇摆。本技能只改一个 app 部署什么；要新增独立项目走 `add-app`。
> 3. 按清单逐项完成，不跳过验证；填内容前逐个列出将写入的路径并获确认。

# 新增行业 / 换垂直

## 目标与边界
- 负责把框架切换到另一个垂直行业（如工业品 → 机器人）：新增一份行业 JSON preset、填领域配置与内容、改 `apps/<id>/src/data/config/load.ts` 的 import 指向新 JSON。
- **不修改框架代码**：集合清单（`content.config.ts` / `packages/content/schema.ts`）、页面 id 与版式清单（`apps/<id>/src/data/pages/index.ts` / `schema.ts`、`apps/<id>/src/lib/pages/routes.ts`）、SEO 输出链路、校验机制、路由/语言分发都固定不动。
- **前置条件（零代码改动的边界）**：仅当新行业**完全沿用**现有页面 id（`home`/`products`/`applications`/`caseStudies`/`guides`/`faq`/…）与集合清单（见 `content.config.ts`）时才能只改配置与内容。若新行业要增删页面或集合，必须先走**框架变更**（改 `apps/<id>/src/lib/content/*` 集合名、`render.ts` 的 `switch (input.kind)` 分发、`editorial-assembly.ts` 的 `pageDef(...)`、`nav.ts` 的 key 分支、`validate-content.mjs` 的集合名），不在本技能范围内——判定归 `framework-arch`。
- 不负责单条内容的日常录入（去对应 `content-*`），不负责页面 SEO 文案打磨（去 `seo-copy`），不负责新增页面版式（去 `layout-body`）。

## 事实源
- 配置类型（架构）：`packages/core/src/config-schema.ts` 的 zod schema 是唯一 owner；`packages/core/src/industry-types.ts` 只转发类型。
- 行业取值（内容）：`apps/<id>/content/config/vertical.json`，模板 `templates/vertical.json`。
- 激活点：`apps/<id>/src/data/config/load.ts` 的静态 import（指向 `config/vertical.json`）；`apps/<id>/src/data/industry.config.ts` 是运行时唯一出口（每个 app = 一个独立行业实例，无需注册表）。
- 领域字典：`apps/<id>/content/dict/domain.json`（模板字符串），`domain.ts` 只保留类型；通用段 `common.json` 跨行业一致，不改。
- 内容集合：`apps/<id>/content/data/**`、`apps/<id>/content/pages/*.json`、`apps/<id>/content/config/organization.json`、`apps/<id>/content/config/site.json`。
- 图片：`apps/<id>/public/images/**`（新行业配图由运营提供，路径写进配置）。
- 部署：`apps/<id>/astro.config.mjs` 的 `site`、`apps/<id>/wrangler.toml`、`apps/<id>/public/_headers`、`apps/<id>/public/_redirects`。

## 步骤

**动手前一次性确认：**
1) 新行业 id（小写短横线）与是否有官方中文名？
2) 是否完全沿用现有集合与版式清单（见 `content.config.ts` 与 `apps/<id>/src/data/pages/schema.ts` / `apps/<id>/src/lib/pages/routes.ts`）？（不沿用 = 框架变更，本技能不接）
3) 决定性参数条数、对比表列区间、三个枚举取值，以及哪个取值表示停售（`discontinuedValue`）？
4) 工况/筛选维度有哪些？每维的 specs 参数 id、分桶规则、桶名、配图？
5) 栏目清单是否与现有页面条目一致？关键词分工（页面负责/禁用的词）？
6) 旧路径 301 有没有历史债务？没有就 `migrations: []`。
用户答齐再写；缺项不猜。

1. 复制 `templates/vertical.json` 到 `apps/<id>/content/config/vertical.json`：填 `schema` / `conditions` / `sections` / `seo.keywordOwnership` / `migrations` / `placeholders` / `features`。
   - 规则写成 `pattern` 字符串（正则源串），**不要写函数或 RegExp 对象**；配置必须可 JSON 序列化。
   - 枚举写成键控对象（如 `{"active": true}`），加载器从键恢复字面量类型；`config/load.ts` 统一处理，preset 不写类型断言。
2. 填领域字典：`apps/<id>/content/dict/domain.json` 的 `en` / `zh` 值替换为新行业文案；函数型文案写成 `{name}` 命名占位模板（描述符在 `dict/schema.ts`）；`conditions.dimensions` / `summary` / `values` 的键必须与配置的维度 id、桶 id 一一对应。
3. 填内容（**逐个列出路径，等用户确认后再写**）：`apps/<id>/content/data/**` 全部条目、`apps/<id>/content/pages/*.json` 的 seo/nav/content、`apps/<id>/content/config/organization.json`、`apps/<id>/content/config/site.json`、`apps/<id>/public/images/**`。SEO 只按 `seo-copy` 的质量规则写，无数值长度门槛。
4. 激活：把 `apps/<id>/src/data/config/load.ts` 的静态 import 指向新 JSON（唯一激活点；每个 app 只有一个行业配置，无需注册表）。
5. 部署配置：`apps/<id>/astro.config.mjs` 的 `site`、`apps/<id>/wrangler.toml`、`apps/<id>/public/_headers` / `_redirects` 按新域名调整。
6. 全量验证（见下）。验证通过后才算切换完成。

## 不变量
- 配置只声明数据，算法只有一个家：分桶逻辑在 `packages/core/src/evaluate.ts`，栏目读取在 `apps/<id>/src/lib/pages/sectionSources.ts`，301 生成在 `packages/tooling/model-redirects.mjs`。不要把逻辑写回 preset。
- 字段名（`specs` / `purchaseInfo` / `status` …）是架构，固定不动；行业只换取值、枚举与显示标签。下放到 `Record<string, unknown>` 会失去编译期形状校验。
- 一个 app 的一次部署只有一个 `INDUSTRY`；运行时代码只 import 该 app 的 `apps/<id>/src/data/industry.config.ts`（默认 app 在 `apps/industry/src/data/industry.config.ts`），不得直接 import 注册表或按 host/env 选行业 / 选 app。
- `Record<Locale,…>` 与 `Dict` 交叉类型的键集合不能缺项；通用段 `apps/<id>/content/dict/common.json` 跨行业值一致，不得把行业词写进去（`dict/*.ts` 只是类型与加载适配）。
- JSON 配置必须过 `packages/core/src/config-schema.ts` 的 zod parse；写错在加载期响亮失败，不静默回落。枚举用键控对象，字面量类型在 `config/load.ts` 单点恢复，不放进 JSON。
- `migrations` 默认 `[]`：新行业没有旧路径时不生成任何 301；`check-redirects` 从同一配置派生期望。型号迁移（`flattenChildSegment` + `collection: "models"`）的 `segment` 必须等于 `packages/core/src/collections.ts` 的 `MODEL_SEGMENT`（当前 `products`），否则 `model-redirects.mjs` 构建期抛错。
- 关键词分工在 `seo.keywordOwnership`；脚本只做字面兜底（默认告警，发布闸门才 fail），语义判断交给 `seo-copy`。

## 验证
```bash
npm run validate
npm run check
npm run test
npm run build
npm run check:layout -- 1600 && npm run check:layout -- 390
npm run check:redirects
npm run check:docs          # 含 skill 自检、计数/版本/命令表/硬编码语言债
```
额外人工抽查产物：首页 `<title>` 品牌后缀只出现一次、`canonical` / `hreflang` 含 `x-default`、sitemap 无 query 参数、`dist/_redirects` 无新行业的旧路径规则、首页维度卡数量与配置一致。

## 移交
- 批量内容录入 → `content-model` / `content-category` / `content-application-case` / `content-resources`
- SEO 文案与关键词分工 → `seo-copy`
- 导航标签与顺序 → `nav-footer`
- 页面条目 / IA → `page-entry`
- 版式调整 → `layout-body` / `site-design`
- 校验失败 → `validate-fix`
- 文档同步 → `doc-sync`
- 部署 → `deploy-ops`
