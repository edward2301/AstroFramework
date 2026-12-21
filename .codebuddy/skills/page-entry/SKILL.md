---
name: page-entry
description: "新增、修改或删除静态页与两段式栏目条目（path、seo、nav、section content）。当用户说「加一个页面 / 新增栏目页 / page entry / 加一栏」时使用；新版式用 layout-body，只调导航顺序用 nav-footer，独立 SEO 文案用 seo-copy。"
---

> 工作协议：通用规则见 `.codebuddy/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# 静态页与栏目条目（page entries）

## 目标与边界
- 负责 `apps/<id>/content/pages/<name>.json` 与 `apps/<id>/src/data/pages/index.ts` 的登记。
- 静态页路由、导航、sitemap、SEO 校验由条目自动派生，不写 `getStaticPaths`。
- 不新增版式（去 `layout-body`），不调整已有导航顺序（去 `nav-footer`）。

## 事实源
- 契约：`apps/<id>/src/data/pages/schema.ts` 的 zod `pageSchema`（`PageDef` 唯一 owner），`contract.ts` 保留 `crumbLabel()` 等类型转发。
- 汇总：`apps/<id>/src/data/pages/index.ts`（显式静态 import JSON + `safeParse` + `PAGES`）。
- 装配：`apps/<id>/src/lib/pages/static.ts` 的 `switch (def.layout)`；栏目列表走 `apps/<id>/src/lib/pages/sectionSources.ts` + 行业配置 `sections`。
- 路由常量：`apps/<id>/src/data/routes.ts`。
- 校验：`packages/tooling/validate-content.mjs` 第 1 节（路径/SEO/导航 order）。
- 参照样本：`apps/<id>/content/pages/applications.json`、`resources-guides.json`。

## 步骤
1. 选 layout：`home`、`products`、`quote`、`section`、`notFound`。栏目页（含关于页）用 `section` 并写 `content.heading/intro/current`；原 about 版式已移除。
2. 新建 `apps/<id>/content/pages/<name>.json`（纯数据，无 import、无包装函数）；形状由 `pageSchema` 的 `safeParse` 在加载期校验。
3. `path` 必须小写、以 `/` 开头结尾；去尾斜杠后不得与现有条目重复。
4. `seo` 必须写全 `Locale` 的 `title` 与 `description`；按 `seo-copy` 的规则自检。
5. 需要进导航才写 `nav`（`main` 主导航、`footer` 页脚某栏，`order` 写占位值）；导航顺序调整与 order 冲突消解交 `nav-footer`。
6. 在 `apps/<id>/src/data/pages/index.ts` 加一行 `import xRaw from '@astro-framework/content/pages/<name>.json' with { type: 'json' }` 与 `PAGES` 中一项 `x: load(xRaw, 'x')`。
7. 若栏目要列某个集合，在行业配置 `apps/<id>/content/config/vertical.json` 的 `sections` 按 `path` 登记一段（collection / fields / href / metrics）；未登记会在构建期报错。`static.ts` 不改。
8. 仅当其他代码需要链接到新页面时，才在 `apps/<id>/src/data/routes.ts` 的 `ROUTES` 加 key（`ROUTES` key 归本技能；`detailPath` 归 industrial-design 决策、layout-body 接线，不要在此改 `detailPath`）。
9. 跑 `npm run validate` 与 `npm run check`；开发态看两个语言 URL、导航、页脚与面包屑。

## 不变量
- `path` 必须匹配 `^/$|^/[a-z0-9-]+(/[a-z0-9-]+)*/$`，去尾斜杠后唯一。
- `seo` 不缺语言；`pageSeo()` 运行时缺语言会抛错。
- `main` order 全局唯一；`footer` order 在各自 column 内唯一。
- `draft: true` 不建路由、不进导航，但**仍参与 path/SEO/order 校验**。
- `notFound` 条目必须保持发布；默认语言 404 由 `pages/404.astro` 单独产出。
- 一个页面一个文件；`contract.ts` 不放页面文案。
- 改已有 `path` 是破坏性变更：先规划旧路径 301（`_redirects`）与站内链接更新，再改。
- 删除页面前先查导航/页脚与站内链接引用；不要留下断链。
- 常见失败：
  - `路径 ... 格式不合法：须以 / 开头与结尾，段内只允许小写字母、数字与连字符`
  - `路径 ... 与 ... 重复（去除尾斜杠后相同）`
  - `主导航 order 30 与 ... 重复，顺序将取决于声明顺序`

## 模板（`apps/<id>/content/pages/<name>.json`）
```json
{
  "path": "/new-section/",
  "layout": "section",
  "nav": {
    "main": { "order": 55, "label": { "en": "New Section", "zh": "新栏目" } },
    "footer": { "column": "resources", "order": 40, "label": { "en": "New Section", "zh": "新栏目" } }
  },
  "seo": {
    "en": { "title": "<按 seo-copy 规则撰写>", "description": "<按 seo-copy 规则撰写>" },
    "zh": { "title": "<按 seo-copy 规则撰写>", "description": "<按 seo-copy 规则撰写>" }
  },
  "content": {
    "en": { "heading": "New Section", "intro": "<定位段>", "current": "<当前状态段>" },
    "zh": { "heading": "新栏目", "intro": "<定位段>", "current": "<当前状态段>" }
  }
}
```
模板只展示结构；SEO 占位文本必须按 `seo-copy` 重写，`order` 必须与现有导航避让。

**完成后报告**：格式见 `.codebuddy/rules/ai-collaboration.md` rule 7（含 `Docs:` 行），此处不复制。

## 验证
- `npm run validate`：路径、SEO、导航 order 无错误。
- `npm run check`：`PageDef` 联合与 props 类型通过。
- `npm run test`：`packages/tests/nav.test.ts` 通过；新增导航项时同步预期。
- 开发态检查 `/new-section/` 与 `/zh/new-section/`、Header/Footer 落点、面包屑。
- 若接了集合列表，确认列表非空或空状态正常。
- 写后回读 entry，确认 seo/content 两种语言都完整。

## 移交
- 新版式或 Body：`layout-body`。
- 导航顺序/页脚列：`nav-footer`。
- 独立 SEO 文案：`seo-copy`。
- 校验/构建报错：`validate-fix`。
- 旧路径 301：`_redirects` 与 `model-redirects.mjs`（build-guard 构建期生成，脚本问题去 `validate-fix`）。
