---
name: content-model
description: "新增、修改或删除型号/产品 JSON（code、specs 参数单源、图片与中文译文）。当用户说「加一个型号 / 新增型号 / 改型号参数 / 停产替代 / model spec」时使用；只处理型号数据本身，SEO 文案规则见 seo-copy，品类对比列定义见 content-category，报错诊断见 validate-fix。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 型号内容（models）

## 目标与边界
- 负责 `apps/<id>/content/data/models/<slug>.json` 的新增、修改、下线与删除。
- 型号页由 `apps/<id>/src/pages/products/[id].astro`（及 `[lang]/` 镜像）自动产出，不写路由、不改页面文件。
- 不定义品类对比列（去 `content-category`），不做独立 SEO 文案返修（去 `seo-copy`）。

## 事实源
- Schema 与字段全集：`packages/content/schema.ts` 的 `models`（`apps/<id>/src/content.config.ts` 注入 reference / `contentRoot`）；模板 owner 为 `templates/models.jsonc`。
- 文件名规则：`packages/core/src/text.ts` 的 `toSlug()`。
- 校验：`packages/tooling/validate-content.mjs` §2（文件名）、§3（引用）、§4（对比表列）与参数单源（specs id/分组/featured/字典标签）；告警分级索引见 `docs/上手指南.md` §8。
- 参照样本：`apps/<id>/content/data/models/a1.json`；对比列来源：所属品类 JSON 的 `comparisonParams`。
- 参数契约：`apps/<id>/content/config/vertical.json` 的 `schema.model.specs` / `specGroups` 与 `schema.model.keyParamCount`；标签字典 `apps/<id>/content/dict/domain.json`。
- 渲染消费：`apps/<id>/src/components/pages/ModelBody.astro`；投影在 `apps/<id>/src/lib/pages/spec-projection.ts` 的 `projectSpecs()`。

## 步骤
1. 读目标品类的顶层与译文 `comparisonParams`（`locales.<lang>` 可覆盖），再读 1–2 个同品类已发布型号。
2. 用 `toSlug(code)` 算文件名；新建 `apps/<id>/content/data/models/<slug>.json`（条目 id 就是文件名）。
3. 字段按 `templates/models.jsonc` 填写（字段全集以 schema 为准）。`name` 只写型号本体（如 `A1`），**不加「型号」/「Model」前缀**（编码已在标题展示，前缀会拼出「A1 型号A1」）。
4. `specs` 参数单源：每条 `{id, group, value, featured, locales?}`；`id` 与 `group` 必须与 `schema.model.specs` 映射**精确一致**（错组阻断）；`featured: true` 项数 = `schema.model.keyParamCount`。数值/单位/编码只录一次源值，自然语言值在 `locales.zh.value` 覆盖（缺省回落源值）；少数自由文本参数可加 `label` / `locales.<lang>.label`。安装尺寸等参数也进 `specs`（`featured: false`），不新增固定顶层字段、不恢复已移除的 `keyParams` / `specGroups`。标签在字典 `model.spec.<id>` / `model.specGroup.<id>`。
5. `image` 按下方不变量约定始终保留该 key（先列路径并确认）；图片规格见 `docs/开发框架设计.md` §7.5，CSS 输出模式见 `ui-component`。
6. 补 `locales.zh` 必填字段（以 `vertical.json` 的 `schema.requiredTranslation` 与 schema 为准），自然语言参数值在 `specs[].locales.zh.value` 覆盖。
7. 引用写已发布条目 **id** 不写 `code`：`category` 写品类 id；`replacement` 写型号 id 数组且不指向自身。应用/案例不在型号上维护（由 `applications.recommended` / `cases.config` 单向声明）。
8. `seoTitle` / `seoDescription` 按 `seo-copy` 检查表撰写，不照抄模板占位。
9. 跑 `npm run validate` 与 `npm run test:all`；开发态查看 `/products/<slug>/` 与 `/zh/products/<slug>/`（型号 URL 扁平，旧三层路径自动 301）。

## 不变量
- 字段名（`code` / `specs` / `status` / `certifications` …）是架构，固定不动；换行业只换取值、枚举与显示标签（标签在 `apps/<id>/content/dict/domain.json`）。维度标签由 `packages/core/src/evaluate.ts` 从参数派生，型号 JSON 不存维度字段。
- 文件名 = `toSlug(code)` 且匹配 `^[a-z0-9-]+$`；型号 id 不得与任何品类 id 相同；`category` 写品类 id（文件名）而非显示名。
- 旧三层路径由构建期自动生成 301，不要手工往 `apps/<id>/public/_redirects` 加重复规则。
- `featured` 只决定首屏速览；所属品类 `comparisonParams` 的每个 id 必须出现在该品类每个型号 `specs` 中，缺失时对比表对应单元格渲染 `—` 且构建不报错。译文里的 `comparisonParams` 若覆盖，须与顶层保持同组稳定 id。
- 关系引用指向已发布条目；`category` 不存在硬错误，`replacement` 等失效/草稿引用与严格模式升级级别见 `docs/上手指南.md` §8。
- **`image` 键约定**：型号 JSON 始终保留 `image` 键（schema 允许缺省/空串，空串或缺图时 `ModelBody` 条件渲染不输出 `<img>`），暂无图写 `""`。WebP 单份路径放 `apps/<id>/public/images/models/<slug>.webp`（规格见 `docs/开发框架设计.md` §7.5，缺文件告警级别见 `docs/上手指南.md` §8，CSS 输出模式见 `ui-component`，不要改 `object-fit` 迁就源图）。
- `draft: true` 不生成路由、不进列表、不能被其他条目引用。停产型号建议填 `replacement`（测试只断言数组，不断言非空）。
- 删除或改 draft 前先查反向引用并更新：`applications.recommended`、`cases.config`、其他型号的 `replacement`、`downloads.model`、`guides.relatedModels`、`faqs.relatedModels`。
- 常见失败：
  - `型号编码 X 对应的 slug 为 y，与文件名 z 不一致`
  - `对比表列 ... 在 specs 中缺少对应参数 id（品类：...）`
  - `specs featured 数 N != keyParamCount M` / `未知 specs id：x` / `specs id「x」在 ... 缺少标签`
  - `category 引用 ... 不存在` / `缺少中文译文：...`

## 模板
唯一模板 owner 是 `templates/models.jsonc`（含字段注释、标记与编辑验收 checklist），按 `templates/README.md` 复制到当前 app。所有 `<...>` 占位、示例 id 与 SEO 占位文本必须换成真实值。

## 验证
- `npm run validate` 无错误（警告按 `docs/上手指南.md` §8 索引规则逐条判断）。
- `npm run test:all` 通过；改到 TS/组件时才需 `npm run check`。
- 开发态抽查中英型号页与品类对比表；写后回读 JSON，确认 featured 数、配置内 id 且无重复 id、`image` 键与 `locales.zh` 必填完整。

## 移交
- 独立 SEO 文案返修：`seo-copy`。
- 品类列本身要改：`content-category`。
- 反向引用的应用/案例更新：`content-application-case`。
- 反向引用的指南/FAQ/下载更新：`content-resources`。
- 校验/构建报错：`validate-fix`。
- 新增语言：`add-locale`。
