---
name: ui-component
description: "修改设计令牌、共享组件、按钮与卡片样式。当用户说「调样式 / 按钮重复 / 设计变量 / 统一卡片 / design token / 移动端样式」时使用；版式重排用 layout-body，内容字段用 content-*，SEO 文案用 seo-copy。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# UI 组件与设计系统

## 目标与边界
- 负责 `apps/<id>/src/styles/tokens.css`、`global.css`、`apps/<id>/src/components/` 的视觉与共享组件。
- 负责按钮、卡片、列表、表格等展示层的复用与一致性。
- **先读目标 app 的样式**：视觉常量（颜色、字体、圆角、阴影、容器宽度、断点）的 owner 是当前 app 的 `tokens.css` / `global.css`；industry 与 beauty 的视觉方向不同，不要把另一个 app 的取值当全站约束。
- 不负责版式/路由结构（去 `layout-body`），不负责内容数据（去 `content-*`），不写 SEO 文案。

## 事实源
- 令牌：`apps/<id>/src/styles/tokens.css`（L0 primitives → L1 面/文字/边 → L2 动作/数据 → L3 排版 → L4 布局 → L5 形状/动效/z）。
- 全局：`apps/<id>/src/styles/global.css`（reset、排版、容器与 12 栏、`.section`、`.band`/`.aside-panel`、链接、`.btn` 变体、`.card/.badge/.chip`、`.data-table/.spec-table/.table-scroll`、`.table-hint`、`.field`、详情页复用片段 `.stack/.lede/.intro/.detail-meta/.aside-title/.points`、列表工具 `.grid-list/.chip-list`、目录文本 `.model-code/.model-name`、focus-visible、reduced-motion）。
- 共享组件：`apps/<id>/src/components/layout/`（PageHeader、SectionTitle、CtaBand、FeatureRow、DetailLayout、Header、Footer）。
- 卡片：`apps/<id>/src/components/cards/`（CategoryCard、ModelTile）。
- 目录/数据组件：`apps/<id>/src/components/catalog/`（CatalogTable、ComparisonTable、ConditionCard、StatusBadge、PurchaseFacts、ModelLinkList、ModelRelated、ModelSpecs、CategoryApplications）。
- 页面 Body：`apps/<id>/src/components/pages/*Body.astro`。
- 样式作用域警告：`apps/<id>/src/layouts/PageShell.astro` 顶部注释（路由按版式拆分，每页只带自己 Body 的样式）。

## 步骤
1. 判定改动层级：token → 共享组件 → 页面局部。优先改 token；只有确实没有对应 token 时才写局部值。
2. 先搜现有组件与类：按钮只有全局 `.btn` 一套（变体 `--primary/--secondary/--ghost/--on-dark`），表格用 `.data-table/.spec-table` + `.table-scroll`，能扩展就不新造。
3. 要合并重复按钮、相关链接块或卡片时，先列出所有调用点与差异，给方案等确认。
4. 一次只改一个值（颜色、间距、字号、断点分开改），让用户看效果后再继续。
5. 保持 props 向后兼容；新增可选 prop 优先，不重命名现有 prop。
6. 界面文案值进 `apps/<id>/content/dict/{common,domain}.json`（经 `apps/<id>/src/i18n/ui.ts` 的 `t(locale)` 读取），不写死在组件里；内容文案来自内容集合。
7. 所有 `<img>` 必须有 `width`、`height`、`alt`、`loading`；主图按现有约定用 eager/lazy。图片视觉统一走一套模式（见不变量「图片统一模式」），不要每个组件各写一套比例与填充。
8. 检查可访问性：PageHeader 是全站唯一 `<h1>`、标题层级不跳级、`focus-visible`、`aria-current`、表单 label、页脚栏标题用 `<p>` 避免标题跳级。
9. 断点沿用当前 app 的既有断点（见 `global.css` / `docs/开发框架设计.md` §8.2），不新增断点；卡片/规格网格优先用 `repeat(auto-fit|auto-fill, minmax(min(100%, Npx), 1fr))`。
10. 跑 `npm run check` 与 `npm run build`；对比构建前后 CSS 体积。

## 不变量
- 颜色、间距、字号一律用 token；组件不写死色值（深色带上的反白字等极少数例外除外）。主行动色（`--color-action` / `--color-link` / `--color-focus`）只用于主按钮填充、链接、焦点；`--color-data` 用于中性数据/静态 chip；具体色值由当前 app 的 `tokens.css` 定义，不在组件写死颜色名。
- 全宽契约：容器宽度、gutter 以当前 app 的 `--container` / `--container-narrow` / `--gutter` 令牌为准（不同 app 取值不同）；背景色带挂 `<section>`，不挂 `.container`。
- 形状/层级契约：圆角与阴影消费当前 app 的 `--radius-*` / `--shadow-*` 令牌（例如 industry 为直角无阴影、beauty 为柔和圆角轻阴影）；组件不写死圆角或阴影，也不要用另一 app 的取值判断违规。
- 移动端可点击目标（按钮 / 筛选 pill / 输入框 / 卡片入口链接 / 表格内链接）≥44px；会横滚的表格在 ≤1024 显示一行「左右滑动」提示。
- `SectionTitle` 在 ≤768 必须让标题与右侧入口分行：`.section-title` 用 `flex-wrap: wrap`，`.section-title-side` 覆盖为 `flex-shrink:1; flex-wrap:wrap; max-width:100%`。只给父级加 wrap 不够——side 默认 `flex-shrink:0` 会按 max-content 撑宽，多枚入口（如首页工况区的「查看应用方向 + 浏览产品」）仍会顶出容器（390px 真溢出过）。
- 同一断点一个块：每个组件 style 块内同一断点只开一个 `@media`，新规则并入既有块并置于对应 base 规则之后（media 不提升优先级，覆盖靠源顺序）；Footer 的 max-768 块保持在 min-width 块之后，768px 整点才维持两列。
- 型号编码用全局 `.mono`；表格表头小号大写 + `--ls-wide`。
- 按钮全站唯一：任何局部 `.btn-*`/`.cta-*`/`.header-cta`/`.cat-cta` 都是违规，一律迁到全局变体；每个视口区域只一个填充主按钮。
- **筛选状态切换按钮（toggle）**：复用全局 `.btn btn--sm btn--secondary`（与「加载更多」同套），配色用 `--color-action-soft` 底 + `--color-action` 字/边（语义 token，具体色值由当前 app 定义），与筛选 pill 的 `[aria-current]` 选中态同一视觉语言；hover 才反转成 `--color-action` 实底 + `--color-on-dark` 反白字。不要常驻实心主色底（那是主按钮专属），也不要新造局部 `.btn-*`。当前状态由按钮文案表达（如「在售状态：全部 / 仅在售 / 仅停售」），三态文案挂 `data-label-*`，JS 只切文本、不写死语言。
- PageHeader 是 full-bleed 带、放 `.section` 之外（内部自带 container），全站唯一 h1；SectionTitle 管 h2；related 分组用 h3。
- **全站不用装饰数字标记**：任何区域（深色页头 / 卡片 / 步骤列表 / 要点列表 / 首页 hero 事实）都不渲染 `01 / 02 / 03` 这类装饰序号，哪怕是 `aria-hidden` 或 CSS counter 生成。一律用 6px 实心方块：深色底反白 `var(--color-on-dark)`，浅色底 `var(--color-ink)` 或 `var(--color-data)`。当前方块标记：`header-fact-square` / `select-mark` / `step-mark` / `.proof li::before` / `.points li::before`。旧标记 `item-mark` / `select-num` / `step-num` 及 `counter(..., decimal-leading-zero)` 不要加回来。数字只用于真实数据值（型号数、参数数），不用于装饰性编号。
- 表格必须套 `.table-scroll`（`tabindex="0"` + `role="region"` + `aria-label`），只在表内横滚。
- **图片统一模式**：所有图片位（卡片图 / 缩略图 / hero / 图文行）输出一律 `aspect-ratio: 1.618` + `object-fit: cover`，源图比例由容器裁切，输出永远一致——不管源图是不是黄金比。写法固定为 `<img width height alt loading>` + CSS `display:block; width:100%; height:auto; aspect-ratio:1.618; object-fit:cover`（缩略图只改 `width`、hero 只加 `max-width`，比例与填充不变）。**`height:auto` 必须显式写**：flex 容器里用 `height:100%` 且父高不确定时，浏览器会回落到图片固有高度、盖掉 `aspect-ratio`（曾在 `ModelTile` 的真实事故）。典型样板：`CategoryCard.astro` / `ModelBody.astro`。停售图片统一 `filter: grayscale(1); opacity: 0.6`。
- **卡片图必须通栏贴边，黄金比不变**：卡片配图贴住卡片边框内侧，不被内容区的 padding 挤在中间；图片输出始终 `aspect-ratio: 1.618`，**不得为贴合而改动比例**。正确做法：**不要在图片父级（如 `SectionBody` 的 `.items a`）上加 padding**——让图片作为首个子元素 `width: 100%` 直接贴边，文字另起内部容器（`.item-body`）承担内边距与 gap。**不要试图给图片加负 margin 抵消父级 padding**：flex 容器里 `width: calc(100% + 2 * pad)` + 负 margin 会被 flex 重算，实测在 370px 卡上留下 49px 右间隙（假贴边）。图片不自带 border（卡片已有边框，避免双线）。通栏样板：`CategoryCard.astro` / `ConditionCard.astro` / `ModelTile.astro` / `SectionBody.astro`。
- **图片 hover 动效（全站统一）**：卡片图 / 图文行 / 详情主图在鼠标悬停时轻微放大——统一用全局工具类 `.media-zoom`（容器 `overflow:hidden`，`.media-zoom img` 加 `transition: transform var(--duration-2) var(--ease)`，`:hover` 时 `transform: scale(1.04)`），CSS 只写一份在 `global.css`，各组件只加 class，不要在组件里另写一套。**密集表格里的缩略图（`CatalogTable` / `ComparisonTable`）不套用**——表里 hover 放大会干扰数据扫读。比例仍由 `aspect-ratio:1.618` + `object-fit:cover` 锁定，缩放只作用于容器内部；`prefers-reduced-motion` 已全局兜底。
- **卡片图文分区（全站统一）**：带图的卡片必须「图片 + 独立文字容器」两段式——图片是首个子元素、通栏贴边（见上条），文字另起 `.xxx-body`（`CategoryCard` 的 `.category-card-body`、`ConditionCard` 的 `.condition-card-body`、`ModelTile` 的 `.tile-body`、`SectionBody` 的 `.item-body`、`FeatureRow` 的 `.feature-row-body`）承担 padding/gap，内含标题、摘要与独立入口链接（linkLabel）。这是首页卡片的标准做法，其他卡片照此对齐，保证全站图文节奏一致。
- `CategoryCard` / `ConditionCard` / `ModelTile`（含 `compact`）是刻意拆分（网格卡 vs 工况维度卡 vs 次级磁贴），不盲目合并。
- 组件不取数、不调用 `getCollection`、不写内容文案。
- 每个版式独立成一个路由文件（`apps/<id>/src/pages/<路径>/index.astro` + `[lang]/` 镜像），页面文件只 import 自己的 Body；往同一文件里塞多个 Body 会让那些样式进该页 CSS，404 继续独立路由。
- 一次只改一个变量；禁止把尺寸、断点、布局方案捆在一次改动里。
- 常见失败：
  - 直接写 `#0b5fff` 或 `padding: 37px`：应先用 `--color-action` / `--space-*`。
  - 再写一套 `.btn-quote`：页面出现第二套按钮。
  - PageHeader 塞进 `.section > .container`：双重内缩 + 双 h1 结构。
  - 页脚栏标题用 `<h3>`：标题层级从 h1 跳到 h3。
  - `<img>` 缺 `width/height`：构建期校验直接失败。
  - 图片位各写一套比例 / `object-fit: contain` / flex 里用 `height:100%`：输出不统一、竖图留白或撑破比例；一律套用上面的「图片统一模式」，contain 只在明确需要完整展示整张图的场景才用并单独说明。
  - reverse 布局用 `order` 换位：不对称 grid 列（如 380px/1fr）下图会落进宽列——用显式 `grid-column` + 列宽互换。
  - 首块自带分隔线紧贴页头下边线：两条 1px 线夹空白像渲染残留——首块去线，间距规则见 site-design「修复协议」。
  - 把两个同落点 CTA 的文案改成相同（如 `requestQuote` 从「获取选型建议」改为「获取报价」）看似统一，实则制造重复按钮；应移除重复入口，或做真实降权并改变落点/语义。「按钮不够醒目」先查视口内是否有多个同级入口，不要先改尺寸/颜色。
  - 可点 chip 与静态 chip 长得一样：可点 chip 用 `--color-action` 实心底 + 反白字，静态 chip（如认证 CE/RoHS）用 `--color-data` 中性描边；只给可点项换字色/淡边框区分度不够，用户看不出能点。
  - 小列表也套分页：品类页单类型号数量有限，全量渲染即可；`CATALOG_PAGE_SIZE` + 加载更多只用于产品总览全目录（见 site-design「分页边界」），别把那套 `hidden` + IO 逻辑复制过来。
  - grid 单元用 flex 包裹时卡片宽度参差：外层 `<li>`（或 wrapper）用 `display: flex` 后，卡片作为 flex item 不自动填满主轴，宽度随文案长短收缩、右边缘不齐。组件根元素自带 `width: 100%`（如 `.app-card`）保证填满列，别依赖外层拉伸。

## 模板
优先使用 token：
```css
.card {
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-surface);
  color: var(--color-text);
}
```
改动前自检：
```text
[ ] 是否已有同类组件/类可扩展
[ ] 是否优先用了 token
[ ] 是否只改了一个值/一个组件
[ ] props 是否保持兼容
[ ] 文案是否在 content/dict/*.json（经 ui.ts 读取）
[ ] <img> 四属性是否齐全
[ ] 标题层级与 focus-visible 是否正常
[ ] 是否引入新的全站 CSS 体积
```


## 验证
- `npm run check`：Astro/TS 通过。
- `npm run build`：内容体检、链接检查通过。
- **布局体检硬门（样式改动必跑）**：`npm run build` 后按 `docs/上手指南.md` §2.2 跑 `npm run check:layout -- 1600` 与 `npm run check:layout -- 390`；检测项见 `packages/tooling/check-layout.mjs`，退出码非 0 先修再交。
- 开发态看 en/zh、桌面/移动端；一次改动只对比一个变量。
- 对比 `dist/_astro/*.css` 体积（阈值 owner 为 `packages/tooling/check-budget.mjs`）；明显上涨时拆回页面局部或拆分路由。
- 写后回读文件，确认 `<style>` 块没有重复、没有误删既有规则。

## 移交
- 版式/结构：`layout-body`。
- 内容字段：对应 `content-*`。
- SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
