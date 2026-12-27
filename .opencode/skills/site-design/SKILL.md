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
- **视觉令牌值由各 app 自有**：颜色、字体、圆角、阴影、容器宽度等以目标 app 的 `apps/<id>/src/styles/tokens.css` / `global.css` 与 `ui-component` 为准；industry 与 beauty 的视觉方向本来就不同，不要把任一 app 的配色或形状契约写成跨 app 规则。
- 不负责内容字段（去 `content-*`），不负责页面条目新增（去 `page-entry`），不负责新版式（去 `layout-body`），不负责导航栏目（去 `nav-footer`），不负责令牌落地（去 `ui-component`）。

## 共享结构契约（实现值以目标 app 的 tokens / global / 现有组件为准）

- **全宽流式**：内容区使用 `.container`（宽度与 gutter 取当前 app 令牌）；背景色带挂在 `<section>` 上，不挂 `.container`，避免色带被容器截断。
- **底色节奏**：内页使用「`PageHeader` → 正文 → 通栏色带（全局 `.band`）→ `CtaBand`」的层次；侧栏/次要面板用 `.aside-panel`。层次靠当前 app 的令牌（底色差、细线、阴影等）表达，改版前先看 `global.css` 里已有模式。
- **网格**：不新增断点（断点表见 `docs/开发框架设计.md` §8.2，落地归 `ui-component`）；卡片/规格网格优先用 `repeat(auto-fit|auto-fill, minmax(min(100%, Npx), 1fr))`；同一断点在组件内只开一个 `@media` 块，新规则并入既有块（置于 base 规则之后）。
- **字体与形状**：字号、行高、字距、是否衬线、圆角与阴影全部消费当前 app 的令牌（见 `ui-component`）；型号编码一律 `.mono`；小标签遵循 app 现有排版约定。
- **表格**：沿用 app 的 `.data-table` / `.spec-table` 模式（数字 `tabular-nums`）；外层必须 `.table-scroll`（`tabindex="0"` + `role="region"` + `aria-label`）。
- **按钮**：只用全局 `.btn` 变体；每个视口区域一个填充主按钮。
- **状态显示统一**：在售/停产状态在列表页、品类卡、型号页与对比表中保持一致——统一用 `catalog/StatusBadge.astro`（文案取当前 app 字典），数据一律来自 `model.status`；不要在各页面各写一套 badge。停售图片统一降饱和/降透明度（以当前 app 现有 `grayscale` 处理为准）。
- **chip 可点性要可辨**：可点 chip（如应用 band 的型号 chip）用主行动色实心按钮，静态 chip（如认证）用中性描边；不能让两者长得一样，也不能只靠轻微字色差异区分。
- **询价入口唯一**：内容区（正文各 section）禁止出现「获取报价 / Request a quote」按钮——询价只由页眉 CTA 与页尾 `CtaBand` 两处承接（型号页 ≤1024 的固定底部 `.quote-bar` 是全屏 sticky 入口，属既有例外）。在内容区另放询价按钮会造成同落点重复、用户二次判断。
- **图片统一模式**：图片位统一 `aspect-ratio: 1.618` + `object-fit: cover` + `<img width height alt loading>`；具体写法与例外见 `ui-component`。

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
**分页边界**：`CATALOG_PAGE_SIZE`（`apps/<id>/src/data/site.ts`）+ 渐进加载（SSR 预置 hidden / 加载更多按钮 / IO 增强）是**产品总览专属**，仅用于型号总量大的全目录。品类页单类型号数量有限，卡片与列表两种视图都全量渲染，**不分页、不加加载更多**——小列表做分批是过度设计，还会和列表视图的 sticky 首列、tab 切换冲突。若将来某场景确需分页，先把 `ProductsBody` 内联的加载逻辑抽成可复用模块（带 `data-*` 契约），不要复制粘贴现有那段内联 JS。

### Category
`PageHeader` → 选型首屏（selectionPoints）→ 型号区（卡片 ⇄ 列表切换，默认卡片、选择记 localStorage；列表即 `ComparisonTable` 参数对比表，首列 sticky，停产行降对比度；列表全量渲染，不分页）→ 采购信息 4-up → 按应用选型 band（反查 `getModelBacklinks`，工况 + 推荐型号 code）→ 品类说明（FeatureRow 左图右文，正文为不重复的品类综述）→ `CtaBand`。
**内容区禁止放「获取报价」按钮**——询价只在页眉 CTA 与 `CtaBand` 两处。型号数据与应用反查统一由 `render.ts` 的 category `bodyProps` 传入，Body 只排版不取数。

### Model
`PageHeader`（`code name` 作 h1）+ 停产通知条 + 主图/关键参数 hero（图走 `ui-component` 图片统一模式，关键参数 `.mono`）+ 规格网格 + 尺寸/接口定义（如有）+ 相关分组 + `CtaBand` + ≤1024 固定询价条。

### 其余页面

应用/案例/指南/问答详情、栏目页、询价页与 404 的 Body 组件均已实现；以下只列版式结构，新增或调整版式去 `layout-body`。

- 详情页：全宽 `.container` + `DetailLayout`（正文 `minmax(0,1fr)` + 侧栏相关栏，≤1024 堆叠）；`PageHeader` 标题与正文同宽；型号链接用 `ModelLinkList`。不要把详情页正文无故压进窄容器，造成大屏两侧空白。
- 栏目页（`SectionBody`）：顶线 + 指标；条目卡/列表按当前 app 的 `SectionBody` 约定；无装饰序号；纯文案页在目标 app 的 `SectionBody` 支持 `textOnly` 时使用该模式（beauty 已用此模式），不套列表空态。
- 询价页：表单 + aside 侧栏的结构按当前 app 实现；表单 JS / 字段名不得改。
- 404：大号 mono 代码 + 动作区。

## 并行 lane 与文件所有权

| Lane | 只允许修改 |
|---|---|
| A 首页 | `apps/<id>/src/components/pages/HomeBody.astro`、`cards/CategoryCard.astro`、`catalog/ConditionCard.astro` |
| B 产品总览 | `apps/<id>/src/components/pages/ProductsBody.astro`、复用 `catalog/CatalogTable.astro` |
| C 品类 | `apps/<id>/src/components/pages/CategoryBody.astro`、`catalog/ComparisonTable.astro`、`catalog/PurchaseFacts.astro`、`cards/ModelTile.astro` |
| D 型号 | `apps/<id>/src/components/pages/ModelBody.astro` |


**任何 lane 都不得改**：`apps/<id>/src/styles/*`、`apps/<id>/src/i18n/ui.ts`、`components/layout/*`、`components/seo/Breadcrumb.astro`、`data/routes.ts`、`lib/pages/{render,static,routes}.ts`、`pages/**`（含 `[lang]/` 镜像与 `[...section]/`）、`lib/seo/{breadcrumb,lastmod}.ts`、`packages/tooling/*`、`packages/tests/*`、`apps/<id>/public/`、其他 lane 的文件。
此禁改仅限「四页并行改版」场景：lane 只做叶子组件、不动装配层。四页需要新的 page kind 或改动装配时，转 `layout-body`（非并行场景）；并行时缺文案/全局工具上报主代理，由主代理在 Wave 0 文件中补。

## 修复协议（查 bug / 改 bug 必读）

反复返工的教训都来自「只修被标记的那一处」。任何版式 / CSS 修复按此执行：

1. **先定性**：空带 = 多层边距叠加；双细线 = 页头下边线 + 首块自带分隔线；错位 = order/列宽；文案语言 = locale 链路。
2. **修模式，不修实例**：同类模式全扫——`npm run build` 后 `npm run check:layout -- 1600` 与 `npm run check:layout -- 390`（dist 全扫，含各语言 404，绝不排除任何页面类）。
3. **全语言 + 双端**：`LOCALES` × 桌面 1600 + 移动 390，各组合都要过；视觉断点按当前 app tokens。
4. **改完必须视觉抽查**：对被修页面截图确认，不能只凭构建绿灯宣布完成。
5. **知识回写**：新坑追加进下方踩坑清单与 ui-component 的「常见失败」。

### 踩坑清单（每条都真实复发过）

- **空带 = 多层边距叠加**：页头下内边距 + `.section` 上边距 + 首块自带 padding/分隔线会叠加。系统解法：`.page-header + .section` 收紧间距 + 首个 `.section-title` / `.notice` 去顶线；**无页头页面（404）不在覆盖内必须单独收紧**（NotFoundBody 已覆写 `.section`）。
- **双细线夹空白像渲染残留**：相邻两条 1px 线之间只要有空白就会被当成 bug——外层容器画一条线时，内层元素不再画；只靠间距与内容区分。已复发：`.band` 顶线 + 内部 `SectionTitle` 顶线；深色页头横铺层顶线 + 内部要点顶线。
- **`order` 在不对称 grid 列下错位**：reverse 布局用显式 `grid-column` + 列宽互换（FeatureRow 模式），不用 order。
- **astro dev 无尾斜杠拦截在中间件与自定义 404 之前**：合法页 404、未知页弹品牌提示页，middleware/connect 都拦不到——由 `astro.config.mjs` 的 `devTrailingSlash` 集成（connect 栈 unshift）+ `trailingSlash: 'ignore'` 处理；**不要再往 middleware.ts 塞这类逻辑**。
- **Vite 内部自请求带尾斜杠会刷 [404] 日志噪音**：集成里对 `/@` 开头且带斜杠的路径做「去斜杠归正」即可消除。
- **astro dev 错误路由匹配不到带前缀 404**：未知 `/zh/` 路径回落英文 404——根 `404.astro` 按路径前缀动态推断语言已缓解。
- **体检脚本两类误报口径**：桌面按设计隐藏的元素（型号页询价条）`offsetParent` 为 null，不计异常；滚动条造成的假溢出必须用 `clientWidth` 口径比较；首页 hero 大顶距与透明页眉描边主按钮是设计使然，已豁免。
- **同落点 CTA 不是靠统一文案解决的**：同一视口出现多个同落点询价按钮时，改文案只是制造重复按钮；应移除重复入口或做真实降权并改变落点/语义。`check-layout` 不检测视觉权重，是否真改善必须截图抽查。
- **翻页不要 `scrollIntoView` + 隐藏大量行**：隐藏行会让文档缩短，浏览器钳制 scrollY，再 smooth 回滚形成双重跳动；目录分批改为向前追加（页面只增长），用显式「加载更多」按钮 + `aria-live` 状态，IntersectionObserver 只作增强，不自动滚动。

## 验证

- **布局体检硬门（版式/CSS 改动必跑）**：`npm run build` 后按 `docs/上手指南.md` §2.2 跑 `check:layout` 的 1600 / 390 两个视口；检测项与阈值见 `packages/tooling/check-layout.mjs`，退出码非 0 先修再交。
- `npm run test`、`npm run validate`、`npm run check`、`npm run build`。
- 开发态看当前 app 的断点（桌面/平板/移动），en + zh 四页；`scrollWidth === clientWidth`。
- 产物：旧型号 URL 不在 HTML；sitemap 只有扁平型号 URL；canonical / og:url / Product JSON-LD / BreadcrumbList 末项为扁平路径；全部语言 + `x-default` 的 hreflang 仍在。
- 目录页：无 JS 全行可见 + pill 可跳；有 JS 筛选/搜索/计数/空态/`?category=` 正常；加载更多按钮可键盘触发、焦点不丢、加载不自动滚动。
- 移动端：无横向溢出；目录表按当前 app 断点卡片化、对比表有「左右滑动」提示；按钮/筛选 pill/输入框/型号 chip/页眉 logo/语言切换/卡片入口链接/表格内链接/页脚栏目链接 ≥44px。
- CSS/JS 产物体积按 `npm run check:budget -- --strict`（阈值 owner 为 `packages/tooling/check-budget.mjs`，不在技能写死数字）。
- 表格滚动区可键盘聚焦；图片四属性齐全；全站唯一 h1。

## 常见失败
- 把背景色挂进 `.container`：色带被容器截断，不是通栏。
- 把某个 app 的配色、圆角、阴影或衬线设置当全站规则：另一个 app 的视觉方向本来不同，先读目标 app 的 tokens。
- 给组件新写圆角或阴影而不使用/定义 token：先改 `tokens.css` 再消费。
- 目录页按品类拆不同参数列：不同品类 `specs` 参数不同，列会错位。
- 搜索表单在无 JS 时可见但不可用：必须默认 `hidden`，由脚本显示。
- 改 `detailPath.model` 只改签名不改所有调用点：类型检查失败。
- 忘记生成 zh 301：中文旧链接 404。

## 移交
- 页面条目新增：`page-entry`。
- 新版式/页面结构：`layout-body`。
- 单个 token/组件样式：`ui-component`。
- 导航栏目：`nav-footer`。
- SEO 文案：`seo-copy`。
- 型号/品类内容：`content-model` / `content-category`。
- 校验/构建失败：`validate-fix`。
- 文档同步：`doc-sync`。
