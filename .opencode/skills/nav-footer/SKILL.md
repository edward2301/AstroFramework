---
name: nav-footer
description: "调整主导航、页脚栏目、面包屑与 order。当用户说「导航顺序 / 页脚加链接 / 面包屑不对 / order 冲突 / footer column」时使用；新增页面落点用 page-entry，新版式用 layout-body，Header CTA 文案用 ui-component。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 导航、页脚与面包屑

## 目标与边界
- 负责 `apps/<id>/content/pages/*.json` 的 `nav` 字段、`apps/<id>/src/data/navigation.ts` 的页脚列顺序、静态页面包屑。
- 不负责新增页面（去 `page-entry`），不负责新版式（去 `layout-body`）。
- 详情页面包屑由 `apps/<id>/src/lib/seo/breadcrumb.ts` 的代码生成，不在条目里改。

## 事实源
- 面包屑文案与回落：`apps/<id>/src/data/pages/contract.ts` 的 `crumbLabel()`。
- 页脚列类型与顺序：`apps/<id>/src/data/navigation.ts` 的 `FooterColumnKey`、`FOOTER_COLUMN_ORDER`。
- 派生逻辑：`apps/<id>/src/lib/nav.ts` 的 `buildMainNav()`、`buildFooterNav()`。
- 详情页面包屑：`apps/<id>/src/lib/seo/breadcrumb.ts` 的 `productsCrumbs` / `categoryCrumbs` / `modelCrumbs` / `sectionCrumbs`。
- 渲染：`apps/<id>/src/components/layout/` 下的 Header、Footer、PageHeader 与 `apps/<id>/src/components/seo/Breadcrumb.astro`。
- 校验：`packages/tooling/validate-content.mjs` 第 1 节（order 唯一性）。

## 步骤
1. 定位目标页面条目；决定进主导航（`main`）、页脚某栏（`footer`），还是两者。
2. 按下方不变量分配不冲突的 `order`，并写全 `LOCALES` 各语言 `label`。
3. 动态列配置：
   - 主导航仅产品栏用 `dynamic: 'categories'`；新增第二个动态栏前先确认 Header 下拉行为。
   - 页脚 products 列可用 `dynamic: 'categories'`、applications 列可用 `dynamic: 'applications'`；只有 products 的 categories 动态列支持 `fallbackLabel`，applications 动态列为空时整列不渲染。
4. 页脚列顺序只改 `FOOTER_COLUMN_ORDER`；增删列是结构变更，须同步 `FooterColumnKey`、`FOOTER_COLUMN_ORDER`、`apps/<id>/src/data/pages/schema.ts` 的 `nav.footer.column` 枚举、`content/dict/common.json` 的 `footer.columns` 与 `Footer.astro`（先给方案等确认）。
5. 面包屑：静态页必要时写显式 `crumb`（否则按 `crumb → heading → section.content.heading → seo.title` 回落）；详情页面包屑改 `apps/<id>/src/lib/seo/breadcrumb.ts`，不在条目加 `crumb`。
6. 跑 `npm run validate` 与 `npm run test`；开发态看各语言 Header/Footer 与移动端。

## 不变量
- `main.order` 全局唯一，`footer.order` 在各自 column 内唯一；重复会让顺序取决于 import 顺序。
- `nav.label` 是 `Record<Locale, string>`，所有语言必填；URL 取自条目 `path` 或 `apps/<id>/src/data/routes.ts`，不硬编码。
- 动态列由内容填充，不手写品类/应用链接；页脚分区以 `FooterColumnKey` 为准，空列不渲染。
- Header 询价 CTA 文案在 `apps/<id>/content/dict/{common,domain}.json`（经 `ui.ts` 的 `t(locale)` 读取），不在 `nav`；语言切换由 `packages/core/src/routing.ts` 的路径函数处理。
- 常见失败：
  - `主导航 order ... 与 ... 重复，顺序将取决于声明顺序` / `页脚「...」栏 order ... 重复`
  - 只写部分语言 `label`：渲染缺该语言文案或加载期校验失败。

## 模板
结构示例（`order` 必须避让现有条目，`label` 必须按 `LOCALES` 写全）：
```jsonc
"nav": {
  "main": { "order": 60, "label": { "en": "New Section", "zh": "新栏目" } },
  "footer": {
    "column": "company",
    "order": 40,
    "label": { "en": "New Section", "zh": "新栏目" }
  }
}
```
动态列示例（仅 products 页脚列支持 `fallbackLabel`）：
```jsonc
"footer": {
  "column": "products",
  "order": 10,
  "dynamic": "categories",
  "fallbackLabel": { "en": "All products", "zh": "全部产品" }
}
```

## 验证
- `npm run validate`：主导航/页脚 order 无重复。
- `npm run test`：`packages/tests/nav.test.ts` 通过（若测试含显式顺序/文案断言再同步）。
- `npm run check-links`：导航与页脚链接落点存在。
- 开发态检查桌面/移动端 Header、Footer 各列（列数以 `FOOTER_COLUMN_ORDER` 为准）、语言切换与面包屑。
- 写后回读条目，确认 `nav` 字段与全部语言文案完整。

## 移交
- 新增页面：`page-entry`。
- 新版式/页脚结构：`layout-body`。
- Header CTA 界面文案：`ui-component`（界面字典文案，改 dict 配置不改页面条目的 nav 字段）。
- 校验/构建报错：`validate-fix`。
