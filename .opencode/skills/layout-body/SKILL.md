---
name: layout-body
description: "新增页面版式、Body 组件或调整页面结构。当用户说「新版式 / 加 Body / 改页面结构 / 带筛选的列表页 / layout」时使用；只调颜色间距用 ui-component，只加静态页用 page-entry，只改导航用 nav-footer。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 这是结构改动：先给 2–3 个方案与影响面，等用户确认后再写。
> 2. 只做被确认的方案，不顺手改设计系统或其他页面。

# 版式与 Body 组件

## 目标与边界
- 负责新增**四页（Home/Products/Category/Model）之外**的 `apps/<id>/src/components/pages/*Body.astro`，并把它接入页面装配链路（四页版式归 `site-design`）。
- 负责区分「静态版式」（条目驱动）与「内容详情版式」（集合驱动）。
- 不负责内容录入（去 `content-*`），不负责纯视觉调整（去 `ui-component`）。

## 事实源
- 页面契约：`apps/<id>/src/data/pages/schema.ts` 的 `PageDef` 联合（`contract.ts` 仅转发类型并提供 `crumbLabel()`）。
- 静态装配：`apps/<id>/src/lib/pages/static.ts` 的 `switch (def.layout)` 与 `apps/<id>/src/lib/pages/sectionSources.ts`。
- 详情装配：`apps/<id>/src/lib/pages/render.ts` 的 `loadPage` 分发；`PageInput`、`BodyKey`、`RenderedPage` 在 `apps/<id>/src/lib/pages/page-types.ts`（经 `page-assembly-shared.ts` 聚合、`render.ts` re-export）。
- 路由：`apps/<id>/src/pages/<路径>/index.astro` 与非默认语言 `apps/<id>/src/pages/[lang]/` 镜像；路由清单来自 `apps/<id>/src/lib/pages/routes.ts`（不在页面文件手写路径）。
- 路径：`apps/<id>/src/data/routes.ts` 的 `detailPath`（本技能接线；URL 形态决策归 `site-design`）。
- 组件模式与样式契约：令牌/全局类在 `apps/<id>/src/styles/tokens.css` 与 `global.css`（组件细则归 `ui-component`；页面 IA 与全宽契约归 `site-design`、设计 §8.2）。

## 步骤
1. 先证明现有版式（`PageDef`）无法复用；列出复用方案与新版的差异，给 2–3 个选项等确认。
2. 判断路径：**静态版式**数据来自页面条目（`PageInput` 为 `{ kind: 'static' }`）；**内容详情版式**数据来自集合（需新 `PageInput` kind 与集合路由）。
3. 新建 `XBody.astro`：props 从 `RenderedPage` 对应变体派生；组件只渲染、不 `getCollection`、不写 SEO，优先复用 `PageHeader` / `SectionTitle` / `CtaBand` / `FeatureRow` 与 `catalog/` 数据组件。
4. **静态版式接线**（5 个触点）：
   - `apps/<id>/src/data/pages/schema.ts`：`pageSchema` 判别联合加 layout 分支；
   - `apps/<id>/src/lib/pages/static.ts`：`switch (def.layout)` 加 `case` 返回 `body` 与 `bodyProps`；
   - `apps/<id>/src/lib/pages/page-types.ts`：`BodyKey` 与 `RenderedPage` 加变体；
   - `apps/<id>/src/lib/pages/routes.ts`：`pageRoutes(layout)` 联合加新 layout；
   - 新建 `apps/<id>/src/pages/<路径>/index.astro` 与 `apps/<id>/src/pages/[lang]/` 下对应薄文件（走 `pageRoutes('<layout>')`，各自只 import 本版式 Body），并按 `page-entry` 新建 entry 注册进 `apps/<id>/src/data/pages/index.ts`。
5. **详情版式接线**（6 个触点）：
   - `apps/<id>/src/lib/pages/page-types.ts`：`PageInput` 加 kind 并加 `BodyKey`/`RenderedPage` 变体；
   - `apps/<id>/src/lib/pages/routes.ts` 加集合路由函数（按 `LOCALES` 产出全语言路由），在 `apps/<id>/src/pages/` 下对应 `[id].astro` 与 `[lang]` 镜像取用；
   - `apps/<id>/src/data/routes.ts`：`detailPath` 加路径；
   - `apps/<id>/src/lib/content/` 加取数函数；
   - `apps/<id>/src/lib/pages/render.ts` 的 `loadPage` 加 case，并在 `catalog-assembly.ts` 或 `editorial-assembly.ts` 加装配函数（取数、面包屑、schema、`bodyProps`）；
   - 对应路由文件加 Body 分支。详情版式不需要 entry；若要栏目入口页，另按 `page-entry` 建。
6. 样式与图片直接按 `ui-component` / `site-design` 既有契约：图片四属性与比例模式见 `ui-component`，全宽 `.container` + `DetailLayout` 详情契约见 `site-design`（详情页不压进窄容器）；产品目录密集表复用 `catalog/CatalogTable.astro`，筛选脚本 `<script is:inline>` 只在本页生效。
7. 跑 `npm run check` 与 `npm run build` 并对比 CSS 体积（详见下方验证）。

## 不变量
- 触点缺一不可：漏一个通常表现为页面不渲染、类型报错或路由 404（尤其 `[lang]` 镜像漏建会导致非默认语言 404 与语言配对失败）。
- `contract.ts` 只放契约类型转发与 `crumbLabel()`，不放页面文案；`PageDef` 的唯一 owner 是 `schema.ts`。
- Body 不直接取数；所有数据由 `static.ts` / `render.ts` 装配。
- 每个页面文件只 import 它自己渲染的 Body（经 `PageShell`）：Astro 把 import 到的组件样式打进该页 CSS，同文件 import 多个 Body 会让低频版式/404 样式进所有引用页。404 保持独立路由。
- 新详情路由必须在 `LOCALES` 每种语言下产出，否则 `check-links` 语言配对失败。
- 型号页 URL 为 `/products/<modelId>/`，与品类页 `/products/<categoryId>/` 同层，model id 不得等于 category id。
- 不新增依赖；图片在 `apps/<id>/public/` 原样复制，不做构建期处理。
- 常见失败：
  - 加了 `PageDef` 没加 `static.ts` 的 `case`：body 为空或类型不匹配；
  - 加了 `BodyKey` 没加路由文件的 Body 分支：页面白屏/404；
  - `routes.ts` 没加路由枚举或漏 `[lang]` 镜像：对应语言路由缺失/404。

## 模板
Body props 骨架：
```astro
---
import PageHeader from '../layout/PageHeader.astro';
import type { RenderedPage } from '../../lib/pages/render';

type Page = Extract<RenderedPage, { body: 'newBody' }>;
const { locale, crumbs, heading } = Astro.props as Page['bodyProps'];
---

<PageHeader locale={locale} crumbs={crumbs} title={heading} />
<section class="section">
  <div class="container">
    <!-- 只渲染传入的数据，不在这里 getCollection -->
  </div>
</section>
```
落盘前按「步骤 4 或 5」逐触点打勾核对，确认：`[lang]` 镜像齐、每个路由只 import 本 Body、静态版式已注册 entry（详情版式已配 `PageInput`/`detailPath`/取数）、图片四属性齐、CSS 体积已对比。

## 验证
- `npm run check` 与 `npm run build`：类型、语言配对、内链与样式完整性检查通过。
- `npm run check:css`：单独复核样式完整性（拆版式 / 动 Body import 后必跑）。
- 开发态查看新版式的 en/zh 页面与移动端；对比 `dist/_astro/*.css` 体积，明显上涨则拆回独立路由。
- 写后回读所有触点文件，确认没有漏分支或重复定义。

## 移交
- 只加静态页/栏目：`page-entry`。
- 只调视觉/组件样式：`ui-component`。
- 内容数据：对应 `content-*`。
- 校验/构建报错：`validate-fix`。
