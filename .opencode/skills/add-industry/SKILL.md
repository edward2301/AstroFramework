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
- 负责给现有 app 换成另一个垂直行业配置与内容：填 `apps/<id>/content/config/vertical.json`、补字典/内容并把 `apps/<id>/src/data/config/load.ts` 的静态 import 指向新配置。
- **不修改框架代码**：集合清单、页面 id 与版式清单、SEO 输出链路、校验机制、路由/语言分发固定不动。
- **前置条件（零代码改动边界）**：仅当新行业完全沿用现有页面 id 与集合清单时才能只改配置与内容；需要增删页面或集合则属框架变更，超出本技能范围（具体硬编码改动点清单见 `framework-arch` 的「活跃硬编码偏离」一节，由 `framework-arch` 判定）。
- 两个模板目录分工：`templates/vertical.json` 是本技能的运营填写模板；`packages/tooling/app-templates/industries/` 是 `add-app` 生成新 App 用的机器行业模板（见其 `README.md`）。行业取值或模板改动若要求同步机器模板，按变更范围核对并同步两处配置测试。
- 不负责单条内容日常录入（去 `content-*`），不负责页面 SEO 文案打磨（去 `seo-copy`），不负责新版式（去 `layout-body`）。

## 事实源
- 配置结构（架构）：`packages/core/src/config-schema.ts` 的 zod schema 是唯一 owner；`packages/core/src/industry-types.ts` 只转发类型。
- 行业取值与激活点：`apps/<id>/content/config/vertical.json`（模板 `templates/vertical.json`）+ `apps/<id>/src/data/config/load.ts` 静态 import；运行时唯一出口 `apps/<id>/src/data/industry.config.ts`（无注册表）。
- 字典：`apps/<id>/content/dict/domain.json`（领域）与 `common.json`（通用段跨行业不改）；类型在 `apps/<id>/src/i18n/dict/schema.ts` / `domain.ts`。
- 内容与部署：`apps/<id>/content/data/`、`apps/<id>/content/pages/`、`organization.json` / `site.json`、`apps/<id>/public/images/` 与 `apps/<id>/astro.config.mjs`（`site`）、`apps/<id>/wrangler.toml`。

## 步骤

**动手前一次性确认：**
1) 新行业 id（小写短横线）与官方中文名？
2) 是否完全沿用现有集合与页面 id（不沿用 = 框架变更，转 `framework-arch`）？
3) `schema` 中的参数区间、featured 数、枚举取值与哪个取值表示停售（`discontinuedValue`）？
4) 筛选/工况维度有哪些：每维的 specs 参数 id、分桶规则、桶名、配图？
5) 栏目 `sections` 映射与关键词分工（`seo.keywordOwnership`）怎么定？
6) 旧路径迁移 `migrations` 有无历史债务（没有就 `[]`）？
用户答齐再写；缺项不猜。

1. 复制 `templates/vertical.json` 到 `apps/<id>/content/config/vertical.json`：按确认项填 `schema` / `conditions` / `sections` / `seo.keywordOwnership` / `migrations` / `placeholders` / `features`。配置必须可 JSON 序列化：`pattern` 写正则源字符串（不写函数或 RegExp 对象），枚举写成键控对象（如 `{"active": true}`），字面量类型由 `config/load.ts` 统一恢复，preset 不写类型断言。
2. 填领域字典 `apps/<id>/content/dict/domain.json`：`en` / `zh` 值换新行业文案，函数型文案写 `{name}` 命名占位模板；`conditions.dimensions` / `summary` / `values` 的键与配置的维度 id、桶 id 一一对应。若新增或修改了 `packages/tooling/app-templates/industries/` 中同名模板字段，同步核对机器模板并跑 `check:new-app`。
3. 填内容（**逐个列出路径，等用户确认后再写**）：`apps/<id>/content/data/`、页面条目 `seo`/`nav`/`content`、`organization.json` / `site.json` 与 `apps/<id>/public/images/`。SEO 文案按 `seo-copy` 撰写（质量门槛见 `docs/上手指南.md` §8）。
4. 激活：把 `apps/<id>/src/data/config/load.ts` 的静态 import 指向本 app 的 `content/config/vertical.json`（或本 app 指定的新配置文件路径）。
5. 部署配置：按新域名调整 `apps/<id>/astro.config.mjs` 的 `site` 及域名相关部署文件（详见 `ops/deploy/cloudflare/README.md`；运行期 Secrets 不在 JSON 里写）。
6. 跑全量验证（见下），通过后才算切换完成。

## 不变量
- 配置只声明数据，算法只有一个家：分桶在 `packages/core/src/evaluate.ts`，栏目读取在 `apps/<id>/src/lib/pages/sectionSources.ts`，301 生成在 `packages/tooling/model-redirects.mjs`。不要把逻辑写回 preset。
- 字段名（`specs` / `purchaseInfo` / `status` …）是架构固定不动，行业只换取值、枚举与显示标签；JSON 配置必须过 `packages/core/src/config-schema.ts` 的 zod parse，不静默回落。
- 一次部署只有一个 `INDUSTRY`：运行时代码只 import 本 app 的 `apps/<id>/src/data/industry.config.ts`，不直接 import 配置注册表或按 host/env 选行业。
- `Record<Locale,…>` 与 `Dict` 键集合不能缺项；通用段 `common.json` 不混入行业词。
- `migrations` 默认 `[]`；型号迁移（`flattenChildSegment` + `collection: "models"`）的 `segment` 必须等于 `packages/core/src/collections.ts` 的 `MODEL_SEGMENT`，否则 `packages/tooling/model-redirects.mjs` 构建期抛错。
- 关键词分工在 `seo.keywordOwnership`：脚本只做字面兜底（告警级别见 `docs/上手指南.md` §8），语义判断交给 `seo-copy`。

## 验证
```bash
npm run validate
npm run check
npm run test
npm run build
npm run check:layout -- 1600 && npm run check:layout -- 390
npm run check:redirects
npm run check:docs          # 文档对账 + skill 自检
```
额外人工抽查产物：首页 `<title>` 后缀只出现一次、`canonical`/`hreflang` 含 `x-default`、sitemap 无 query 参数、`dist/_redirects` 的迁移规则符合新配置、首页维度卡数量与配置一致（若动了机器模板另跑 `npm run check:new-app`）。

## 移交
- 批量内容录入 → `content-model` / `content-category` / `content-application-case` / `content-resources`
- SEO 文案与关键词分工 → `seo-copy`
- 导航标签与顺序 → `nav-footer`
- 页面条目 / IA → `page-entry`
- 版式调整 → `layout-body` / `site-design`
- 校验失败 → `validate-fix`
- 文档同步 → `doc-sync`
- 部署 → `deploy-ops`
