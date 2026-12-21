---
name: content-model
description: "新增、修改或删除工业品型号 JSON（code、specs 参数单源、图片与中文译文）。当用户说「加一个型号 / 新增型号 / 改型号参数 / 停产替代 / model spec」时使用；只处理型号数据本身，SEO 文案规则见 seo-copy，品类对比列定义见 content-category，报错诊断见 validate-fix。"
---

> 工作协议：通用规则见 `.codebuddy/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 型号内容（models）

## 目标与边界
- 负责 `apps/<id>/content/data/models/<slug>.json` 的新增、修改、下线与删除。
- 型号页由 `apps/<id>/src/pages/products/[id].astro`（及 `[lang]/` 镜像）自动产出，不写路由、不改页面文件。
- 不定义品类对比列（去 `content-category`），不做独立 SEO 文案返修（去 `seo-copy`）。

## 事实源
- Schema：`apps/<id>/src/content.config.ts` 的 `models`。
- 文件名规则：`packages/core/src/text.ts` 的 `toSlug()`。
- 校验：`packages/tooling/validate-content.mjs` §2（文件名）、§3（引用）、§4（对比表列）与参数单源（specs id/分组/featured/字典标签）。
- 参照样本：`apps/<id>/content/data/models/a1.json`。
- 品类列：`apps/<id>/content/data/categories/<category-id>.json` 的 `comparisonParams`（稳定参数 ID）。
- 参数契约：`apps/<id>/content/config/vertical.json` 的 `schema.model.specs` / `specGroups`；标签字典 `apps/<id>/content/dict/domain.json` 的 `model.spec.<id>` / `model.specGroup.<id>`。
- 渲染消费：`apps/<id>/src/components/pages/ModelBody.astro`；投影在 `apps/<id>/src/lib/pages/render.ts` 的 `projectSpecs`。

## 步骤
1. 读目标品类的 en 与 zh 两套 `comparisonParams`，再读 1–2 个同品类已发布型号。
2. 用 `toSlug(code)` 算文件名；新建 `apps/<id>/content/data/models/<slug>.json`。条目 id 就是文件名。
3. 写必填字段：`code`、`name`、`category`、`status`、`specs`、`seoTitle`、`seoDescription`。`name` 只写型号本体（如 `A1`），**不加「型号」/「Model」前缀**——编码已在 h1/卡片标题展示，前缀会拼出「A1 型号A1」。
4. `specs`（参数单源）：每条 `{id, group, value, featured, locales?}`。`id` 与 `group` 必须与 `vertical.json` 的 `schema.model.specs` 映射**精确一致**（id 对但组错也阻断）；`featured: true` 的项数必须 = `schema.model.keyParamCount`（首屏速览）。`value` 是源语言值：数值/单位/编码只录一次；自然语言值（如 `Serum` / `Dewy`）在 `locales.zh.value` 覆盖，缺省回落源值。少数自由文本参数可加 `label` / `locales.<lang>.label` 显式显示名（C4 特例，不查字典）。标签在字典 `model.spec.<id>` / `model.specGroup.<id>`，en/zh 各译一次。
5. `specs` 是型号参数的唯一来源，首屏与规格区都由它投影；不要再维护 `keyParams` / `specGroups` 旧字段（已移除）。
6. `image` 是固定字段，每个型号 JSON 都要写这个 key，默认空字符串 `""`（运维补图时把路径填进这个 key，不要省略或另起字段）——这样运营不会漏掉这个 key。schema 层面 `image` 仍是 `z.string().optional()`，空串不判错、`ModelBody` 条件渲染不输出 `<img>`，但编辑约定要求 key 始终存在。写图片前先列出路径并确认；WebP 直接放 `apps/<id>/public/images/models/<slug>.webp`（单份，无母版/转换），填入路径在骨架阶段缺文件只告警，`REQUIRE_REAL_CONTENT=1` 发布闸门才中断；图片规格见 `docs/开发框架设计.md` §7.5。页面输出统一走 `aspect-ratio:1.618` + `object-fit:cover`（见 `ui-component` 图片统一模式），源图比例不符由容器裁切，不要为迁就某张图改 `object-fit`。其余可选字段按需：`certifications`、`datasheet`。
7. 补 `locales.zh` 必填：`name`、`seoTitle`、`seoDescription`；自然语言参数值在 `specs[].locales.zh.value` 覆盖（数值/单位/编码不需要）。
8. 引用只写已发布条目 id，不写型号 code：`category`、`replacement`。应用方向 / 客户案例不在型号上维护（由 `applications.recommended` / `cases.config` 单向声明）。
9. 写 `seoTitle` / `seoDescription` 时按 `seo-copy` 的检查表自检：标题只写本体、信息完整独特（无数值长度门槛）、全站标题不重复。
10. 跑 `npm run validate`；再跑 `npm run test:all`。开发态查看 `/products/<slug>/` 与 `/zh/products/<slug>/`（型号 URL 已扁平，品类不再进路径）。

## 不变量
- 字段名（`code` / `specs` / `status` / `certifications` …）是架构，固定不动；换行业只换取值、枚举与显示标签（标签在 `apps/<id>/content/dict/domain.json`），不要新增字段名。维度标签由 `packages/core/src/evaluate.ts` 从参数派生，型号 JSON 不存维度字段。
- 文件名 = `toSlug(code)`；条目 id 与文件名一致。
- 型号 id 是全局 URL 段：不得与任何品类 id 相同，且必须匹配 `^[a-z0-9-]+$`；`validate-content.mjs` 会拦截。
- 旧路径 `/products/<category>/<slug>/` 由构建期自动生成 301，不要手工往 `apps/<id>/public/_redirects` 加重复规则。
- `specs` 的 featured 数由 `schema.model.keyParamCount`（`vertical.json`，schema 见 `packages/content/schema.ts`）决定，本技能不写死数字；每个 featured 的 id 应出现在所属品类的 `comparisonParams` 中（否则对比表渲染 `—`）。specs id/分组取值在 `schema.model.specs`/`specGroups`，本技能不新增字段名。
- 型号 `category` 用品类 id（文件名），不是品类显示名。
- 引用必须存在且已发布；`replacement` 不得指向自身；草稿条目不能被引用。
- `image` 每个型号必带（空字符串表示暂无图），运维补图只填路径；骨架阶段缺文件只告警，`REQUIRE_REAL_CONTENT=1` 才中断。schema 允许缺省/空串、缺图不输出 `<img>`，但编辑约定不允许漏 key。
- 图片规格（比例、尺寸、体积）见 `docs/开发框架设计.md` §7.5；页面输出统一走 `aspect-ratio:1.618` + `object-fit:cover`（见 `ui-component` 图片统一模式），源图比例不符由容器裁切，不要改 `object-fit` 迁就违规图片。
- `draft: true` 不生成路由、不进列表、不能被其他条目引用。
- 停产型号建议填 `replacement`；当前测试只断言它是数组，不是非空，不要把它当硬规则。
- 删除或改 draft 前，先查这些反向引用并更新：`applications.recommended`、`cases.config`、其他型号的 `replacement`、`downloads.model`、`guides.relatedModels`、`faqs.relatedModels`。
- 常见失败：
  - `型号编码 X 对应的 slug 为 y，与文件名 z 不一致`
  - `对比表列 ... 在 specs 中缺少对应参数 id（品类：...）`
  - `specs featured 数 N != keyParamCount M` / `specs id「x」不在行业配置清单` / `model.spec 缺少标签`
  - `category 引用 ... 不存在` / `缺少中文译文：...`

## 模板
```json
{
  "draft": false,
  "code": "A4",
  "name": "Pressure Sensor",
  "category": "category-a",
  "status": "active",
  "replacement": [],
  "specs": [
    { "id": "<range>", "group": "<performance>", "value": "<0–40 MPa>", "featured": true },
    { "id": "<accuracy>", "group": "<performance>", "value": "<±0.5% FS>", "featured": true },
    { "id": "<output>", "group": "<electrical>", "value": "<4–20 mA>", "featured": true },
    { "id": "<connection>", "group": "<mechanical>", "value": "<G1/2>", "featured": true },
    { "id": "<ip>", "group": "<mechanical>", "value": "<IP67>", "featured": true }
  ],
  "certifications": ["CE", "RoHS"],
  "image": "",
  "seoTitle": "<按 seo-copy 规则撰写>",
  "seoDescription": "<按 seo-copy 规则撰写>",
  "locales": {
    "zh": {
      "name": "<中文型号名>",
      "seoTitle": "<按 seo-copy 规则撰写>",
      "seoDescription": "<按 seo-copy 规则撰写>"
    }
  }
}
```
示例只展示结构；`seoTitle`/`seoDescription` 必须按实际品类与文案重写，不能照抄。安装尺寸等真实规格也进 `specs`（`featured: false`，中文值放 `locales.zh.value`），不再用固定字段；`value` 是源语言值，自然语言值才进 locales；标签在字典 `model.spec.<id>`。

**反例**：品类 `comparisonParams` 写了 `ip`，型号 `specs` 里没有 id=`ip` 的项 → 对比表对应单元格渲染 `—`，构建不报错；必须让 specs 的 featured id 覆盖所属品类列。

**完成后报告**：格式见 `.codebuddy/rules/ai-collaboration.md` rule 7（含 `Docs:` 行），此处不复制。

**收尾**：报告后只给一个具体下一步（验证/提交/继续下一项），不泛泛问。

## 验证
- `npm run validate`：无错误；警告逐条判断。
- `npm run validate` + `npm run test:all` 通过。
- `npm run check`：只有改到 TS/组件时才需要。
- 开发态检查两个语言页面、品类页对比表无 `—` 空列。
- 写后回读 JSON，确认 `specs` 的 featured 数 = `schema.model.keyParamCount`、id 在配置清单内、无重复 id、`locales.zh` 必填字段完整。

## 移交
- 独立 SEO 文案返修：`seo-copy`。
- 品类列本身要改：`content-category`。
- 反向引用的应用/案例更新：`content-application-case`。
- 反向引用的指南/FAQ/下载更新：`content-resources`。
- 校验/构建报错：`validate-fix`。
- 新增语言：`add-locale`。
