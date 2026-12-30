---
name: validate-fix
description: "解读并修复 npm run validate、build、check-links、check:docs 的失败。当用户说「校验失败 / 构建报错 / 断链 / 缺译 / validate error / 构建不过 / 文档对账失败 / 文档漂移」时使用；内容改写回到对应 content-*，SEO 文案回 seo-copy，不得通过删校验或滥用例外绕过。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 先复现，再只读第一条错误；不要一次改全部。
> 2. 报告按 `.opencode/rules/ai-collaboration.md` 规则 6 的格式给出命令、错误、修复与复验结果及 `Docs:` 行。

# 校验与构建失败诊断

## 目标与边界
- 负责把 `npm run validate`、`npm run build`、`npm run check-links`、`npm run check:redirects`、`npm run check:css`、`npm run check:docs` 的失败定位到责任技能与文件，并做最小修复与复验。
- 不负责大规模内容改写（去 `content-*`），不负责未经方案确认重设校验规则。

## 事实源
- 内容体检与软告警分级：`packages/tooling/validate-content.mjs` 头部 + `docs/上手指南.md` §8（质量门索引 owner）。
- 构建守卫与执行阶段：`packages/tooling/build-guard.mjs`（各阶段跑哪些守卫见 `docs/上手指南.md` §8）。
- 链接与 301：`packages/tooling/check-links.mjs`（`PENDING_ROUTES`、`SINGLE_LOCALE_ROUTES`）、`packages/tooling/model-redirects.mjs`、`packages/tooling/check-redirects.mjs`。
- 文档对账与 skill 自检：`packages/tooling/check-doc-sync.mjs` 与 `packages/tooling/check-skills.mjs` 头部（检查项清单以此为准）。
- 命令表与排查手册：`package.json`、`docs/上手指南.md` §2.2 与 §9。

## 步骤
1. 原样复现失败命令，记录完整命令与第一条错误原文；不要先猜。
2. 判断失败阶段（内容体检 / 类型 / 单测 / 链接与样式 / 域名守卫 / 文档对账或 skill 自检），按下表定位责任技能与文件。
3. 做最小修复，一次只改一个变量；重跑同一命令，通过后再按下方验证跑质量门。
4. 若判断规则本身不合理，单独提脚本改动方案与测试，不静默改校验器。

### 错误路由表

| 错误 / 现象 | 去这里 |
|---|---|
| `Node.js vX is not supported by Astro` | `nvm use`（版本见 `.nvmrc`），不是代码问题 |
| 构建收尾 `Assertion failed: ... async.c` 且退出码 0 | Node 24 Windows libuv 退出噪音，判定见 `docs/上手指南.md` §9；退出码非 0 或守卫日志缺失才按错误继续查 |
| `标题与 ... 重复` / `缺少 seoTitle/seoDescription` / 填充桩 / 占位词 | `seo-copy` |
| `对比表列 ... 在 specs 中缺少对应参数 id` | `content-category` + `content-model` |
| `缺少中文译文` / `译文缺少字段` | 对应 `content-*`；新语言用 `add-locale` |
| `缺少中文版本，应新建 .../zh/xxx.md` / 正文为空 | `content-resources` |
| `型号编码 ... 与文件名 ... 不一致` / 型号与品类 id 冲突或非法 slug | `content-model`（型号 id 是全局 URL 段） |
| 旧型号 URL 404 或 301 缺失 | 查 `packages/tooling/model-redirects.mjs` 与构建生成的 `dist/_redirects`（不手工改 dist） |
| `category / replacement / recommended / config 引用 ... 不存在` | 对应 `content-*` |
| `图片 ... 在 public/ 下不存在` 或 `<img> 缺少 width, height, alt, loading` | 前者 `content-model` / `content-category`，后者 `ui-component` / `layout-body`（图片规则见 `docs/开发框架设计.md` §7.5） |
| `孤儿图片` / `未用资料`（未引用告警） | 挂到真实内容条目或经确认删除多余资产；告警级别见指南 §8 |
| `指南 ... 缺少 updated 字段` | `content-resources`（补真实编辑日期 `updated`，影响 lastmod） |
| `noindex` 页输出 canonical/hreflang 或唯一 h1/hreflang 异常 | `seo-copy` / `deploy-ops`：核对 `SEO.astro` 的 noindex 分支、`routing.ts` 与 `site.json` |
| `路径 ... 格式不合法` / `order ... 重复` | `page-entry` / `nav-footer` |
| `[链接检查] 站内链接目标不存在` / `缺少语言版本` | 修源文件链接或补页面/译文；仅确属计划内或单语言才按规则登记 `PENDING_ROUTES` / `SINGLE_LOCALE_ROUTES` |
| `[文档对账] ... 硬编码计数 / 写死依赖版本` | 改文档为 owner 指针（规则见 `doc-sync`） |
| `[文档对账] ... 命令表缺少 npm run ...` | 同步 `docs/上手指南.md` §2.2 完整命令表，README/AGENTS 表格只保留其子集 |
| `[文档对账] ... 引用不存在的仓库路径` / `相对链接...` | 修正文档路径/链接并补入站引用；先确认目标是否已改名或删除 |
| `[文档对账] ... 迁移清单缺少` | 在 `ops/setup-cloudflare.sh` 与 `ops/deploy/cloudflare/d1.md` 登记新迁移 `.sql` |
| `[文档对账] ... 硬编码 zh-CN / 写死 locale` | 改用 `packages/core/src/routing.ts` 的 `LOCALE_META` 或 `localize.ts` 视图函数 |
| `[文档对账] ... 过期短语 / 禁用 token` | 优先直接改写为 owner 指针或删掉；注意两者豁免词不同：`过期短语` 认「已移除/历史/~~」等行级说明，而 `禁用 token` 只豁免含「已数据化」或 `~~` 的行（写「已移除」照样报错），不要靠文字绕过机械检查 |
| `[文档对账] ... [vars] 不得声明 Secret 同名键` | 从 `apps/<id>/wrangler.toml` 的 `[vars]` 删敏感键，改 Pages Secrets 或本地 `.dev.vars`（见 `ops/deploy/cloudflare/inquiry.md`） |
| `[skill 自检]` frontmatter / 触发词重复 / 移交或决策树闭合 / 路径报错 | `doc-sync` 或 `framework-arch`（按归属）：改 frontmatter 引号/触发短语、`## 移交` 或 `framework-arch` 决策树表、反引号路径 |
| `[seo] ... 未配置 site` / 域名守卫 | `deploy-ops`（改对应 app `astro.config.mjs` 的 `site`） |
| TypeScript 报错（props/联合类型） | 改代码的 `layout-body` / `ui-component` / `page-entry` |
| `npm run lint` 报未使用变量 / astro / TS 规则 | 按 `eslint.config.js` 提示清理未用导入或按约定处理 |

## 不变量
- 不编辑 `dist/` 产物；链接检查读产物，修源文件后必须重新构建复验。
- 不删除、不弱化校验规则；规则缺陷先提方案。警告默认不阻断构建，不要为了消警告改坏内容（如删掉 `image` 字段让页面少图）。
- `PENDING_ROUTES` 只用于已确认的计划内页面并注明移除时机；`SINGLE_LOCALE_ROUTES` 只用于确属单语言的页面，不拿来跳过翻译。
- 一次只改一个变量，不把 SEO、内容、导航混在一次修复里。

## 模板
交付修复说明时用 `.opencode/rules/ai-collaboration.md` 规则 6 的 5 行格式，其中 `检查` 写责任技能与首个错误原文，`验证` 写清「原失败命令 + 回归命令」的实际结果（示例结构）：`原命令 npm run <失败脚本> 已由 exit 1 转为 exit 0；复验 npm run validate && npm run check && npm run test 通过`。涉及产物链接时在复验中加 `npm run build` / `npm run check-links`。

## 验证
- 原失败命令通过，且按 `docs/上手指南.md` §8 复验相关质量门通过。
- 涉及产物链接时 `npm run build` 与 `npm run check-links` 通过。
- `git diff --stat` 只包含预期源/文档文件、不含 `dist/`；写后回读被改文件，确认无重复键、缺语言或新断链。

## 移交
- 内容数据：`content-model` / `content-category` / `content-application-case` / `content-resources`。
- SEO 文案：`seo-copy`。
- 页面/导航：`page-entry` / `nav-footer`。
- 样式/组件：`ui-component`。
- 版式/Body：`layout-body`。
- 语言接入：`add-locale`。
- 发布/域名：`deploy-ops`。
