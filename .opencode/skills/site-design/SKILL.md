---
name: site-design
description: "多 app 视觉改版与版式工作流：全宽流式容器、扁平型号 URL、全型号目录、四页并行 lane、布局修复协议。当用户说「改版 / 风格不对 / 两边空白 / 全宽 / 型号层级 / 产品目录 / 并行改页面 / 视觉走查」时使用；加页面条目用 page-entry，加新版式用 layout-body，单个 token/组件样式用 ui-component。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. **动手前先读目标 app 的 `tokens.css` / `global.css` 与对应 Body/组件**：视觉常量（颜色、字体、圆角、阴影、容器宽度、断点）的 owner 是当前 app 的样式文件，不得把另一个 app 的视觉常量当全站约束。
> 2. 这是结构性改版：先确认用户已选定方向与范围（哪些页面 / 是否并行），不再逐页重问。
> 3. 并行时严格按 lane 文件所有权施工；共享文件只在 Wave 0 由主代理写。
> 4. 每次写入后立即回读，确认 `<style>` 块数量、联合类型与路由分支完整。
> 5. 版式/CSS 修复走「修复协议」（见下）：修模式不修实例，全站扫双端全语言。

# 站点视觉与版式契约（按 app 落地）

## 目标与边界
- 负责全站宽度体系、页面版式原则与四页（Home / Products / Category / Model）的信息架构骨架。
- 负责型号 URL 扁平化与 `/products/` 全型号目录的页面契约（URL 形态决策在此；`detailPath` 的接线由 `layout-body` 执行）。
- **视觉令牌值由各 app 自有**：颜色、字体、圆角、阴影、容器宽度等以目标 app 的 `apps/<id>/src/styles/tokens.css` / `global.css` 与 `ui-component` 为准；industry 与 beauty 的视觉方向不同，不要把任一 app 的配色或形状写成跨 app 规则。
- 不负责内容字段（去 `content-*`），不负责页面条目新增（去 `page-entry`），不负责新版式（去 `layout-body`），不负责导航栏目（去 `nav-footer`），不负责令牌与组件 CSS 细则落地（去 `ui-component`）。

## 共享结构契约（页面级原则；组件实现细则归 `ui-component`）

- **全宽流式与底色节奏**：内容区使用 `.container`（宽度与 gutter 取当前 app 令牌）；背景色带挂在 `<section>` 上，不挂 `.container`。内页层次用「`PageHeader` → 正文 → 通栏色带（全局 `.band`）→ `CtaBand`」，侧栏/次要面板用 `.aside-panel`，靠当前 app 令牌表达层次。
- **组件样式复用**：断点（见 `docs/开发框架设计.md` §8.2）、网格 `@media` 合并规则、按钮 `.btn`、卡片 `.card`、表格 `.table-scroll` 三属性、可点/静态 chip 区分与图片 `aspect-ratio`/`object-fit`/四属性模式，全部按 `ui-component` 的不变量执行，本技能不另写第二套 CSS 规格。
- **状态显示统一**：列表、品类卡、型号页与对比表的状态统一用 `apps/<id>/src/components/catalog/StatusBadge.astro`（数据取 `model.status`、文案取当前 app 字典），不各写一套 badge；停售图片按 `ui-component` 图片模式（`grayscale(1)` + `opacity: 0.6`，实现值以当前组件 CSS 为准）。
- **询价入口边界（页面级 IA）**：正文各 section 不放「获取报价 / Request a quote」按钮——询价由页眉 CTA 与页尾 `CtaBand` 两处承接（型号页 ≤1024 固定底部 `.quote-bar` 属既有例外），避免同落点重复入口。

## IA 契约

- 型号页：`/products/<modelId>/`（中文 `/zh/products/<modelId>/`）；品类不再进 URL。
- 产品总览：`/products/` = 全型号目录（品类筛选 + 搜索）；品类页 `/products/<categoryId>/` 保留为对比入口。
- 面包屑可保留 Home › Products › 品类 › 型号；品类 crumb 链接仍有效。
- model id 与 category id 必须不相交；由 `validate-content` 校验。
- 旧路径 `/products/<category>/<model>/` 由 `packages/tooling/model-redirects.mjs` 在构建时生成 301，写入 `dist/_redirects`；不手工维护。

## 四页配方（当前实现参考）

> 各 app 均继承同一套信息架构，但 Body、视觉与部分交互已各自演化；以下是改版时的结构参考，**不是跨 app 不可变的像素规范**。动手前读目标 app 的对应 Body/tokens，用当前实现为准。

### Home
Hero（品牌/主张 + 事实列表）→ 品类网格（图上文下，`CategoryCard`）→ 按工况选型（`ConditionCard`：配图 + 维度名 + 覆盖型号数 + 档位数；入口可在标题右侧）→ `CtaBand`。Hero 的背景、纹理、字体与断点以当前 app 的 `HomeBody.astro` + tokens 为准。

### Products
`PageHeader` + 品类 pill（真实链接到品类页）+ 默认隐藏的搜索表单 + `aria-live` 计数 + 密集表：
列涵盖 Model（缩略图/名称/编码/品类）/ Key parameters（来自 `specs` 投影）/ Status / Details；具体列宽、搜索交互（是否多词 AND、清除按钮）与响应式行为以目标 app 的 `ProductsBody.astro` 为准。
所有行服务器渲染；JS 只做行过滤与计数；脚本用 `<script is:inline>`，不得进入全站共享 JS。
**分页边界（本节为唯一说明，其他技能只引用）**：`CATALOG_PAGE_SIZE`（`apps/<id>/src/data/site.ts`）+ 渐进加载是**产品总览专属**。品类页单类型号有限，卡片与列表视图都全量渲染、不分页，避免和 sticky 首列、tab 切换冲突。渐进加载只向前追加行，不用 `scrollIntoView` 配合隐藏大量行（文档缩短会让浏览器钳制 scrollY，再 smooth 回滚造成双重跳动）；显式「加载更多」按钮承担无障碍回退、IO 只作增强、不自动滚动。若其它场景确需分页，先把 `ProductsBody` 内联逻辑抽成带 `data-*` 契约的可复用模块，不复制粘贴内联 JS。

### Category
`PageHeader` → 选型首屏（selectionPoints）→ 型号区（卡片 ⇄ 列表切换，默认卡片、选择记 localStorage；列表即 `ComparisonTable` 参数对比表，首列 sticky，停产行降对比度；全量渲染）→ 采购信息 4-up → 按应用选型 band（反查 `getModelBacklinks`，工况 + 推荐型号 code）→ 品类说明（FeatureRow 左图右文，正文为不重复的品类综述）→ `CtaBand`。
型号数据与应用反查统一由 `render.ts` 的 category `bodyProps` 传入，Body 只排版不取数；内容区询价入口边界见上方共享结构契约。

### Model
`PageHeader`（`code name` 作 h1）+ 停产通知条 + 主图/关键参数 hero（图走 `ui-component` 图片模式，关键参数 `.mono`）+ 规格网格 + 尺寸/接口定义（如有）+ 相关分组 + `CtaBand` + ≤1024 固定询价条。

### 其余页面

应用/案例/指南/问答详情、栏目页、询价页与 404 的 Body 组件均已实现；以下只列版式结构，新增或调整版式去 `layout-body`。

- 详情页：全宽 `.container` + `DetailLayout`（正文 `minmax(0,1fr)` + 侧栏相关栏，≤1024 堆叠）；`PageHeader` 标题与正文同宽；型号链接用 `ModelLinkList`。不要无故压进窄容器造成大屏两侧空白。
- 栏目页（`SectionBody`）：顶线 + 指标；条目卡/列表按当前 app 的 `SectionBody` 约定；无装饰序号；纯文案页在目标 app 支持 `textOnly` 时使用该模式（beauty 已用），不套列表空态。
- 询价页：表单 + aside 侧栏按当前 app 实现；表单 JS / 字段名不得改。
- 404：大号 mono 代码 + 动作区。

## 并行 lane 与文件所有权

| Lane | 只允许修改 |
|---|---|
| A 首页 | `apps/<id>/src/components/pages/HomeBody.astro`、`apps/<id>/src/components/cards/CategoryCard.astro`、`apps/<id>/src/components/catalog/ConditionCard.astro` |
| B 产品总览 | `apps/<id>/src/components/pages/ProductsBody.astro`、复用 `apps/<id>/src/components/catalog/CatalogTable.astro` |
| C 品类 | `apps/<id>/src/components/pages/CategoryBody.astro`、`apps/<id>/src/components/catalog/ComparisonTable.astro`、`apps/<id>/src/components/catalog/PurchaseFacts.astro`、`apps/<id>/src/components/cards/ModelTile.astro` |
| D 型号 | `apps/<id>/src/components/pages/ModelBody.astro` |

**任何 lane 都不得改**：`apps/<id>/src/styles/*`、`apps/<id>/src/i18n/ui.ts`、`apps/<id>/src/components/layout/*`、`apps/<id>/src/components/seo/Breadcrumb.astro`、`apps/<id>/src/data/routes.ts`、`apps/<id>/src/lib/pages/` 下的 render/static/routes 文件、`apps/<id>/src/pages/**`（含 `[lang]/` 与 `[...section]/`）、`apps/<id>/src/lib/seo/` 下的 breadcrumb/lastmod 文件、`packages/tooling/*`、`packages/tests/*`、`apps/<id>/public/`、其他 lane 的文件。
此禁改仅限「四页并行改版」场景：lane 只做叶子组件、不动装配层。需要新 page kind 或改装配时，非并行转 `layout-body`；并行时缺文案/全局工具上报主代理在 Wave 0 文件里补。

## 修复协议（查 bug / 改 bug 必读）

反复返工的教训来自「只修被标记的那一处」。任何版式 / CSS 修复按此执行：

1. **先定性**：空带 = 多层边距叠加；双细线 = 外层与首块都画线；错位 = order/列宽；文案语言 = locale 链路。
2. **修模式，不修实例**：同类模式全扫——`npm run build` 后跑 `docs/上手指南.md` §8 的布局体检（桌面 1600 与移动 390 两档，含各语言页面，不排除页面类）。
3. **全语言 + 双端 + 视觉抽查**：`LOCALES` × 桌面 1600 + 移动 390 组合都过；对被修页面截图确认，不能只凭构建绿灯宣布完成。
4. **知识回写**：组件级通用坑写入 `ui-component` 的不变量；页面级/流程级坑补到下方清单（不两边各写一份）。

### 踩坑清单（页面与流程级；组件 CSS 通用细则见 `ui-component`）

- **间距与双细线**：定位重叠边距与重复 1px 边线来源（如 `.page-header + .section`、`.band` 顶线）；具体收紧值与首块去线规则按 `global.css` 和 `ui-component` 执行。**无页头页面（404）不在 `.page-header` 相邻选择器覆盖内，必须单独处理**（NotFoundBody 已覆写）。
- **反向布局用显式网格列**：reverse 布局用显式 `grid-column` + 列宽互换（FeatureRow 模式），不靠 `order` 在不对称 grid 下换位。
- **dev 尾斜杠与 404 路由**：dev 无尾斜杠拦截由 `apps/<id>/astro.config.mjs` 的 `devTrailingSlash` 与 `trailingSlash: 'ignore'` 处理（原因见 `docs/开发框架设计.md` §8.3），不要往 middleware.ts 塞逻辑；Vite 内部以 `/@` 开头自请求带斜杠的日志噪音在集成层归正；根 404 按路径前缀推断语言。
- **体检口径**：桌面按设计隐藏的元素（型号页询价条）`offsetParent` 为 null 不算异常；假溢出用 `clientWidth` 口径比较；首页 hero 顶距与透明页眉描边按钮属设计豁免。
- **同落点 CTA 不靠统一文案解决**：同一视口多个同落点询价按钮应移除重复入口或真实降权改落点/语义；`check-layout` 不检测视觉权重，必须截图抽查。

## 验证

- **布局体检硬门（版式/CSS 改动必跑）**：`npm run build` 后按 `docs/上手指南.md` §8 跑桌面/移动两档布局体检；检测项与阈值见 `packages/tooling/check-layout.mjs`，退出码非 0 先修再交。
- `npm run test`、`npm run validate`、`npm run check` 通过；开发态看当前 app 断点下 en + zh 四页（无横向溢出）。
- 产物契约：旧型号 URL 不在 HTML；sitemap、canonical / og:url / Product JSON-LD / BreadcrumbList 末项均为扁平路径；hreflang 与 `x-default` 正常。
- 目录交互：无 JS 全行可见 + pill 可跳；有 JS 筛选/搜索/计数/空态/`?category=` 正常；加载更多可键盘触发且不自动滚动（品类页不分页）。
- 组件级契约（触控目标、表格聚焦、图片四属性与模式、按钮/chip 样式）按 `ui-component` 检查；CSS/JS 产物体积跑 `npm run check:budget -- --strict`（阈值 owner 为 `packages/tooling/check-budget.mjs`）。

## 常见失败
- 把背景色挂进 `.container`：色带被容器截断，不是通栏。
- 把某个 app 的配色、圆角、阴影或衬线设置当全站规则：先读目标 app 的 `tokens.css`。
- 给组件新写圆角或阴影而不使用/定义 token：先改 `tokens.css` 再消费。
- 目录页按品类拆不同参数列：不同品类 `specs` 参数不同，列会错位。
- 搜索表单在无 JS 时可见但不可用：必须默认 `hidden`，由脚本显示。
- 改 `detailPath.model` 只改签名不改所有调用点：类型检查失败；漏生成 zh 旧路径 301 会让中文旧链接 404。

## 移交
- 页面条目新增：`page-entry`。
- 新版式/页面结构：`layout-body`。
- 单个 token/组件样式：`ui-component`。
- 导航栏目：`nav-footer`。
- SEO 文案：`seo-copy`。
- 型号/品类内容：`content-model` / `content-category`。
- 校验/构建失败：`validate-fix`。
- 文档同步：`doc-sync`。
