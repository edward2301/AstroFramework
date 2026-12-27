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
- 负责区分"静态版式"（条目驱动）与"内容详情版式"（集合驱动）。
- 不负责内容录入（去对应 `content-*`），不负责纯视觉调整（去 `ui-component`）。

## 事实源
- 页面契约：`apps/<id>/src/data/pages/schema.ts` 的 `PageDef` 联合（`contract.ts` 仅转发类型并提供 `crumbLabel()`）。
- 静态装配：`apps/<id>/src/lib/pages/static.ts` 的 `switch (def.layout)` 与 `apps/<id>/src/lib/pages/sectionSources.ts`。
- 详情装配：`apps/<id>/src/lib/pages/render.ts` 的 `loadPage` 分发；`PageInput`、`BodyKey`、`RenderedPage` 定义在 `apps/<id>/src/lib/pages/page-types.ts`，经 `page-assembly-shared.ts` 聚合、由 `render.ts` re-export。
- 路由：每个版式一个路由文件 `apps/<id>/src/pages/<路径>/index.astro`，非默认语言在 `apps/<id>/src/pages/[lang]/` 下镜像一份；`getStaticPaths` 的路由清单来自 `apps/<id>/src/lib/pages/routes.ts`（不在页面文件里手写路径）。
- 路径：`apps/<id>/src/data/routes.ts` 的 `detailPath`（本技能负责接线；URL 形态决策归 site-design）。
- 样式：`apps/<id>/src/styles/tokens.css`、`global.css`；共享组件在 `apps/<id>/src/components/{layout,cards,catalog,pages}/`。

## 步骤
1. 先证明现有版式（`PageDef`）无法复用；列出复用方案与新版的差异，给 2–3 个选项等确认。
2. 判断属于哪条路径：
   - **静态版式**：数据来自页面条目，`PageInput` 仍是 `{ kind: 'static' }`。
   - **内容详情版式**：数据来自集合，需要新的 `PageInput` kind 与路由枚举。
3. 新建 `XBody.astro`：props 从 `RenderedPage` 的对应变体派生；组件只渲染，不 `getCollection`，不写 SEO。
4. 复用 `PageHeader`（放 `.section` 之外，全站唯一 h1）、`SectionTitle`、`CtaBand`、`FeatureRow` 与 `components/catalog/` 的数据表；不要另造新套 hero 或按钮。
5. 静态版式接线：
   - `apps/<id>/src/data/pages/schema.ts`：在 `pageSchema` 判别联合加新 layout 分支（`PageDef` 由此派生）；
   - `static.ts` 的 `switch (def.layout)` 加 `case`，返回 `body: '<key>'` 与 `bodyProps`；
   - `page-types.ts` 的 `BodyKey` 与 `RenderedPage` 加变体；
   - `lib/pages/routes.ts` 的 `pageRoutes(layout)` 联合加入新 layout；
   - 新建 `apps/<id>/src/pages/<路径>/index.astro` 与 `apps/<id>/src/pages/[lang]/<路径>/index.astro` 两个薄文件（静态页路由清单走 `pageRoutes('<layout>')`），各自 `loadPage` 后只渲染本版式 Body；
   - 新建 entry 并在 `apps/<id>/src/data/pages/index.ts` 注册（见 `page-entry`）。
6. 详情版式接线：
   - `page-types.ts` 的 `PageInput` 加 kind；
   - `lib/pages/routes.ts` 加集合路由函数（按 `LOCALES` 产出全语言路由），再在 `apps/<id>/src/pages/<路径>/[id].astro` 与 `apps/<id>/src/pages/[lang]/` 镜像里取用；
   - `apps/<id>/src/data/routes.ts` 的 `detailPath` 加路径；
   - `apps/<id>/src/lib/content/` 加取数函数；
   - `render.ts` 的 `loadPage` 加分发 case，并在 `catalog-assembly.ts` / `editorial-assembly.ts` 加装配函数（取数、面包屑、schema、`bodyProps`）；
   - `page-types.ts` 的 `BodyKey`/`RenderedPage` 加变体，并在对应路由文件里加 Body 分支。详情版式不需要 entry；若要栏目入口页，另按 `page-entry` 建。
7. 所有 `<img>` 补 `width`、`height`、`alt`、`loading`；主图按现有约定决定 eager/lazy。
8. 全宽契约：内容用 `.container`（宽度取当前 app 的 `--container` 令牌）；详情页也用 `.container`（**不用 `container-narrow`**）+ `DetailLayout`（正文 `minmax(0,1fr)` 吃满剩余宽度 + 侧栏，`DetailLayout.astro` 的侧栏宽度以当前 app 实现为准），`PageHeader` 不带 `width="narrow"`——与 `site-design` 详情页契约一致，禁止压进窄容器。具体数值以 `ui-component` / 当前 app 令牌为准；不要新增既有宽度之外的变体。
9. 产品目录类页面用 `catalog/CatalogTable.astro` 的密集表；筛选脚本必须 `<script is:inline>`，只在本页生效。
10. 跑 `npm run check` 与 `npm run build`；对比构建前后 CSS 体积。

## 不变量
- 两条路径的触点缺一不可：漏一个通常表现为页面不渲染、类型报错或路由 404。
- `contract.ts` 只放契约类型转发与 `crumbLabel()`，不放页面文案；`PageDef` 的唯一 owner 是 `schema.ts`。
- Body 不直接取数；所有数据由 `static.ts` / `render.ts` 装配。
- 每个页面文件只 import 它自己渲染的 Body（经 `PageShell` 包装）：Astro 把页面模块 import 到的组件样式打进该页 CSS，一个文件 import 多个 Body 会让那些样式进该页产物（拆分路由前全站每页都带公共 CSS 合集）。404 继续独立路由。
- 新详情路由必须在 `LOCALES` 的每种语言下都产出，否则 `check-links` 的语言配对会失败。
- 型号页 URL 已是 `/products/<modelId>/`；品类页 `/products/<categoryId>/` 与之同层，model id 不得等于 category id。
- 不新增依赖；图片继续走 `apps/<id>/public/` 原样复制，不做构建期图片处理。
- 常见失败：
  - 新增了 `PageDef` 但没加 `static.ts` 的 `case`：页面生成但 body 为空/类型不匹配。
  - 新增了 `BodyKey` 但没加路由文件的 Body 分支：页面白屏或 404。
  - 新增详情路由但 `routes.ts` 没加枚举：构建没有该路由（各语言都缺）。
  - 只加了 `apps/<id>/src/pages/...` 而漏了 `apps/<id>/src/pages/[lang]/...` 镜像：非默认语言页 404，`check-links` 语言配对失败。
  - 把 `NotFoundBody` 或低频版式接进同一路由文件：该页 CSS 体积上涨。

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
Body 骨架不变量：PageHeader 在 `.section` 外（内部自带 container）；按钮只用全局 `.btn` 变体；
表格套 `.table-scroll`；页尾按需接 `CtaBand`（Quote 页不加）。
接线清单（逐条打勾）：
```text
[ ] schema.ts：pageSchema 加 layout 分支（PageDef 由此派生）
[ ] static.ts 或 render.ts + assembly：装配分支
[ ] page-types.ts：BodyKey + RenderedPage 变体（PageInput 视需要）
[ ] routes.ts：静态 pageRoutes(layout) 联合或详情路由函数
[ ] 路由文件：apps/<id>/src/pages/<路径>/index.astro 与 apps/<id>/src/pages/[lang]/<路径>/index.astro 各自只 import 本 Body
[ ] 静态版式：entry + index.ts 注册
[ ] 详情版式：PageInput + getStaticPaths + detailPath + 取数函数
[ ] <img> 四属性
[ ] 构建后 CSS 体积对比
```


## 验证
- `npm run check`：联合类型与 props 无错误。
- `npm run build`：内容体检、链接检查、语言配对、样式完整性（`check-css-scope`，构建期自动跑）通过。
- `npm run check:css`：单独复核样式完整性（拆版式 / 动 Body import 后必跑）。
- 开发态查看新版式的 en/zh 页面与移动端。
- 对比 `dist/_astro/*.css` 体积；若明显上涨，评估是否拆分路由。
- 写后回读所有触点文件，确认没有漏分支或重复定义。

## 移交
- 只加静态页/栏目：`page-entry`。
- 只调视觉/组件样式：`ui-component`。
- 内容数据：对应 `content-*`。
- 校验/构建报错：`validate-fix`。
