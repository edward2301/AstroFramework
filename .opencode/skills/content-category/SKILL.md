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
- 对比表是本技能的最高风险点：列名（稳定参数 ID）与型号 `specs.id` 对不上时，构建不报错，对应单元格渲染 `—`。

## 事实源
- Schema：`packages/content/schema.ts` 的 `categories`（经 `apps/<id>/src/content.config.ts` 注入 reference / `contentRoot`）。
- 对比表映射：`apps/<id>/src/lib/pages/catalog-assembly.ts` 的 `assembleCategory` 按 `comparisonParams` 从投影后的 `specs` 按 id 取值；列标题在 `apps/<id>/src/components/pages/CategoryBody.astro` 从字典 `model.spec.<id>` 取。
- 校验：`packages/tooling/validate-content.mjs` 第 1 节（SEO / 必填译文）与第 4 节（品类对比表列覆盖）。
- 参照样本：`apps/<id>/content/data/categories/category-a.json`。
- 渲染消费：`apps/<id>/src/components/pages/CategoryBody.astro`、`apps/<id>/src/lib/pages/catalog-assembly.ts`。

## 步骤
1. 定小写 id 与文件 `apps/<id>/content/data/categories/<id>.json`；引用方使用这个 id。
2. 写必填字段：`name`、`intro`、`comparisonParams`、`purchaseInfo`、`seoTitle`、`seoDescription`。
3. `intro` 与译文写**有信息量的品类说明**（量程/精度/材质等维度），不写「占位/Replace the copy」自述、不重复粘贴同一句；长度按 `apps/<id>/content/config/vertical.json` 的 `schema.category.introMin` / `introMinTranslated` 与 `packages/content/schema.ts` 执行。`comparisonParams` 数量按同配置的 `schema.category.comparison` 执行。`purchaseInfo` 写 `moq`、`leadTime`、`payment`，`certifications` 可选。页头底色全站统一用 `tokens.css` 的 `--color-ink`，**内容 JSON 不存颜色字段**。
4. `order` 建议显式写且不重复（默认 100，只影响品类排序）。
5. 枚举该品类下**全部已发布型号**，逐列核对每个型号的 `specs` 是否含该 id。新增品类时至少确认没有遗留型号。
6. 要改列标题（字典 `model.spec.<id>`）或增删列（改 `comparisonParams`）时，先列出所有受影响型号，给出「改字典标签 / 改列 ID 或删列」的方案并等确认；不得静默删列。
7. 补 `locales.zh`：`name`、`intro`（长度按配置/schema）、`seoTitle`、`seoDescription` 为必填；`comparisonParams` 语言中性、可选（省略回落顶层；若填写须与顶层同一组 ID，模板默认填写）；`selectionPoints` 与 `purchaseInfo` 按需翻。
8. 写品类图前先列出路径并确认；WebP 直接放 `apps/<id>/public/images/categories/<id>.webp`（单份，无母版/转换）；骨架阶段缺文件只告警，`REQUIRE_REAL_CONTENT=1` 发布闸门才中断。
9. 跑 `npm run validate`；开发态逐语言查看 `/products/<id>/` 与 `/zh/products/<id>/`。

## 不变量
- 字段名（`comparisonParams` / `selectionPoints` / `purchaseInfo` …）是架构，固定不动；换行业只换取值与显示标签（标签在 `apps/<id>/content/dict/domain.json`）。对比列数量区间由行业配置 `schema.category.comparison` 决定，不在本技能写死数字。
- `comparisonParams` 数量与 `intro` 长度由 `vertical.json` 的 `schema.category` 与 `packages/content/schema.ts` 决定，本技能不写死数字。
- `comparisonParams` 是稳定参数 ID（语言中性），取自 `vertical.json` 的 `schema.model.specs` 清单；列标题由 `CategoryBody.astro` 从字典 `model.spec.<id>` 翻译，品类 JSON 里不写显示名、不翻译 ID。每个已发布型号的 `specs` 必须含这些 id；缺少即对应单元格渲染 `—`。校验只按顶层 `comparisonParams` 覆盖型号；译文 `locales.<lang>.comparisonParams` 若填写须与顶层同组，并自行保证所在语言对比表不出现 `—`。
- 空品类只告警，但品类页对比表是空的；新增品类后尽快补型号或先不要发布。
- 删除品类前，先迁移或删除其全部型号，否则型号的 `category` 引用会报错。
- **改 `content.config.ts` 的 schema（新增/改必填字段）后，必须重启 dev 服务器**（必要时清 `.astro` 缓存）：运行中的 dev 拿着旧内容缓存，新 schema 校验旧缓存失败会把该集合判为空，表现为「首页品类区、产品中心菜单消失」，但 `npm run build` 产物正常——这是缓存问题，不是代码删了东西。
- 常见失败：
  - `对比表列 ... 在 specs 中缺少对应参数 id（品类：category-a）`
  - `对比表列 ... 未在行业配置 schema.model.specs 中登记（品类：category-a）`
  - `未知 specs id：x` / `specs id「x」在 ... 缺少标签`

## 模板
完整结构模板的唯一 owner 在 `templates/categories.jsonc`（含字段注释、标记与编辑验收 checklist）；按 `templates/README.md` 复制填入当前 app。`comparisonParams` 是稳定参数 ID，各语言与顶层写同一组，取值来自 `vertical.json` 的 `schema.model.specs` 清单；数量与 `intro` 长度以 `schema.category` 配置为准，不在此写死数字。

**反例**：品类列写了 `ip`，型号 `specs` 里没有 id=`ip` 的项 → 对应单元格渲染 `—`，构建不报错；改列前必须列出全部受影响型号。


## 验证
- `npm run validate`：重点看对比表与译文完整度错误；品类引用/封面等（资产缺失默认告警，`REQUIRE_REAL_CONTENT=1` 升级）。
- `npm run test`：品类对比列数量 schema 约束通过。
- 开发态逐语言看品类页：对比表每个单元格都有值，不出现 `—`。
- 改列后回查该品类所有型号的 `specs` 是否含这些 id；列表页列标题应与字典标签一致。
- 写后回读 JSON，确认 `comparisonParams` 数量符合 `schema.category.comparison`、与 `locales.zh` 同组且必填译文完整。

## 移交
- 型号键或新型号：`content-model`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
- 新增语言：`add-locale`。
