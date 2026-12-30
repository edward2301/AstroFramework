---
name: content-category
description: "新增、修改或删除品类与品类对比表（comparisonParams、intro、selectionPoints、purchaseInfo）。当用户说「加品类 / 改对比列 / 对比表空列 / 渲染 — / category intro」时使用；只改单个型号参数用 content-model，读校验报错用 validate-fix，独立 SEO 文案用 seo-copy。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 品类内容（categories）

## 目标与边界
- 负责 `apps/<id>/content/data/categories/<id>.json` 的新增、修改、下线与删除。
- 产品总览由 `static.ts`、品类页由 `catalog-assembly.ts` 经 `render.ts` 分发自动产出，不写路由。
- 不修改单个型号的参数键（去 `content-model`），不做独立 SEO 文案返修（去 `seo-copy`）。
- 对比表最高风险：列 id 与型号 `specs.id` 对不上时构建不报错，对应单元格渲染 `—`。

## 事实源
- Schema：`packages/content/schema.ts` 的 `categories`；模板 owner 为 `templates/categories.jsonc`。
- 配置取值：`apps/<id>/content/config/vertical.json` 的 `schema.category.comparison` / `introMin` / `introMinTranslated` 与 `schema.model.specs`；标签字典 `apps/<id>/content/dict/domain.json` 的 `model.spec.<id>`。
- 对比表映射：`apps/<id>/src/lib/pages/catalog-assembly.ts` 按 `comparisonParams` 从 `specs` 按 id 取值；列标题在 `apps/<id>/src/components/pages/CategoryBody.astro` 从字典取。
- 校验：`packages/tooling/validate-content.mjs` 第 1 节（SEO / 必填译文）与第 4 节（对比表列覆盖）；告警级别见 `docs/上手指南.md` §8。
- 参照样本：`apps/<id>/content/data/categories/category-a.json`。

## 步骤
1. 定小写 id 与文件 `apps/<id>/content/data/categories/<id>.json`；引用方使用这个 id（不得与同 URL 下的型号 id 冲突）。
2. 按 `templates/categories.jsonc` 与 schema 填字段（`name`、`intro`、`comparisonParams`、`purchaseInfo`、`seoTitle`、`seoDescription` 等）。
3. `intro` 写**有信息量的品类差异**（参数范围/材质/适用边界等），不写占位自述、不重复粘贴同一句；`intro` 长度、`comparisonParams` 数量与 `purchaseInfo` 约束按 `schema.category` 与 `packages/content/schema.ts` 执行。页头底色统一用 `tokens.css` 的 `--color-ink`，内容 JSON 不存颜色字段。
4. `order` 建议显式写且不重复（只影响品类排序）；`comparisonParams` 从 `schema.model.specs` 已登记参数 id 中选稳定 id，不写显示名、不翻译 id。
5. 枚举该品类**全部已发布型号**，逐列核对每个型号的 `specs` 是否含这些 id；译文 `locales.zh.comparisonParams` 若填写须与顶层同一组 id。
6. 改字典列标题或增删列前，先列出受影响型号并给出「改标签 / 改列 ID / 删列」方案等用户确认；不得静默删列。
7. 补 `locales.zh` 必填字段（`name`、`intro`、`seoTitle`、`seoDescription` 等，以 `requiredTranslation` 为准）；`selectionPoints` 与 `purchaseInfo` 按配置翻译。
8. 写封面图先列出路径并确认；单份 WebP 放 `apps/<id>/public/images/categories/<id>.webp`，图片规格与缺文件告警级别见 `docs/开发框架设计.md` §7.5 与 `docs/上手指南.md` §8。
9. 跑 `npm run validate`；开发态逐语言查看 `/products/<id>/` 与 `/zh/products/<id>/`。

## 不变量
- 字段名（`comparisonParams` / `selectionPoints` / `purchaseInfo` …）是架构，固定不动；换行业只换取值与显示标签。数量区间与 `intro` 长度只读 `vertical.json` 与 schema，不写死数字。
- `comparisonParams` 是语言中性的稳定参数 id；每个已发布型号 `specs` 必须含这些 id，缺失即对应单元格渲染 `—`、构建不报错。校验按顶层 `comparisonParams` 覆盖型号，若写了 `locales.<lang>.comparisonParams` 须与顶层同组并自查对应语言不出现 `—`。
- 空品类只告警但对比表为空；新增品类后尽快补型号或先保持草稿。删除品类前先迁移或删除其全部型号，避免 `category` 失效引用。
- **改 `content.config.ts` schema 后必须重启 dev**（必要时清 `.astro` 缓存）：运行中的 dev 持旧缓存会报「首页品类区/菜单消失」，而 `npm run build` 产物正常——这是缓存问题，不是代码丢了东西。
- 常见失败：
  - `对比表列 ... 在 specs 中缺少对应参数 id（品类：category-a）`
  - `对比表列 ... 未在行业配置 schema.model.specs 中登记（品类：category-a）`
  - `未知 specs id：x` / `specs id「x」在 ... 缺少标签`

## 模板
唯一模板 owner 是 `templates/categories.jsonc`，按 `templates/README.md` 复制到当前 app，替换全部 `<...>` 占位与示例 SEO 文案。

## 验证
- `npm run validate` 无错误，`npm run test` 通过（资产类软告警级别见 `docs/上手指南.md` §8）。
- 改列后回查该品类所有型号的 `specs` 是否覆盖这些 id，开发态逐语言确认对比表无缺列占位、列标题与字典标签一致。
- 写后回读 JSON，确认 `comparisonParams` 符合 `schema.category.comparison`、与 `locales.zh` 同组且必填译文完整。

## 移交
- 型号键或新型号：`content-model`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
- 新增语言：`add-locale`。
