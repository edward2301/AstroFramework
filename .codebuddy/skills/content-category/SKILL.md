---
name: content-category
description: "新增、修改或删除品类与品类对比表（comparisonParams、intro、selectionPoints、purchaseInfo）。当用户说「加品类 / 改对比列 / 对比表空列 / 渲染 — / category intro」时使用；只改单个型号参数用 content-model，读校验报错用 validate-fix，独立 SEO 文案用 seo-copy。"
---

> 工作协议：通用规则见 `.codebuddy/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 品类内容（categories）

## 目标与边界
- 负责 `apps/<id>/content/data/categories/<id>.json` 的新增、修改、下线与删除。
- 品类页与产品总览由分发器和 `static.ts` 自动产出，不写路由。
- 不修改单个型号的参数键（去 `content-model`），不做独立 SEO 文案返修（去 `seo-copy`）。
- 对比表是本技能的最高风险点：列名与型号键名对不上时，构建不报错，页面整列渲染 `—`。

## 事实源
- Schema：`apps/<id>/src/content.config.ts` 的 `categories`。
- 对比表映射：`apps/<id>/src/lib/pages/render.ts` 的 `comparisonParams` 填稳定参数 ID，单元格从型号 `specs` 按 id 取值；列标题从字典 `model.spec.<id>` 取。
- 校验：`packages/tooling/validate-content.mjs` 第 1.1 节（逐语言列覆盖）与第 4 节（默认语言列覆盖）。
- 参照样本：`apps/<id>/content/data/categories/category-a.json`。
- 渲染消费：`apps/<id>/src/components/pages/CategoryBody.astro`、`apps/<id>/src/lib/pages/static.ts`。

## 步骤
1. 定小写 id 与文件 `apps/<id>/content/data/categories/<id>.json`；引用方使用这个 id。
2. 写必填字段：`name`、`intro`、`comparisonParams`、`purchaseInfo`、`seoTitle`、`seoDescription`。
3. `intro` 与译文写**有信息量的品类说明**（量程/精度/材质等维度），不写「占位/Replace the copy」自述、不重复粘贴同一句；长度按 `apps/<id>/content/config/vertical.json` 的 `schema.category.introMin` / `introMinTranslated` 与 `packages/content/schema.ts` 执行。`comparisonParams` 数量按同配置的 `schema.category.comparison` 执行。`purchaseInfo` 写 `moq`、`leadTime`、`payment`，`certifications` 可选。页头底色全站统一用 `tokens.css` 的 `--color-ink`，**内容 JSON 不存颜色字段**。
4. `order` 建议显式写且不重复（默认 100，只影响品类排序）。
5. 枚举该品类下**全部已发布型号**，逐列核对每个型号的 `specs` 是否含该 id。新增品类时至少确认没有遗留型号。
6. 要改列名或删列时，先列出所有受影响型号，给出"改列还是改型号键"的方案并等确认；不得静默删列。
7. 补 `locales.zh`：`name`、`intro`（长度按配置/schema）、`comparisonParams`（必填，**与顶层同一组 ID，语言中性不翻译**）、`seoTitle`、`seoDescription`；`selectionPoints` 与 `purchaseInfo` 按需翻。
8. 写品类图前先列出路径并确认；WebP 直接放 `apps/<id>/public/images/categories/<id>.webp`（单份，无母版/转换）；骨架阶段缺文件只告警，`REQUIRE_REAL_CONTENT=1` 发布闸门才中断。
9. 跑 `npm run validate`；开发态逐语言查看 `/products/<id>/` 与 `/zh/products/<id>/`。

## 不变量
- 字段名（`comparisonParams` / `selectionPoints` / `purchaseInfo` …）是架构，固定不动；换行业只换取值与显示标签（标签在 `apps/<id>/content/dict/domain.json`）。对比列数量区间由行业配置 `schema.category.comparison` 决定，不在本技能写死数字。
- `comparisonParams` 数量与 `intro` 长度由 `vertical.json` 的 `schema.category` 与 `packages/content/schema.ts` 决定，本技能不写死数字。
- `comparisonParams` 是稳定参数 ID（语言中性），取自 `vertical.json` 的 `schema.model.specs` 清单；列标题从字典 `model.spec.<id>` 取，en/zh 不翻译。每个已发布型号的 `specs` 必须含这些 id；缺少即单元格渲染 `—`。
- 品类列与型号键必须"同语言同时翻译"：只翻列名不翻键、或只翻键不翻列名，都会报错。
- 空品类只告警，但品类页对比表是空的；新增品类后尽快补型号或先不要发布。
- 删除品类前，先迁移或删除其全部型号，否则型号的 `category` 引用会报错。
- **改 `content.config.ts` 的 schema（新增/改必填字段）后，必须重启 dev 服务器**（必要时清 `.astro` 缓存）：运行中的 dev 拿着旧内容缓存，新 schema 校验旧缓存失败会把该集合判为空，表现为「首页品类区、产品中心菜单消失」，但 `npm run build` 产物正常——这是缓存问题，不是代码删了东西。
- 常见失败：
  - `对比表列 ... 在 specs 中缺少对应参数 id（品类：category-a）`
  - `specs id「x」不在行业配置清单` / `model.spec 缺少标签`

## 模板
```json
{
  "draft": false,
  "name": "Pressure Sensors",
  "intro": "<品类介绍，长度按 schema/配置>",
  "image": "/images/categories/category-a.webp",
  "comparisonParams": ["<range>", "<accuracy>", "<output>", "<connection>", "<ip>"],
  "selectionPoints": ["<选型要点>"],
  "purchaseInfo": {
    "moq": "<起订量>",
    "leadTime": "<交期>",
    "payment": "<付款方式>",
    "certifications": ["CE", "RoHS"]
  },
  "order": 10,
  "seoTitle": "<按 seo-copy 规则撰写>",
  "seoDescription": "<按 seo-copy 规则撰写>",
  "locales": {
    "zh": {
      "name": "<中文品类名>",
      "intro": "<中文介绍，长度按 schema/配置>",
      "comparisonParams": ["<range>", "<accuracy>", "<output>", "<connection>", "<ip>"],
      "selectionPoints": ["<中文选型要点>"],
      "purchaseInfo": {
        "moq": "<起订量>",
        "leadTime": "<交期>",
        "payment": "<付款方式>",
        "certifications": ["CE", "RoHS"]
      },
      "seoTitle": "<按 seo-copy 规则撰写>",
      "seoDescription": "<按 seo-copy 规则撰写>"
    }
  }
}
```
示例只展示结构；`comparisonParams` 是稳定参数 ID，en/zh 写同一组，取值来自 `vertical.json` 的 `schema.model.specs` 清单。

**反例**：品类列写了 `ip`，型号 `specs` 里没有 id=`ip` 的项 → 对应单元格渲染 `—`，构建不报错；改列前必须列出全部受影响型号。

**完成后报告**：格式见 `.codebuddy/rules/ai-collaboration.md` rule 7（含 `Docs:` 行），此处不复制。

**收尾**：报告后只给一个具体下一步（验证/提交/继续下一项），不泛泛问。

## 验证
- `npm run validate`：重点看对比表与译文完整度错误。
- `npm run test`：品类对比列数量 schema 约束通过；`npm run validate`：品类引用/封面等（资产缺失默认告警，`REQUIRE_REAL_CONTENT=1` 升级）。
- 开发态逐语言看品类页：对比表每一列都有值，不出现整列 `—`。
- 改列后回查该品类所有型号的 `specs` 是否含这些 id；列表页列标题应与字典标签一致。
- 写后回读 JSON，确认列数 5–7、`locales.zh` 完整。

## 移交
- 型号键或新型号：`content-model`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
- 新增语言：`add-locale`。
