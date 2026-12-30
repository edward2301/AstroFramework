---
name: content-resources
description: "新增、修改或删除指南、FAQ、下载资料及中英文件配对。当用户说「写指南 / 加 FAQ / 上资料 / downloads / 中文配对 / 技术文章」时使用；只写 SEO 文案用 seo-copy，新增语言目录用 add-locale，报错诊断用 validate-fix。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 技术资源（guides / faqs / downloads）

## 目标与边界
- 负责 `apps/<id>/content/data/guides/`、`apps/<id>/content/data/faqs/` 的 Markdown 与 `apps/<id>/content/data/downloads/` 的 JSON。
- 详情页由分发器自动产出：`/resources/guides/<slug>/`、`/resources/faq/<slug>/`。
- 本技能定义 guides/faqs 的**步骤、结构颗粒度与模板约定**；字段全集归 `packages/content/schema.ts`，关系/配图回落机制归仓储代码（设计 §5.4 有摘要），SEO 独立返修去 `seo-copy`，新增语言去 `add-locale`。

## 事实源
- Schema：`packages/content/schema.ts` 的 `guides`、`faqs`、`downloads`（`apps/<id>/src/content.config.ts` 注入 reference / `contentRoot`）。
- 回落实现：`apps/<id>/src/lib/content/guides.ts` 与 `apps/<id>/src/lib/content/faqs.ts`；列表配图取值：`apps/<id>/src/lib/pages/sectionSources.ts`；详情导语渲染：`apps/<id>/src/components/pages/GuideDetailBody.astro`。
- 模板 owner：`templates/guides.md`、`templates/faqs.md`、`templates/downloads.jsonc`；跨文件使用说明见 `templates/README.md`。
- 校验：`packages/tooling/validate-content.mjs` 第 1.2 节（Markdown 配对/空正文）与第 3 节（引用）；告警与严格模式分级见 `docs/上手指南.md` §8。
- 映射与渲染：`apps/<id>/src/lib/pages/sectionSources.ts` 与行业配置 `sections`；参照目标 app 现有同集合已发布条目（不同 app slug 集合不同）。

## 步骤

**动手前一次性确认：**
1) 本次是 guides、faqs 还是 downloads？
2) slug / 关联型号 / 目标语言？
3) 是否中英配对（或新语言目录）？
4) 下载资料文件是否已在 `apps/<id>/public/downloads/`？
用户答齐再写；缺项不猜。

### 指南与 FAQ
1. 定 slug：默认语言建 `apps/<id>/content/data/guides/<slug>.md` 或 `apps/<id>/content/data/faqs/<slug>.md`，其他语言建 `<lang>/<slug>.md`（当前为 `zh/`）。同一 slug 每种语言只能有一个文件。
2. 指南 frontmatter 按模板固定顺序写 9 键（键序一致、无多余空行）：`draft`、`title`、`tldr`、`updated`、`image`、`relatedModels`、`relatedApplications`、`seoTitle`、`seoDescription`。
3. FAQ frontmatter 按模板固定顺序写 8 键（键序一致、无多余空行）：`draft`、`question`、`cluster`（取值见 `apps/<id>/content/config/vertical.json` 的 `schema.enums.faqCluster`）、`relatedModels`、`relatedFaqs`、`image`、`seoTitle`、`seoDescription`。
4. 日期与正文底线：`updated` 写带引号的 `"YYYY-MM-DD"`（仅实质改写指南正文时更新为当天真实编辑日期，纯格式整理不改）；frontmatter 之后必须有正文，空正文判错。frontmatter 内的 checklist 注释复制后删除。
5. **关系字段只在默认语言文件写**：非默认语言（如中文）的 `relatedModels`、`relatedApplications`（FAQ 为 `relatedModels`、`relatedFaqs`）统一写 `[]` 触发回落——guide 需 `relatedModels` 为空才同时回落两个关系字段，FAQ 需 `relatedModels` 与 `relatedFaqs` 同时为空才回落两者（FAQ 回落后 `relatedFaqs` 按当前语言映射条目 id）。非默认语言一旦单独填了非空关系字段就会关闭回落，造成中英文关联不一致。
6. **`image` 双语同路径**：`image` 语言无关但不跨语言回落（列表装配直接读本语言条目的 `data.image`），中英两个文件都写同一个已存在的 `/images/...webp` 路径；只在一个文件写会让另一语言列表丢图。图片资产规格见 `docs/开发框架设计.md` §7.5。
7. **正文颗粒度与关联图谱**：
   - **指南**：正文直接由 **4–5 个不带数字编号的 `##` 小节**组成（中英小节数量相等、主题一一对应，不写 `###`），每节 2–4 句或 3–4 步列表 + 一句限制/适用边界；**不另写引言段、不重复 `tldr` 原句**（详情页已把 `tldr` 渲染为导语，正文再写一遍会在页面上显示两次）。不同 slug 必须写各自主题专属正文（不跨篇复制通用小节），事实只用对应 app 已核实的型号 `specs`/`purchaseInfo` 与配置/字典内容，不虚构数值、认证或测试结论。英文默认文件的 `relatedModels` / `relatedApplications` 关联正文真实相关的已发布条目 id。
   - **FAQ**：正文固定 **2 段**——第 1 段直接给答案与适用条件，第 2 段给该问题专属的操作/参数示例/例外边界；不写跨问题复用的模板句，不写「参见上文/打开链接型号」这类依赖外部上下文或无对应链接的空指代（详情页 FAQPage JSON-LD 的 `answer` 直接取正文纯文本）。英文默认文件给每条 FAQ 填 **2 个相关已发布 slug 的 `relatedFaqs`**（不带 `zh/` 前缀、不得指向自身），形成问答互链；`relatedModels` 只写真正相关的型号 id（无关留 `[]`）。
8. 每个语言文件独立撰写 `seoTitle`（只写本体、贴本主题）与 `seoDescription`，按 `seo-copy` 检查表自检；不复制源语言句子，也不把多个主题的描述套成同一句模板。

### 下载资料
9. 按 `templates/downloads.jsonc` 在 `apps/<id>/content/data/downloads/` 新建 `<id>.json`：`title`、`docType`（`datasheet` / `manual` / `drawing` / `certificate`）、`version`、`updated`、`file`；可选 `model`（已发布型号 id）、`gated`、`locales.<lang>.title`（长度下限见 schema 的 `downloadLocales`）。
10. `file` 指向 `apps/<id>/public/downloads/` 下文件，JSON 写 `/downloads/<file>`；缺失文件的告警/严格模式级别见 `docs/上手指南.md` §8。
11. 下载资料没有独立 SEO 字段；列表由行业配置 `sections` 映射决定（当前 `/resources/downloads/` 列全部，`/certifications/` 按 `docType=certificate` 过滤）。

## 不变量
- 字段名（`cluster` / `docType` / `tldr` / `relatedModels` …）是架构，固定不动；换行业只换枚举取值与显示标签（标签在 `apps/<id>/content/dict/domain.json`），不新增字段或改集合清单。
- 配对与文件唯一：guides/faqs 每个 slug 在每个目标语言下都必须有文件，缺一个即报错（不会拿源语言正文凑页面）；同一 slug 在同一语言下出现两个文件（如 `foo.md` 与 `en/foo.md`）报错；正文为空报错。
- 引用只写已发布条目（写 id 不写显示名；FAQ 用 slug），失效/草稿引用的分级规则见 `docs/上手指南.md` §8。
- 删除 FAQ 前先查其他 FAQ 的 `relatedFaqs` 是否引用它；删除指南/问答不影响型号本身，但会影响相关推荐区块。
- 常见失败：
  - `缺少中文版本，应新建 apps/<id>/content/data/guides/zh/xxx.md`
  - `slug「xxx」在 zh 下出现两个文件`
  - `正文为空：frontmatter 之后必须有 Markdown 内容`

## 模板
唯一模板 owner 是 `templates/guides.md`、`templates/faqs.md`、`templates/downloads.jsonc`，按 `templates/README.md` 的复制步骤与标记说明填入当前 app；模板中的 `## <小节标题>` 换成真实小节标题并补足 4–5 节，`seoTitle`/`seoDescription` 按 `seo-copy` 重写。

## 验证
- `npm run validate`（或跨 app `npm run validate:all`）：配对、空正文、引用、译文无错误，且不新增失效关系或孤儿应用告警。
- 开发态查看 `/resources/guides/`、`/resources/faq/`、`/resources/downloads/`、`/certifications/` 的各语言版本：指南导语不重复、图片正常显示、FAQ 相关问答链接到同语言条目；点击下载链接确认文件可打开。
- 写后回读 frontmatter 与正文：确认键序与模板一致、中文关系字段全空走回落、`image` 中英一致、指南无重复 `tldr` 引言、FAQ 为 2 段且正文无跨文件模板段。

## 移交
- 新增语言目录：`add-locale`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
- 资料引用的型号：`content-model`。
