---
name: industrial-design
description: "全站视觉改版与产品线版式：全宽流式容器、德系工业极简、扁平型号 URL、全型号目录、四页并行 lane。当用户说「改版 / 风格不对 / 两边空白 / 全宽 / 型号层级 / 产品目录 / 并行改页面 / German industrial minimal」时使用；加页面条目用 page-entry，加新版式用 layout-body，单个 token/组件样式用 ui-component。"
---

> 工作协议：通用规则见 `.codebuddy/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 这是结构性改版：先确认用户已选定方向（全宽 / 扁平型号 / 德系极简 / 首轮四页），不再逐页重问。
> 2. 并行时严格按 lane 文件所有权施工；共享文件只在 Wave 0 由主代理写。
> 3. 每次写入后立即回读，确认 `<style>` 块数量、联合类型与路由分支完整。
> 4. 版式/CSS 修复走「修复协议」（见下）：修模式不修实例，全站扫双端双语言。

# 工业站视觉与版式契约

## 目标与边界
- 负责全站宽度体系、德系工业极简视觉、产品线四页（Home / Products / Category / Model）的版式。
- 负责型号 URL 扁平化与 `/products/` 全型号目录的页面契约（URL 形态决策在此；`detailPath` 的接线由 `layout-body` 执行）。
- 不负责内容字段（去 `content-*`），不负责页面条目新增（去 `page-entry`），不负责新版式（去 `layout-body`），不负责导航栏目（去 `nav-footer`），不负责令牌落地（去 `ui-component`）。

## 视觉方向契约（落地与令牌实现见 `ui-component`）

- **全宽流式**：全宽流式容器与 gutter 的具体数值以 `ui-component` 的令牌为准；背景色带挂在 `<section>` 上，内容用 `.container`。
- **直角**：`--radius-*` 全部 `0`；不再新增圆角组件。
- **无阴影**：`--shadow-*` 为 `none`；层级靠 1px 细线与底色差。
- **底色节奏**：内页用「PageHeader（全站统一石墨 `--color-ink`，与首页 hero 同一色系）→ 白正文 → 浅灰通栏色带（全局 `.band`，标出品类说明/相关型号等次要内容）→ 石墨 `CtaBand`」四层；侧栏/次要面板用全局 `.aside-panel`（`--color-subtle` 底 + 1px 细线）。底色差与细线并重，别只靠细线。主题色唯一来源是 `tokens.css` 的 `--color-ink`，不在内容 JSON 里另存色值。
- **颜色**：白 + 冷石墨（`--graphite-900 #0d1117` … `--graphite-600 #3a424b`）；蓝色只用于主按钮、链接、焦点；不再用铜色装饰。
- **字体**：大标题 `--fs-h1` 上限 4.5rem、`--lh-tight 1.05`、`--ls-tight -0.02em`；小标签 `--fs-xs` + `--ls-wide 0.1em` + 大写；型号编码一律 `.mono`。
- **网格**：不新增断点（断点表见 `docs/开发框架设计.md` §8.2，落地归 `ui-component`）；卡片/规格网格用 `repeat(auto-fit|auto-fill, minmax(min(100%, Npx), 1fr))`；同一断点在组件内只开一个 `@media` 块，新规则并入既有块（置于 base 规则之后）。
- **表格**：`.data-table` / `.spec-table` 更紧，数字 `tabular-nums`；外层必须 `.table-scroll`（`tabindex="0"` + `role="region"` + `aria-label`）。
- **按钮**：只用全局 `.btn` 变体；每个视口区域一个填充主按钮。
- **状态显示统一**：在售/停产在三个页面必须一致——统一用 `catalog/StatusBadge.astro`（绿点+在售、灰点+已停产，文案取 `dict.products.active` / `dict.category.discontinued`），数据一律来自 `model.status`。产品总览状态列、品类卡片编码旁、型号详情 hero 顶部都用它；详情页传 `large` 让状态一眼可见。不要在各页面各写一套 badge。停售图片统一 `filter: grayscale(1); opacity: 0.6`——总览缩略图、品类卡片图、对比表缩略图、详情 hero 图四处一致。
- **chip 可点性要可辨**：同一页面里可点的 chip（如应用 band 的型号 chip）用蓝色实心按钮（`--color-action` 底 + 白字），静态 chip（如认证 CE/RoHS）用 `--color-data` 灰描边；不能让两者长得一样，也不能只给可点 chip 换个蓝字/淡蓝边框（区分度不够）。
- **询价入口唯一**：内容区（正文各 section）禁止出现「获取报价 / Request a quote」按钮——询价只由页眉 CTA 与页尾 `CtaBand` 两处承接。在内容区另放询价按钮会造成同落点重复、用户二次判断；删除即可，不要靠改文案区分。**既有例外**：型号页 ≤1024 的固定底部询价条（`.quote-bar`）是全屏 sticky 入口、不是内容区按钮——桌面隐藏、小屏承接页眉 CTA 折叠后的询价需求，不要当作违规删除。

## IA 契约

- 型号页：`/products/<modelId>/`（中文 `/zh/products/<modelId>/`）；品类不再进 URL。
- 产品总览：`/products/` = 全型号目录（品类筛选 + 搜索）；品类页 `/products/<categoryId>/` 保留为对比入口。
- 面包屑可保留 Home › Products › 品类 › 型号；品类 crumb 链接仍有效。
- model id 与 category id 必须不相交；由 `validate-content` 校验。
- 旧路径 `/products/<category>/<model>/` 由 `packages/tooling/model-redirects.mjs` 在构建时生成 301，写入 `dist/_redirects`；不手工维护。

## 四页配方

### Home
纯石墨 hero（无渐变，8/4 栏，事实列表用实心方块标记 + 细线；英文 ≤480 标题 32–36px、导语 16px、按钮间距 8px、顶部 112–124px；中文 320–480 顶部 120px，481–512 平滑回到 124px；中文标题在逗号后固定换行）→ 品类网格（图上文下）→ 按工况选型（`ConditionCard`：1.618 配图 + 维度名 + 覆盖型号数 + 档位数，五个一排；标题右侧另有「查看应用方向」入口）→ `CtaBand`。

### Products
`PageHeader` + 品类 pill（真实链接到品类页）+ 默认隐藏的搜索表单 + `aria-live` 计数 + 密集表：
四列：Model（桌面 200px、≤1280 160px、卡片 120px 缩略图 + 名称 16px/600 + 编码辅助（名称含编码时隐藏）+ 品类）/ Key parameters（5 组 `k: v` 自适应成行）/ Status（在售绿点、非在售灰点）/ Details（80×44 触点，列内居中）；列宽 25/57/11/7%（≤1280 左列 340px、状态 168px、详情 112px），首屏 10 个型号（配置：`apps/<id>/src/data/site.ts` 的 `CATALOG_PAGE_SIZE`），滚动自动加载 + 显式「加载更多」按钮（IO 只作增强），超出首屏的行 SSR 预置 hidden（noscript 展开），≤768 参数单列。
所有行服务器渲染；JS 只做行过滤与计数；脚本用 `<script is:inline>`，不得进入全站共享 JS。

**分页边界**：`CATALOG_PAGE_SIZE` + 渐进加载（SSR 预置 hidden / 加载更多按钮 / IO 增强）是**产品总览专属**，仅用于型号总量大的全目录。品类页每类只有 2–7 个型号，卡片与列表两种视图都全量渲染，**不分页、不加加载更多**——小列表做分批是过度设计，还会和列表视图的 sticky 首列、tab 切换冲突。若将来某场景确需分页，先把 `ProductsBody` 内联的加载逻辑抽成可复用模块（带 `data-*` 契约），不要复制粘贴那 100 行 JS。

### Category
`PageHeader` → 选型首屏（selectionPoints 三步 + 反白方块标记，横铺三列；**不放封面大图**——占位图吃掉首屏且无信息量）→ 型号区（标题右侧标签切换：**卡片** ⇄ **列表**，默认卡片、选择记 localStorage；卡片网格 ≤1024 两列、桌面 `auto-fill 360px`、≤768 收紧间距，每张卡铺 5 项 featured specs（由 `specs` 投影）+ 认证 chip + 尺寸，「查看详情」链接放在标题行编码右侧（卡片本身不跳转、不占底部一行），**不显示序号/型号名/接口**（与编码或参数列重复）；列表即 `ComparisonTable` 参数对比表，首列 sticky（260px、≤1024 收窄到 220px）、缩略图 200px（≤1024 160px，与产品目录一致）、停产行降对比度；**列表全量渲染，不分页、不加载更多**（见 Products 配方「分页边界」）→ 采购信息 4-up → 按应用选型 band（反查 `getModelBacklinks`，工况 + 推荐型号 code，标题用 `dict.category.applicationBand`）→ 品类说明（FeatureRow 左图右文，用 `category.image` 铺满 band，正文为不重复的品类综述，不传 points）→ `CtaBand`。
**内容区禁止放「获取报价」按钮**——询价只在页眉 CTA 与 `CtaBand` 两处。型号数据（参数/cert/尺寸/接口）与应用反查统一由 `render.ts` 的 category `bodyProps` 传入，Body 只排版不取数。

### Model
`PageHeader`（`code name` 作 h1）+ 停产通知条 + 7/5 hero（图走 `ui-component` 的图片统一模式：`aspect-ratio:1.618` + `object-fit:cover`、上限 960px；关键参数 `.mono`）+ 规格 `auto-fit minmax(420px,1fr)` + 尺寸/接口定义网格 + 相关分组 + `CtaBand` + ≤1024 固定询价条。

### 其余页面（契约已落地）

应用/案例/指南/问答详情、栏目页、询价页与 404 的 Body 组件均已实现；以下只列版式契约，新增或调整版式去 `layout-body`。

- 详情页（应用/案例/指南/问答）：**全宽极限布局**——`.container`（1920px，不用 `container-narrow`）+ `DetailLayout`（正文 `minmax(0,1fr)` 吃满剩余宽度 + 320px sticky 相关栏）；`PageHeader` 不带 `width="narrow"`（标题与正文同宽）；型号链接用 `ModelLinkList`；≤1024 堆叠。**禁止把详情页正文压进 760px / 1280px 窄容器**——那会在 1920px 屏上留下每侧 400px+ 空白，是全站「两边空白」问题的源头。
- 栏目页（`SectionBody`）：顶线 + mono 数字指标；条目用 `auto-fill minmax(min(100%, 300px), 1fr)` 细线卡、**不加装饰序号**；侧栏上下细线，无底色。
- 询价页：表单 8/4 + 360px aside，`aside-card` 只留细线；表单 JS / 字段名不得改。
- 404：大号 mono 代码 + 细线动作区。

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
2. **修模式，不修实例**：同类模式全站扫——`npm run build` 后 `npm run check:layout 1600` 与 `npm run check:layout 390`（dist 全扫，含 /404/ 与 /zh/404/，绝不排除任何页面类）。
3. **双语言 + 双端**：zh/en × 桌面 1600 + 移动 390，四个组合都要过。
4. **改完必须视觉抽查**：对被修页面截图确认，不能只凭构建绿灯宣布完成。
5. **知识回写**：新坑追加进下方踩坑清单与 ui-component 的「常见失败」。

### 踩坑清单（每条都真实复发过）

- **空带 = 多层边距叠加**：页头 32px 下内边距 + `.section` 56–112px 上边距 + 首块自带 padding/分隔线，可叠到 80–130px。系统解法：`.page-header + .section`（space-5）+ 首个 `.section-title` / `.notice` 去顶线；**无页头页面（404）不在覆盖内必须单独收紧**（NotFoundBody 已覆写 `.section`）。
- **双细线夹空白像渲染残留**：相邻两条 1px 线之间只要有空白就会被当成 bug——首块不再画分隔线，页头下边线即分隔。已复发两处：① `.band` 自带顶线 + 内部 `SectionTitle` 顶线（全局 `.band > .container > .section-title` 去顶线）；② 深色页头横铺层顶线 + 内部三列要点各自顶线（`select-list li` 不画顶线）。原则：外层容器画一条线时，内层元素不再画；只靠间距与内容区分。
- **`order` 在不对称 grid 列下错位**：reverse 布局用显式 `grid-column` + 列宽互换（FeatureRow 模式），不用 order。
- **astro dev（7.4.13）无尾斜杠拦截在中间件与自定义 404 之前**：合法页 404、未知页弹品牌提示页，middleware/connect 都拦不到——由 astro.config 的 `devTrailingSlash` 集成（connect 栈 unshift）+ `trailingSlash: 'ignore'` 处理；**不要再往 middleware.ts 塞这类逻辑**。
- **Vite 内部自请求带尾斜杠会刷 [404] 日志噪音**：`/@id/__x00__astro:toolbar:internal/`（带斜杠）被 Astro 路由器当页面 404，但工具栏已通过无斜杠路径正常加载（浏览器侧全 200）。集成里对 `/@` 开头且带斜杠的路径做「去斜杠归正」即可消除。
- **astro dev 错误路由匹配不到带前缀 404**：未知 /zh/ 路径回落英文 404——根 404.astro 按路径前缀动态推断语言已缓解。
- **体检脚本两类误报口径**：桌面按设计隐藏的元素（型号页询价条）offsetParent 为 null，不计异常；滚动条 15px 假溢出必须用 `clientWidth` 口径比较；首页 hero 大顶距与透明页眉描边主按钮是设计使然，已豁免。
- **同落点 CTA 不是靠统一文案解决的**：首屏曾同时有页眉询价按钮、hero 询价按钮、页尾 CtaBand 三个 → `/quote/` 入口；把 hero 按钮文案从「获取选型建议」改成与页眉一致的「获取报价」只是制造两个一模一样的按钮，用户仍要二次判断。正解是遵守「每个视口区域只一个填充主按钮」：**删除 hero 内重复的询价按钮**，首屏只留「浏览产品」，询价由页眉 CTA（浮层态白描边降权）+ 页尾 CtaBand 承接。`check-layout` 不检测视觉权重，是否真改善必须用 CDP 测首屏 `a[href$="/quote/"]` 数量并截图抽查。
- **翻页不要 `scrollIntoView` + 隐藏大量行**：隐藏行会让文档缩短，浏览器钳制 scrollY，再 smooth 回滚形成双重跳动；目录分批改为向前追加（页面只增长），用显式「加载更多」按钮 + `aria-live` 状态，IntersectionObserver 只作增强，不自动滚动。
- **内容区不要放询价按钮**：品类页曾在采购信息下方放「获取报价」，与页眉 CTA、页尾 `CtaBand` 构成第三个 `/quote/` 入口；内容区只承载信息与选型，询价统一由页眉 + 页尾两处承接。

## 验证

- **布局体检硬门（版式/CSS 改动必跑）**：`npm run build` 后按 `docs/上手指南.md` §2.2 跑 `check:layout` 的 1600 / 390 两个视口；检测项与阈值见 `packages/tooling/check-layout.mjs`，退出码非 0 先修再交。
- `npm run test`、`npm run validate`、`npm run check`、`npm run build`。
- 开发态看 1920 / 1440 / 1024 / 768 / 390，en + zh 四页；`scrollWidth === clientWidth`。
- 产物：旧型号 URL 不在 HTML；sitemap 只有扁平型号 URL；canonical / og:url / Product JSON-LD / BreadcrumbList 末项为扁平路径；三条 hreflang 仍在。
- 目录页：无 JS 全行可见 + pill 可跳；有 JS 筛选/搜索/计数/空态/`?category=` 正常；加载更多按钮可键盘触发、焦点不丢、加载不自动滚动。
- 390px：无横向溢出；目录表 ≤768 卡片化、对比表在 ≤1024 有「左右滑动」提示；按钮/筛选 pill/输入框/型号 chip/页眉 logo/语言切换/卡片入口链接/表格内链接/页脚栏目链接 ≥44px。
- `dist/_astro/*.css` 总增量 ≤ +8 KB；`dist/_astro/*.js` 不因目录脚本增长。
- 表格滚动区可键盘聚焦；图片四属性齐全；全站唯一 h1。

## 常见失败
- 把背景色挂进 `.container`：色带被 1920 截断，不是通栏。
- 给 `.card` / `.btn` 新写圆角或阴影：违反直角/无阴影契约。
- 目录页按品类拆不同参数列：不同品类 `specs` 参数不同，列会错位。
- 搜索表单在无 JS 时可见但不可用：必须默认 `hidden`，由脚本显示。
- 改 `detailPath.model` 只改签名不改 16 处调用点：类型检查失败。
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
