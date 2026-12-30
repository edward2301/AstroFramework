---
name: content-application-case
description: "新增、修改或删除应用方向与客户案例（condition、recommended、config、background）。当用户说「加应用 / 应用场景 / 写案例 / case study / 选型案例 / recommended / config」时使用；指南、FAQ、下载资料用 content-resources，独立 SEO 文案用 seo-copy，报错诊断用 validate-fix。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 应用方向与客户案例（applications / cases）

## 目标与边界
- 负责 `apps/<id>/content/data/applications/<id>.json` 与 `apps/<id>/content/data/cases/<id>.json`。
- 详情页由 `apps/<id>/src/pages/applications/[id].astro` 与 `apps/<id>/src/pages/case-studies/[id].astro`（含 `[lang]/` 镜像）自动产出：`/applications/<id>/`、`/case-studies/<id>/`。
- 不修改型号参数（去 `content-model`），不新增指南/FAQ/下载（去 `content-resources`）。

## 事实源
- Schema 与字段全集：`packages/content/schema.ts` 的 `applications` / `cases`；模板 owner 为 `templates/applications.jsonc` 与 `templates/cases.jsonc`。
- 路由：`apps/<id>/src/data/routes.ts` 的 `detailPath.application` / `detailPath.caseStudy`。
- 数量与配置约束：`packages/content/schema.ts` 与 `apps/<id>/content/config/vertical.json`（如 `schema.application.recommended`）。
- 校验：`packages/tooling/validate-content.mjs` 第 1 节（SEO / 必填译文）与第 3 节（引用）；告警分级见 `docs/上手指南.md` §8。
- 反向引用：`apps/<id>/src/lib/content/relations.ts` 的 `getModelBacklinks()`；渲染在 `ApplicationDetailBody.astro` / `CaseDetailBody.astro`（位于 `apps/<id>/src/components/pages/`）。

## 步骤
1. 应用方向：按 `templates/applications.jsonc` 在 `apps/<id>/content/data/applications/` 建 `<id>.json`（数组区间按 schema 与 `vertical.json`）。
2. 客户案例：按 `templates/cases.jsonc` 在 `apps/<id>/content/data/cases/` 建 `<id>.json`；`date` 写可被 `z.coerce.date()` 解析的 ISO 日期字符串。
3. `recommended` 与 `config` 只写已发布型号 **id**（文件名，如 `a1`），不写型号 `code`。
4. 补 `locales.zh` 必填字段：清单以 `apps/<id>/content/config/vertical.json` 的 `schema.requiredTranslation` 和 schema 为准；`cautions`、`results` 等可选字段缺省回落源语言。
5. `seoTitle` / `seoDescription` 按 `seo-copy` 检查表撰写。
6. 跑 `npm run validate`；开发态查看各语言详情页与列表卡片，确认型号链接可点。

## 不变量
- 字段名（`condition` / `criteria` / `cautions` / `recommended` / `config` …）是架构，固定不动；换行业只换取值与显示标签（标签在 `apps/<id>/content/dict/domain.json`）。数组数量约束以 schema 与行业配置为准，不写死数字。
- 引用规则：只写已发布条目 id、条目 id = 文件名；失效/草稿引用的告警与 `REQUIRE_REAL_CONTENT=1` 升级规则见 `packages/tooling/validate-content.mjs` §3 和 `docs/上手指南.md` §8。
- 应用按名称排序、案例按日期倒序，不需要手写排序字段；`draft: true` 不生成路由、不进列表、不能被引用。
- 删除/改 draft 前先查引用方（关系只在本集合与指南侧声明，型号上不存反向字段）：
  - 应用：`guides.relatedApplications` 是否引用该应用；本应用的 `recommended` 是否指向待删型号。
  - 案例：本案例的 `config` 指向的型号；型号页相关案例由 `getModelBacklinks()` 反查，不在型号上维护字段。
- 常见失败：
  - `recommended 引用 ... 不存在` / `config 引用 ... 不存在`
  - `缺少中文译文：...` / `中文译文缺少字段 ...`

## 模板
唯一模板 owner 是 `templates/applications.jsonc` 与 `templates/cases.jsonc`（含字段注释与标记），按 `templates/README.md` 复制到当前 app，不照抄示例 id 或 SEO 占位文本。

## 验证
- `npm run validate`：引用与译文无错误。
- 开发态查看 `/applications/<id>/`、`/case-studies/<id>/` 及各语言前缀页面，确认卡片与详情相关型号链接可点。
- 写后回读 JSON，确认引用数组与译文块完整。

## 移交
- 型号字段或新型号：`content-model`。
- 指南/FAQ/下载：`content-resources`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
