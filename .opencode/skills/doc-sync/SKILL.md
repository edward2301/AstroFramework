---
name: doc-sync
description: "每次代码、内容、配置、命令、规则、技能或目录结构变更后，判定并同步应更新的文档；无文档影响时也必须说明理由。当用户说「同步文档 / 更新文档 / 文档过时 / 文档和代码不一致 / 文档颗粒度 / doc sync / docs out of date」时使用。不写内容条目（用 content-*）、不写 SEO 文案（用 seo-copy）、不执行部署（用 deploy-ops）；默认只处理单次变更，不主动扩展为全仓重构，用户明确要求全量去重/全仓对齐时先确认范围与分批方案。"
---

> 工作协议：
> 1. 先读 `AGENTS.md`、相关规则与目标文档，确认事实源。
> 2. 写入前列出将改文档与章节；涉及用户资产或大段重写时先确认。
> 3. 只改与本变更相关的 owner 层与镜像，不顺手重构其他文档。
> 4. 每次写入后立即回读，确认章节、表格与引用完整。
> 5. 完成后只报改动、验证结果与 `Docs:` 行。

# 文档同步（doc-sync）

## 目标与边界
- 负责变更后的文档归属判断、颗粒度选择、镜像收敛、关联链接维护与验证。
- 一次只处理一个逻辑变更；先分类，再决定改哪一层。用户明确要求「全量去重 / 全仓对齐」时走下方专项流程。
- 不写内容条目（去 `content-*`）、不写 SEO 文案（去 `seo-copy`）、不执行部署（去 `deploy-ops`）；用户随口说「顺便 / 就这一次」时不扩围，拆成单次变更清单让用户选。

## 事实源
文档分层与颗粒度（两类对象分开处理，业务正文**不**按文档规则指针化）：

| 层 | 文件 | 颗粒度 |
|---|---|---|
| 索引/总览 | `README.md` | 一屏定位、精选命令菜单、精简顶层目录块、部署入口、文档地图；不写逐步操作 |
| AI 入口 | `AGENTS.md` | 每次会话必知边界、精选命令表、技能与规则索引；机制细节只给指针 |
| 上手/操作 | `docs/上手指南.md` | 步骤、改哪里、报错→修法、质量门表；不写设计论证与机制实现长段 |
| 设计/取舍 | `docs/开发框架设计.md` | 为什么、约束、边界与取舍；目录树 owner；schema 只放摘要表并指向源码 |
| 运维手册 | `ops/deploy/cloudflare/{README,d1,inquiry}.md` | 可复制命令与运维事实 owner：部署/回滚/smoke/占位、D1、Secrets/Turnstile/邮件/限流 |
| 发布验收清单 | `docs/production-acceptance.md` | 发布前可勾选验收动作与人工确认项（§0–§3）；不抄命令表/CI 清单，历史实测归 git 历史 |
| 运营指标 | `docs/运营与指标.md` | 指标口径、日期化基线快照（owner 合法记录）、趋势、实验与内容节奏 |
| 无障碍清单 | `docs/a11y-checklist.md` | 无障碍检查项、走查 SOP 与记录模板；自动化门禁只放指针 |
| 架构决策 | `docs/adr/*.md` | 保留原决策日期与理由脉络；当前落地状态同步事实但只写一句结论 + 指向 owner，当前约束以设计/运维文档为准 |
| 评估记录 | `docs/源码深度复评.md` | 保留原评估基线 commit 与评分溯源；工程事实口径同步当前并指向 owner，不抄当前命令/CI 长清单 |
| 版本记录与规则 | `CHANGELOG.md` | 版本变更记录 + 文首统一版本与 SemVer 规则；保留 `## [版本]` 标题格式 |
| 运营模板说明 | `templates/README.md` | 运营内容填写模板用法、标记与文件对应；声明模板是业务示例 owner |
| 机器模板说明 | `packages/tooling/app-templates/README.md` 及 `industries/*/README.md` | 父 README 写结构、代码来源、公共维护与补齐清单并链接子 README；行业子 README 只写本模板差异并指回父级 |
| 约束卡 | `.opencode/rules/*.md` | 只写必须遵守的约束（always-on），不写论证段落或操作步骤长表 |
| 流程卡 | `.opencode/skills/*/SKILL.md` | frontmatter 触发、事实源指针、本流程步骤、本流程不变量（不重复成串）、模板、验证、移交 |
| 业务 Markdown 正文 | `apps/<id>/content/data/guides/` 与 `apps/<id>/content/data/faqs/` 下 `.md`（含 `<lang>/` 子目录） | 独立成篇的业务内容，颗粒度由 schema、`guides.ts`/`faqs.ts` 回落逻辑、`content-resources` 与 `templates/` 定义；SEO 归 `seo-copy` |
| 局部原因 | 源码文件头/JSDoc | 只解释本文件“为什么”，不复述跨文件流程 |

> 术语：取舍=为什么/边界；步骤=可执行顺序；指针=文件+章节；短回声=一句安全警告或简短菜单。
> 表内简称：`指南` = `docs/上手指南.md`，`设计` = `docs/开发框架设计.md`，`ops README` = `ops/deploy/cloudflare/README.md`，`脚本` = 行内指明的 `packages/tooling/*.mjs`。

单一事实源与允许的短回声：

| 事实 | 唯一 owner | 允许的短回声 |
|---|---|---|
| 命令/脚本 | `package.json` → `scripts` | README/AGENTS 精选命令菜单；指南 §2.2 完整表；ops README §2 发布序列 |
| 质量门与软告警/严格模式索引 | 指南 §8（实现细则为 `packages/tooling/*.mjs` 头部） | 其他文档一句指针，不重抄软告警长清单 |
| CI 执行项与分支保护 | `.github/workflows/ci.yml`（执行项）+ ops README §1（分支保护/合并阻断说明） | 指南 §8 GitHub Actions 一行摘要；其他文档只写“CI 不部署、是否阻断合并看分支保护” |
| 护栏机制/权限实现/启发式局限 | 设计 §9.4（配置事实源为各 app `opencode.json` 与 `packages/tooling/app-templates/base/files/opencode.json`） | 指南 §2.2.1 只写运营操作步骤；AGENTS 写安全边界与禁提权 |
| Node/npm | `.nvmrc` / `.node-version` / `package.json` 的 `engines` | 只写“以 `.nvmrc` / `engines` 为准”，不写数字 |
| 测试池 | `packages/tests/vitest.config.ts` | 指南 §8 一句指针 |
| SEO 长度规则 | `packages/tooling/validate-content.mjs`（无数值长度门槛）；写法约束归 `.opencode/rules/seo.md` 与 `seo-copy` | 只写「质量规则见 `packages/tooling/validate-content.mjs`」，不写数值区间 |
| 统一版本与 SemVer 规则 | `CHANGELOG.md` 文首（`npm run check:version` 校验一致性） | 一句指向 `CHANGELOG.md` 文首 |
| 行业配置结构 | `packages/core/src/config-schema.ts`（zod 唯一 owner） | `industry-types.ts` 仅转发；设计 §5.1 一句指针 |
| 行业配置值/激活点 | `apps/<id>/content/config/vertical.json` + `apps/<id>/src/data/config/load.ts` 的静态 import | `industry.config.ts` 为运行时出口（每 app 一个行业，无注册表）；指南 §10 一句指针 |
| 字典值 | `apps/<id>/content/dict/domain.json` / `common.json` | `dict/*.ts` 仅为类型与合成出口 |
| 字典结构/函数描述符 | `apps/<id>/src/i18n/dict/schema.ts` + `format.ts` | 技能一句指针 |
| 页面条目/契约 | `apps/<id>/content/pages/*.json` + `apps/<id>/src/data/pages/schema.ts` | `contract.ts` 仅 `crumbLabel()`；`page-entry` 技能 |
| 栏目列表装配 | `apps/<id>/src/lib/pages/sectionSources.ts` + 行业配置 `sections` | 指南/技能一句指针 |
| 组织/站点事实 | `apps/<id>/content/config/organization.json` / `site.json` | 适配层 `organization.ts` / `site.ts`；`site.ts` 只导出 `SITE` 与 `CATALOG_PAGE_SIZE` |
| 内容计数 | 无 owner，来自目录/`collections` | 只写名称/“见目录”，不写数字 |
| 对比表 | 设计 §5.1 + `packages/tooling/validate-content.mjs` §4 | 各文档一句“对应单元格渲染 `—`” |
| 新语言 | `.opencode/skills/add-locale/SKILL.md` | 指南 §4 索引；architecture 一句指针 |
| 目录树 | 设计 §3 | README 精简顶层目录块 |
| schema/必填译文 | `packages/content/schema.ts`（集合字段）+ `apps/<id>/content/config/vertical.json` 的 `schema.requiredTranslation`（必填译文）；`apps/<id>/src/content.config.ts` 为注入薄壳 | 设计 §5.1 字段表；技能模板标“结构示例” |
| guides/faqs 正文结构与关系回落 | `apps/<id>/src/lib/content/guides.ts` 与 `faqs.ts`（回落代码）+ `packages/content/schema.ts`；步骤/模板归 `content-resources` 与 `templates/guides.md`、`templates/faqs.md` | 关系只在默认语言文件写，非默认语言留空触发回落；`image` 语言无关需双语各写同一路径 |
| 校验规则 | `packages/tooling/*.mjs` 头部与实现 | 指南 §8 校验关表；设计 §8.4 只写取舍原因 |
| 部署/D1/询盘运行/占位 | `ops/deploy/cloudflare/README.md` / `d1.md` / `inquiry.md` | deploy-ops 只留安全红线与指针；README 一句链接 |
| 图片资产规格 | 设计 §7.5 + `packages/tooling/validate-content.mjs` §6；渲染 CSS 模式归 `ui-component` | 技能一句“四属性 + 路径规则” |
| 设计令牌与组件样式契约 | `apps/<id>/src/styles/tokens.css` / `global.css`（值）+ `ui-component`（实现模式） | 设计 §8.2 契约摘要；`site-design`/`layout-body` 写页面级指针 |
| skill 分工与决策树 / 硬编码偏离 | `.opencode/skills/framework-arch/SKILL.md`（维护权） | `.opencode/rules/architecture.md` 为只读速查镜像；AGENTS 索引一句指针；设计脚手架原则处给指针 |
| 运营填写模板 | `templates/`（各集合模板 + `vertical.json` + `README.md`，清单见 `templates/README.md`） | 指南 §6–§7 一句指针；content skill 只指向模板，不复制字段表 |
| App 机器模板 | `packages/tooling/app-templates/`（说明见 `packages/tooling/app-templates/README.md`） | 指南 §11 与 `add-app` 一句指针，区分于 `templates/` |
| 运营指标口径/基线/趋势 | `docs/运营与指标.md` | 指南一句指针；按本文 `§` 引用，不另建副本 |
| 无障碍检查项与走查 SOP | `docs/a11y-checklist.md` | 指南/验收清单一句指针 |

> 分工：owner 表按“事实”查唯一来源；变更矩阵按“变更类型”查应检查的文档。

## 冲突判定（文档问题还是代码问题）

同一事实出现两个不同值时，按以下顺序判定，**不靠猜、不两边都改**：

| 情况 | 判定 | 动作 |
|---|---|---|
| 代码/配置与文档副本冲突 | 代码/配置是 owner，文档错 | 改文档副本为指针或正确值 |
| 两个 owner 互相冲突 | 无法自动判定 | 列出两边证据问用户，不擅自选边 |
| `check-doc-sync` 第 5 项报硬编码语言判断（`'zh-CN'` / `locale === 'zh'` / 内联译文回落）且不在白名单 | 代码侧问题，非文档错 | 按 `validate-fix` 改代码（改用 `LOCALE_META` 或视图函数）；有理由的视觉分支才扩展白名单 |
| 数字计数、依赖版本等无 owner 事实 | 两边都可能写死 | 删除数字，改成指向 owner 的指针 |

机械对账结果以 `npm run check:docs` 为准；脚本只报漂移，不替人做判定。

## 全仓对齐（专项）

触发：用户说「检查对齐 / 全量去重 / 全仓对齐 / doc-sync 没生效」。默认单次变更不走本节。

1. 先列范围、目标层 owner、镜像清单、分批顺序与验证计划，写入前确认；区分正式文档与业务 Markdown 两条轨道。
2. 跑 `npm run check:docs` 并按 owner 表逐条定性；非 owner 副本中的独有事实先迁入 owner，再缩成一句指针 + 链接。
3. 只改 owner 层与镜像；同步修跨文件链接、ADR/局部 README 可达性与相互引用，避免 A 指 B、B 又指 A 且两边都无完整事实的空转循环。
4. 每批写后立即回读并跑 `npm run check:docs`，收尾按规则 6 报告并附 `check:docs` 结果。
5. 超范围项拆成单次变更清单交用户选，不静默扩围。

## 步骤
1. 判断范围与信息：默认单次变更；信息不足时一次性问清变更类型、涉及文件、是否已提交、目标文档与是否全量，不假设、不把“顺手整理”当成全量授权。
2. 分类变更：内容、页面/路由、版式、语言、命令、校验、UI、部署、依赖、技能/规则、纯重构。
3. 按变更矩阵找 owner；只改 owner 层对应颗粒度的内容，非 owner 只留允许的短回声。
4. 用 `rg` 搜索镜像事实（命令、质量门、计数、阈值、测试池、新语言清单），同步更新 owner 并把副本缩为一句指针；改校验规则时核对指南 §8 是否覆盖新增检查项（设计 §8.4 只补取舍原因）。
5. 核对所有被引用的 `§` 章节标题真实存在（注意本仓标题格式多为 `## 8. 校验关`），并检查跨文档链接双向可达。
6. 验证：跑 `npm run check:docs`；docs-only 加 `git diff --check` 与链接/§ 核对；code/config 跑质量门；涉及内容正文/路由/部署时按影响跑 `npm run validate:all`、`npm run test` 与 `npm run build` 或 `npm run build:all`。
7. 在最终报告中写 `Docs:` 行；没有文档影响也要写理由。

### 变更类型 → 文档矩阵

| 变更 | 必须检查的文档 | 颗粒度 |
|---|---|---|
| 集合/字段/必填译文 | `packages/content/schema.ts` / `vertical.json` 的 `requiredTranslation`（owner）+ 设计 §5.1 摘要表 + `templates/` 对应模板；指南 §4 一句 | 取舍 + 指针 + 模板 |
| guides/faqs 正文颗粒度/关系回落 | `guides.ts`/`faqs.ts`（代码事实）+ `content-resources` 与 `templates/guides.md`、`templates/faqs.md`（步骤/模板 owner）；`doc-sync` 归属表 | 结构规范 + 指针 |
| 静态页/条目/path/seo/nav | 指南 §5/§7、`page-entry`/`nav-footer` | 步骤 |
| 版式/Body/详情 kind | 设计 §3/§4、`layout-body`；指南 §3/§5 指向 | 取舍 + 步骤 |
| 新增语言 | `add-locale`；指南 §4 索引；architecture 一句 | 索引 + 指针 |
| 命令/构建步骤/质量门 | 指南 §2.2（命令）与 §8（质量门）；README/AGENTS 精选命令菜单；设计 §8.4 原因；ops README §2 序列 | owner + 短回声 |
| 校验规则/脚本节号 | `packages/tooling/*.mjs`；指南 §8；设计 §8.4 原因说明；`validate-fix` 报错表 | owner + 索引 |
| UI token/组件/断点 | `tokens.css`/`global.css`；`ui-component`；设计 §8.2 摘要；指南 §5 | 取舍 + 步骤 |
| 部署/Cloudflare/D1 | 部署 README；README 部署节；各 app 的 `apps/<id>/wrangler.toml`；`apps/<id>/public/_headers` 与 `apps/<id>/public/_redirects` | 运维命令 |
| app 注册表 / app 模型 | `packages/core/src/app-registry.ts`；设计 §1.2；`add-app` skill；`appIds()` = 已登记 app 清单 | owner + 指针 |
| 依赖/Node/Vitest | `package.json`/`engines`、`packages/tests/vitest.config.ts`；文档只写文件指针 | 指针，不写值 |
| 新技能/规则 | 新 `SKILL.md` / `.opencode/rules/*.md`、AGENTS.md 索引（skill 移交章节归 `framework-arch`） | 流程 + 索引 |
| 架构决策/决策树/硬编码偏离 | `framework-arch` + 对应 skill 移交 | 路由 + 指针 |
| 纯重构/格式 | 通常无；报告 `Docs: no change — 原因` | 无 |
| 文档修正 | 目标文档 + 入站引用 + 章节号 | 按目标层 |
| 重命名/移动/删除 | 目标文档 + 入站链接 / `§` 引用 + AGENTS.md 索引 | 全量检查 |
| 其他/无法分类 | 不猜；列 2–3 个候选 owner + 需读事实源，问一次 | 先确认 |

## 不变量
- 规则强度：**必须** = 阻断交付；**严禁** = 不得出现；**建议** = 优先但不阻断。
- **必须**：同一事实只有一个 owner；其他文档只放指针或一句安全警告，不复制整表/数值/代码。代码/配置 owner 优先，文档无法确认时标 `待确认` 并列出需读源文件，不编造。
- **严禁**：写死数字计数；写 SEO 数值门槛；在流程卡复制可执行代码；把设计取舍写进指南、把操作步骤写进约束卡或索引页。
- **必须**：对比表不匹配说“对应单元格渲染 `—`”，不说“空列”；引用校验器原始报错时保留原文。
- **必须**：跨文件 `§` 引用必须带 Markdown 链接或完整反引号路径（如 `[上手指南](上手指南.md) §8` 或 `` `docs/上手指南.md` §8 ``），禁止裸写易误读成本文的“质量门见 §8”；同一文件内部引用写“本文 §x”或“见 §x”（本文确有该节），改章节号时同步全部入站引用。
- **必须**：新增/修改技能或规则时，更新 `AGENTS.md` 的技能/规则索引。
- **必须**：文档修正不得改变代码行为；涉及 `apps/<id>/public/`、`apps/<id>/content/**` 内容资产改动时先确认路径与范围。
- **必须**：超范围请求礼貌拒答并指回对应技能或单独确认；错误前提先给风险/反例，再按事实源判断，不迎合。
- **建议**：收尾只给一个具体下一步；多轮只报增量，不重复已交付内容。
- 常见失败：只改 README 漏掉指南/设计/运维 owner；把独有事实删丢而不是先迁入 owner；副本改成指向空处的循环指针；引用已改名的 `§`；报告漏写 `Docs:`。

## 模板
最终报告固定使用 `.opencode/rules/ai-collaboration.md` 规则 6 的 5 行格式（`改动` / `检查` / `验证` / `遗留` / `Docs:`），本技能不另设第二套报告模板。

- **正例**：改 `packages/tests/vitest.config.ts` → 更新指南 §8 测试行（如有）与镜像指针，`Docs: updated — docs/上手指南.md §8`。
- **反例**：只改 `README.md` 漏掉指南 §8 或 AGENTS；副本没查 owner 就直接两边各改一份；只写“文档没问题”不写 `Docs:`。

## 验证
- **必跑**：`npm run check:docs`（含 `check-doc-sync.mjs` 与 `check-skills.mjs`，检查项以两脚本头部为准；退出码 1 先修再交）。`check-doc-sync` 挂在 `astro:build:start`，`check-skills` 不随构建运行，须显式跑。
- docs-only 附加：`git diff --check`、相对链接目标存在、跨文件与本文 `§` 均可解析、无 A↔B 空转互指。
- 内容正文/结构变更附加：`npm run validate:all`（配对、引用、图片与 SEO 检查）与 `npm run test`；涉及渲染/路由时跑 `npm run build` 或 `npm run build:all`。
- code/config 变更附加：`npm run validate && npm run check && npm run test`，涉及命令/路由/部署时加 `npm run build`。
- 新技能：确认 `AGENTS.md` 技能索引已含其反引号名（由 `check-skills` 校验）。

## 移交
- 全站架构/skill 分工/硬编码偏离：`framework-arch`。
- 内容录入：`content-model` / `content-category` / `content-application-case` / `content-resources`。
- SEO 文案：`seo-copy`。
- 校验失败：`validate-fix`。
- 部署/D1：`deploy-ops`。
- 新增技能或规则：本技能负责更新 `AGENTS.md` 索引（skill 移交章节归 `framework-arch`）。
