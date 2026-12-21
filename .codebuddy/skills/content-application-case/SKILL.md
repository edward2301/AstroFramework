---
name: content-application-case
description: "新增、修改或删除应用方向与客户案例（condition、recommended、config、background）。当用户说「加应用 / 应用场景 / 写案例 / case study / 选型案例 / recommended / config」时使用；指南、FAQ、下载资料用 content-resources，独立 SEO 文案用 seo-copy，报错诊断用 validate-fix。"
---

> 工作协议：通用规则见 `.codebuddy/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 应用方向与客户案例（applications / cases）

## 目标与边界
- 负责 `apps/<id>/content/data/applications/<id>.json` 与 `apps/<id>/content/data/cases/<id>.json`。
- 详情页由 `apps/<id>/src/pages/applications/[id].astro` 与 `apps/<id>/src/pages/case-studies/[id].astro`（含 `[lang]/` 镜像）自动产出：`/applications/<id>/`、`/case-studies/<id>/`。
- 不修改型号参数（去 `content-model`），不新增指南/FAQ/下载（去 `content-resources`）。

## 事实源
- Schema：`apps/<id>/src/content.config.ts` 的 `applications` 与 `cases`。
- 路由：`apps/<id>/src/data/routes.ts` 的 `detailPath.application` / `detailPath.caseStudy`。
- 校验：`packages/tooling/validate-content.mjs` 第 1.1 节（译文）与第 3 节（引用）。
- 反向引用：`apps/<id>/src/lib/content/relations.ts` 的 `getModelBacklinks()`。
- 渲染消费：`apps/<id>/src/components/pages/ApplicationDetailBody.astro`、`CaseDetailBody.astro`。

## 步骤
1. 应用方向：新建 `apps/<id>/content/data/applications/<id>.json`，写 `name`、`condition`、`criteria`、`recommended`、`cautions`、`seoTitle`、`seoDescription`；数组数量下限/上限按 `packages/content/schema.ts` 与 `apps/<id>/content/config/vertical.json` 执行。
2. 客户案例：新建 `apps/<id>/content/data/cases/<id>.json`，写 `title`、`background`、`requirements`、`selection`、`config`、`results`、`date`、`seoTitle`、`seoDescription`；数组数量约束同上。
3. `recommended` 与 `config` 只写已发布型号 id（文件名，如 `a1`），不写型号 `code`（如 `A1`）。
4. 补 `locales.zh` 必填：
   - 应用：`name`、`condition`、`criteria`、`seoTitle`、`seoDescription`。
   - 案例：`title`、`background`、`requirements`、`selection`、`seoTitle`、`seoDescription`。
   - `cautions`、`results` 可选；可选字段缺失时回落源语言。
5. SEO 字段按 `seo-copy` 的检查表自检：标题只写本体、信息完整独特（无数值长度门槛）、全站标题不重复。
6. 跑 `npm run validate`；开发态查看两个语言的详情页与列表卡片，确认型号链接可点。

## 不变量
- 字段名（`condition` / `criteria` / `cautions` / `recommended` / `config` …）是架构，固定不动；换行业只换取值与显示标签（标签在 `apps/<id>/content/dict/domain.json`）。推荐型号数量区间由行业配置 `schema.application.recommended` 决定。
- `recommended` / `config` / `criteria` / `requirements` 的数量约束由 `packages/content/schema.ts` 与 `vertical.json` 决定，本技能不写死数字。
- 所有引用必须是已发布条目；草稿引用会报错。
- 条目 id = 文件名；引用写 id，不写 code。
- 案例 `date` 可被 `z.coerce.date()` 解析；JSON 用 ISO 日期字符串。
- 应用按名称排序、案例按日期倒序；不需要手写排序字段。
- `draft: true` 不生成路由、不进列表、不能被引用。
- 删除/改 draft 前先查反向引用：
  - 应用：`models.applications`、`guides.relatedApplications`。
  - 案例：`models.relatedCases`。
- 常见失败：
  - `recommended 引用 ... 不存在`
  - `config 引用 ... 不存在`
  - `缺少中文译文：...` / `中文译文缺少字段 ...`

## 模板
应用方向：
```json
{
  "draft": false,
  "name": "High-Pressure Hydraulic Lines",
  "condition": "<工况与介质描述>",
  "criteria": ["<判据 1>", "<判据 2>"],
  "recommended": ["a1", "a2"],
  "cautions": ["<安装或选型注意事项>"],
  "seoTitle": "<按 seo-copy 规则撰写>",
  "seoDescription": "<按 seo-copy 规则撰写>",
  "locales": {
    "zh": {
      "name": "<中文应用名>",
      "condition": "<中文工况>",
      "criteria": ["<中文判据>"],
      "cautions": ["<中文注意事项>"],
      "seoTitle": "<按 seo-copy 规则撰写>",
      "seoDescription": "<按 seo-copy 规则撰写>"
    }
  }
}
```

客户案例：
```json
{
  "draft": false,
  "title": "<案例标题>",
  "background": "<客户背景与问题>",
  "requirements": ["<要求 1>", "<要求 2>"],
  "selection": "<选型思路>",
  "config": ["a1", "a2"],
  "results": ["<结果 1>", "<结果 2>"],
  "date": "2026-06-22",
  "seoTitle": "<按 seo-copy 规则撰写>",
  "seoDescription": "<按 seo-copy 规则撰写>",
  "locales": {
    "zh": {
      "title": "<中文案例标题>",
      "background": "<中文背景>",
      "requirements": ["<中文要求>"],
      "selection": "<中文选型思路>",
      "results": ["<中文结果>"],
      "seoTitle": "<按 seo-copy 规则撰写>",
      "seoDescription": "<按 seo-copy 规则撰写>"
    }
  }
}
```
模板只展示结构；不得照抄 SEO 占位文本，也不得把 `a1` 当真实引用（换成当前仓库存在的型号 id）。

**完成后报告**：格式见 `.codebuddy/rules/ai-collaboration.md` rule 7（含 `Docs:` 行），此处不复制。

## 验证
- `npm run validate`：引用与译文无错误。
- `npm run validate`：recommended/config 引用完整性通过（validate-content 统一负责）。
- 开发态查看 `/applications/<id>/`、`/case-studies/<id>/` 及 `/zh/...`。
- 列表页卡片、详情页相关型号链接均可点。
- 写后回读 JSON，确认引用数组与译文块完整。

## 移交
- 型号字段或新型号：`content-model`。
- 指南/FAQ/下载：`content-resources`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
