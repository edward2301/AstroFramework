---
name: add-locale
description: "新增语言（第三种及以后）并完成全站接入：routing、UI 字典、内容译文、页面 seo、404 规则与测试。当用户说「加日语 / 加德语 / 新增语言 / third locale / 多语言扩展」时使用；只补单条内容译文用对应 content-*，只改导航标签用 nav-footer。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 这是跨全站改动：先列出将改文件与内容范围，等用户确认后再写。
> 2. 按清单逐项完成，不跳过测试与部署规则。

# 新增语言

## 目标与边界
- 负责把新语言接入路由、UI 字典、内容译文、页面 SEO、404 规则与测试。
- 路由分发器、`[lang]/404.astro`、build-guard、sitemap、hreflang 都按 `LOCALES` 自动跟随，不需要改第二套清单。
- 不负责单条内容日常维护（去 `content-*`），不负责导航顺序（去 `nav-footer`）。

## 事实源
- 语言与路径 owner：`packages/core/src/routing.ts`（`LOCALES`、`LOCALE_PREFIX`、`LOCALE_LABELS`、`LOCALE_META`、`localizePath` 等；`LOCALE_META` 的 `addressSeparator` / `colon` 供页脚与表单等直接读取）。
- UI 字典：文案在 `apps/<id>/content/dict/{common,domain}.json`；结构/加载在 `apps/<id>/src/i18n/`（`ui.ts` 为合并出口，`UI: Record<Locale, Dict>`）。
- 内容 schema 与必填译文：`packages/content/schema.ts` + 各 app `content/config/vertical.json` 的 `schema.requiredTranslation`（`apps/<id>/src/content.config.ts` 为薄壳，语言枚举来自 `LOCALES`）。
- 页面条目与组织信息：`apps/<id>/content/pages/*.json`、`apps/<id>/content/config/organization.json`。
- 部署规则与测试：`apps/<id>/public/_headers`、`apps/<id>/public/_redirects`、`packages/tests/`（具体测试文件见步骤 7）。

## 步骤

**动手前一次性确认：**
1) 目标语言代码、URL 前缀、显示名与 `htmlLang`？
2) 翻译全部已发布内容，还是先以草稿处理未译条目？
3) 是否包含 guides/faqs 的 `<lang>/` 文件？
4) 是否同步 `_headers`/`_redirects` 与测试断言？
用户答齐再写；缺项不猜。

1. 在 `packages/core/src/routing.ts` 扩充 4 个映射（结构字段见下方「模板」说明，照现有 `en`/`zh` 条目形状补齐）：`LOCALES` 数组加语言码；`LOCALE_PREFIX`、`LOCALE_LABELS`、`LOCALE_META` 各加对应键（都是 `Record<Locale,…>`，漏加编译报错）。
2. 补 `apps/<id>/content/dict/domain.json` 与 `common.json`：补整份新语言字典，键集合与数组长度与既有语言一致（`ui.ts` 的 `Record<Locale, Dict>` 会强制检查）。
3. 内容译文（必填键以 `schema.requiredTranslation` 和 schema 为准）：
   - 参数型集合（models / categories / applications / cases）：每个已发布条目补 `locales.<lang>` 必填字段（`about` 单例补其要求的 `responseValue` / `responseLabel` / `sections` 各段字段），不要整块缺译；
   - guides / faqs：建 `apps/<id>/content/data/<集合>/<lang>/<slug>.md` 一一对应文件；**新语言文件同样遵守关系字段留空触发回落、`image` 与默认语言写同路径**（规则见 `docs/开发框架设计.md` §5.4 与 `content-resources`）；
   - downloads：按需补 `locales.<lang>.title`。
4. 页面条目：给 `apps/<id>/content/pages/*.json` 的 `seo` 及存在的 `heading` / `crumb` / `nav.label` / `fallbackLabel` 补新语言（`pageSchema` 按 `LOCALES` 生成的语言键在加载期校验）。
5. `organization.json`：按需补 `locales.<lang>` 的描述与地址（该字段缺省回落英文）；多语言格式分隔符已在步骤 1 的 `LOCALE_META` 配好，组件无需改。
6. 部署规则：`apps/<id>/public/_headers` 为新前缀 404 补两条 `no-store`；`apps/<id>/public/_redirects` 补两条 301（写法见下方模板）。
7. 测试核对：
   - `packages/tests/routing.test.ts` 与 `packages/tests/dict.test.ts` 按 `LOCALES`/`LOCALE_META` 派生，核对自动纳入无遗漏；
   - `packages/tests/nav.test.ts`、`packages/tests/sectionSources.test.ts`、`packages/tests/visual/templates.spec.ts` 含显式 `en`/`zh` 断言，按需扩展；`check-doc-sync` 第 5 项扫描白名单外硬编码 `'zh-CN'` 或 `locale === 'zh'`（按 `doc-sync` 冲突判定处理）。
8. 跑下方验证清单。

## 不变量
- `Record<Locale,…>` 漏项靠编译期失败暴露，禁止用 `any` 或把字段改可选绕过；不要手写第二套语言清单（路由、404 生成、sitemap、hreflang 跟随 `LOCALES`）。
- 参数型缺 `locales.<lang>` 必填块与正文型缺 `<lang>/<slug>.md` 都由校验判错，不拿源语言正文凑页；`check-links` 也要求每种语言有配对页面（确属单语言页须按规则登记豁免，见指南 §8）。
- `_headers` / `_redirects` 的新语言规则不会被 TS 编译检查，漏配只会在上线后表现为 404 缓存固化或 `/404.html` 直访返回 200——必须人工核对。
- 常见失败：
  - 编译报错某语言键 missing：routing 或 UI `Record<Locale,…>` 漏项；
  - `缺少<语言>版本，应新建 .../<lang>/xxx.md` 或 `[链接检查] 缺少语言版本`：补对应语言文件/译文。

## 模板
**1. `packages/core/src/routing.ts` 需同步扩充的字段结构**（不复制整段实现，按文件内现有 `en`/`zh` 行照格式追加）：

| 导出项 | 新语言键应补的值 | 说明 |
|---|---|---|
| `LOCALES` | 语言代码字符串（如 `ja`） | 默认语言保持在首位约定以 `routing.ts` 现有常量为准 |
| `LOCALE_PREFIX` | 默认语言为空串，其余为 `/<lang>` 形式前缀（如 `/ja`） | 与 URL 目录前缀一致 |
| `LOCALE_LABELS` | 语言自语言显示名（如 `日本語`） | 语言切换器文案 |
| `LOCALE_META` | `{ htmlLang, ogLocale, addressSeparator, colon }` 四个字符串字段 | `htmlLang` 供 `<html lang>` 与 sitemap locales；分隔符供地址/字段排版 |

**2. `apps/<id>/public/_headers`（把 `ja` 换成新语言前缀）**：
```text
/ja/404.html
  Cache-Control: no-store
/ja/404/index.html
  Cache-Control: no-store
```

**3. `apps/<id>/public/_redirects`（与 `apps/<id>/astro.config.mjs` 的 trailingSlash 策略保持一致）**：
```text
/ja/404.html  /ja/  301
/ja/404/index.html  /ja/  301
```
配置模板只展示单语言写法；路径前缀、显示名、`htmlLang` 按新语言替换。

## 验证
- `npm run validate`、`npm run check`、`npm run test:all` 通过（译文、类型与全 app 测试断言）。
- `npm run build`（或跨 app `npm run build:all`）与 `npm run check-links` 通过：404 复制、内链与语言配对无缺失。
- 抽查产物新前缀首页、一个详情页、`dist/` 下 `<prefix>/404.html` 与 sitemap；部署后核对 `_headers`/`_redirects` 两条 404 规则生效。
- 写后回读 `routing.ts`、两个字典 JSON 与新语言内容目录，确认键集合和数组长度一致。

## 移交
- 批量内容翻译：对应 `content-model` / `content-category` / `content-application-case` / `content-resources`。
- 页面条目结构：`page-entry`。
- 导航标签：`nav-footer`。
- UI 字典（ui.ts）文案：`ui-component`。
- SEO 文案：`seo-copy`。
- 部署与自定义域：`deploy-ops`。
