---
name: ui-component
description: "修改设计令牌、共享组件、按钮与卡片样式。当用户说「调样式 / 按钮重复 / 设计变量 / 统一卡片 / design token / 移动端样式」时使用；版式重排用 layout-body，内容字段用 content-*，SEO 文案用 seo-copy。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# UI 组件与设计系统

## 目标与边界
- 负责 `apps/<id>/src/styles/tokens.css`、`apps/<id>/src/styles/global.css`、`apps/<id>/src/components/` 的视觉与共享组件。
- 负责按钮、卡片、列表、表格等展示层的复用与一致性（本技能是**组件 CSS 实现模式的不变量 owner**；页面 IA/四页配方归 `site-design`，设计摘要归设计 §8.2）。
- **先读目标 app 的样式**：视觉常量（颜色、字体、圆角、阴影、容器宽度、断点）的 owner 是当前 app 的 `tokens.css` / `global.css`；industry 与 beauty 的视觉方向不同，不要把另一个 app 的取值当全站约束。
- 不负责版式/路由结构（去 `layout-body`），不负责内容数据（去 `content-*`），不写 SEO 文案。

## 事实源
- 令牌：`apps/<id>/src/styles/tokens.css`（分层与分组设计见 `docs/开发框架设计.md` §8.2）。
- 全局类：`apps/<id>/src/styles/global.css`（reset、容器/`.section`/`.band`/`.aside-panel`、`.btn` 变体、`.card/.badge/.chip`、表格与 `.table-scroll`/`.table-hint`、表单、详情页片段 `.stack/.lede/.intro/.detail-meta/.aside-title/.points`、列表工具 `.grid-list/.chip-list`、focus-visible、reduced-motion 等；类名清单以文件为准）。
- 共享组件：`apps/<id>/src/components/layout/`（PageHeader、SectionTitle、CtaBand、FeatureRow、DetailLayout、Header、Footer）。
- 卡片与目录组件：`apps/<id>/src/components/cards/`、`apps/<id>/src/components/catalog/`。
- 页面 Body：`apps/<id>/src/components/pages/`。
- 样式作用域：`apps/<id>/src/layouts/PageShell.astro` 头注释（按版式路由下发 CSS）。

## 步骤
1. 判定层级：token → 共享组件 → 页面局部；优先改 token，确实没有对应 token 才写局部值。
2. 先搜 `global.css` 与现有组件，能扩展现有类或 props 就不新造；合并重复按钮/卡片/链接块前列出调用点与差异，给方案等确认。
3. 一次只改一个值（颜色、间距、字号、断点分开改）让用户看效果；保持 props 向后兼容（优先新增可选 prop）。
4. 界面文案放 `apps/<id>/content/dict/` 并经 `apps/<id>/src/i18n/ui.ts` 的 `t(locale)` 读取，不写死在组件里。
5. 落实下方不变量，跑 `npm run check` 与 `npm run build` 并对比 CSS 体积（按下方验证节执行）。

## 不变量
- **令牌与颜色角色**：颜色、间距、字号、圆角、阴影一律消费 token，组件不写死色值/圆角/阴影（极少数反白等既有例外除外）。主行动色 `--color-action` / `-link` / `-focus` 只用于主按钮填充、链接与焦点（及软底变体）；`--color-data` 用于中性数据/静态 chip。不同 app 的形状风格（如直角 vs 圆角）不同，按各自 `tokens.css` 判断。
- **全宽流式**：容器宽度与 gutter 取 `--container` / `--container-narrow` / `--gutter`；背景色带挂 `<section>`，不挂 `.container`。
- **按钮与 toggle**：全局只有一套 `.btn` 及 `--primary/--secondary/--ghost/--on-dark` 变体（和 `--sm` 等尺寸），任何局部 `.btn-*`/`.cta-*`/`.header-cta` 都违规，每个视口区域只一个填充主按钮。**筛选状态 toggle** 复用 `.btn btn--sm btn--secondary` 视觉（`--color-action-soft` 底 + `--color-action` 字/边，hover 才反转实底），选中态与筛选 pill `[aria-current]` 同语言；三态文案挂 `data-label-*`，JS 只切文案不写死语言。
- **chip 可点性**：可点 chip 用主行动色实心底 + 反白字，静态 chip（如认证）用 `--color-data` 中性描边；不能只靠轻微字色差区分。
- **标题层级与 PageHeader**：PageHeader 深色带放 `.section` 外（内部自带 container），全站唯一 h1；`SectionTitle` 管 h2、related 分组用 h3，页脚栏标题用 `<p>` 避免跳级。PageHeader 紧跟的首个 `.section` 由全局收紧上边距并去掉首个 `.section-title` 顶线（组件内不另画顶线/叠加 margin；无 PageHeader 页面如 404 自行收紧）。
- **SectionTitle 窄屏分行**：≤768 时 `.section-title` 用 `flex-wrap: wrap`，`.section-title-side` 覆盖为 `flex-shrink:1; flex-wrap:wrap; max-width:100%`（只给父级 wrap 不够：side 默认 `flex-shrink:0` 会按 max-content 撑出 390px 横向溢出）。
- **断点合并与源顺序**：同一组件 style 块内同一方向断点只开一个 `@media` 块，新规则并入既有块并放在 base 规则之后（media 不提升优先级，覆盖靠源顺序；互补/区间写法见现有实现）。断点值沿用 `docs/开发框架设计.md` §8.2 与当前 app `global.css`，不新增断点。
- **触控与表格**：按钮、筛选 pill、输入框、卡片入口、表格内与页脚栏目链接等触控目标 ≥44px（面包屑/栏目标题等行内文本例外）；横滚表格在 ≤1024 显示一行「左右滑动」提示。表格必须外裹 `.table-scroll`（`tabindex="0"` + `role="region"` + `aria-label`）只在表内横滚；型号编码用 `.mono`，表头小号大写 + `--ls-wide`。
- **不用装饰数字标记**：不渲染 `01 / 02 / 03` 装饰序号（含 `aria-hidden` 或 CSS `counter`）；统一用 6px 实心方块（深色底 `var(--color-on-dark)`，浅色底 `var(--color-ink)` 或 `var(--color-data)`，如 `header-fact-square` / `select-mark` / `step-mark` / `.points li::before`）。旧标记类与 `decimal-leading-zero` 计数不加回，数字只用于真实数据值。
- **图片统一模式**：所有图片位（卡片图/缩略图/hero/图文行）一律 `aspect-ratio: 1.618` + `object-fit: cover` + `<img width height alt loading>`（样板：`apps/<id>/src/components/cards/` 下的卡片与 `apps/<id>/src/components/pages/ModelBody.astro`），CSS 显式写 `display:block; width:100%; height:auto; aspect-ratio:1.618; object-fit:cover`——**`height:auto` 必须显式写**，flex 容器里 `height:100%` 在父高不确定时会盖掉比例。`contain` 仅在明确需要完整展示原图时单独说明；停售图片统一 `filter: grayscale(1); opacity: 0.6`。
- **卡片图通栏贴边与两段式**：带图卡片为「图片 + 独立文字容器」两段——图片是首个子元素、`width:100%` 直接贴卡片内侧（父级图片包裹不加 padding，**不要给图片加负 margin 抵消父 padding**，flex 重算会留假间隙），文字放独立 body 容器（如 `.category-card-body` / `.tile-body` / `.item-body`）承担 padding/gap 并含标题/摘要/linkLabel；图片不自带 border。样板：`CategoryCard` / `ConditionCard` / `ModelTile` / `SectionBody`。
- **图片 hover 动效**：卡片/图文/详情主图 hover 缩放统一用 `global.css` 的工具类 `.media-zoom`（组件只加 class 不另写一份 CSS）；密集表格缩略图（`CatalogTable` / `ComparisonTable`）不套用；`prefers-reduced-motion` 全局兜底。
- **网格与定位细节**：外层 `<li>` 用 flex 时卡片根元素自带 `width: 100%`，保证填满列宽；反向布局用显式 `grid-column` + 列宽互换，不用 `order`（不对称列会错位）。
- **组件边界**：组件只收 props、不直接 `getCollection`；`CategoryCard` / `ConditionCard` / `ModelTile`（含 compact）是刻意拆分，不盲目合并。每个版式独立路由文件、每文件只 import 自己的 Body 并经 `PageShell` 下发样式（404 独立路由）。
- **分页引用**：`CATALOG_PAGE_SIZE` + 渐进加载只用于产品总览，品类小列表全量渲染；理由与契约见 `site-design`「分页边界」（本技能不复制加载脚本）。

## 模板
令牌优先的最小卡片示例（具体变量名以当前 app `tokens.css` 为准）：
```css
.card {
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-surface);
  color: var(--color-text);
}
```
交付前按上方「不变量」核对：有无可复用 token/类、props 是否兼容、文案是否来自字典、图片是否符合统一模式与两段式、触控/表格/PageHeader 是否合规。

## 验证
- `npm run check` 与 `npm run build` 通过。
- **布局体检硬门（样式改动必跑）**：`npm run build` 后按 `docs/上手指南.md` §2.2 与 §8 跑桌面/移动两档布局体检（检测项见 `packages/tooling/check-layout.mjs`），非 0 先修再交。
- 开发态看 en/zh 与桌面/移动端，一次只对比一个变量；产物 `dist/_astro/` CSS 体积按 `packages/tooling/check-budget.mjs` 阈值评估，明显上涨拆回局部。
- 写后回读文件，确认 `<style>` 块没有重复、没有误删既有规则。

## 移交
- 版式/结构：`layout-body`。
- 内容字段：对应 `content-model` / `content-category` / `content-application-case` / `content-resources`。
- SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
