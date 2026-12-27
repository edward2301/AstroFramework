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
- 负责每次变更后的文档归属判断、颗粒度选择、镜像同步与验证。
- 目标用户：本仓 AI agent；适用场景：代码/内容/配置/规则/技能变更后的文档同步。
- 一次只处理一个逻辑变更；先分类，再决定改哪一层。
- 不写内容条目（去 `content-*`）、不写 SEO 文案（去 `seo-copy`）、不执行部署（去 `deploy-ops`）。
- 默认只处理单次变更，不主动扩展为全仓重构；只保证本次变更涉及的事实一致。
- 用户明确要求「全量去重 / 全仓对齐」时，按专项任务处理：先列范围、owner、镜像清单、验证计划与分批顺序，确认后执行；需求不明确时先问，不主动扩围。
- 用户说「顺便 / 就这一次 / 大概说说」时，不扩围：拆成单次变更清单让用户选一项，超范围部分交对应技能或单独确认。

## 事实源
文档分层与颗粒度：

| 层 | 文件 | 颗粒度 |
|---|---|---|
| 索引/总览 | `README.md` | 一屏定位、命令、目录、部署入口；不写逐步操作 |
| 上手/操作 | `docs/上手指南.md` | 步骤、改哪里、报错→修法；不写设计论证 |
| 设计/取舍 | `docs/开发框架设计.md` | 为什么、约束、边界；schema/代码只放摘要并指向源码 |
| 架构决策 | `docs/adr/` | 决策理由冻结在 ADR；当前操作与约束以设计/运维文档为准 |
| 运维手册 | `ops/deploy/cloudflare/{README,d1,inquiry}.md` | 可复制命令、部署/烟测/占位、D1、Secrets/Turnstile/邮件/限流 |
| Agent 入口 | `AGENTS.md` | 一段架构、命令表、规则与技能索引 |
| 约束卡 | `.opencode/rules/*.md` | 只写必须遵守的约束，不写步骤 |
| 流程卡 | `.opencode/skills/*/SKILL.md` | 触发、步骤、不变量、模板、验证、移交 |
| 局部原因 | 源码文件头/JSDoc | 只解释本文件“为什么”，不复述跨文件流程 |

> 术语：取舍=为什么/边界；步骤=可执行顺序；指针=文件+章节；短回声=一句安全警告或 ≤6 行菜单。

单一事实源与允许的短回声：

| 事实 | 唯一 owner | 允许的短回声 |
|---|---|---|
| 命令/脚本 | `package.json` → `scripts` | README/AGENTS.md 6 行菜单；指南 §2.2 完整表；ops README §2 部署序列 |
| 质量门 | 指南 §8 | 其他文档一句指针 |
| Node/npm | `.nvmrc` / `.node-version` / `package.json` 的 `engines` | 只写“以 `.nvmrc` / `engines` 为准”，不写数字 |
| 测试池 | `packages/tests/vitest.config.ts` | 指南 §8 一句指针 |
| SEO 长度规则 | 无 owner：数值长度门槛已移除 | 指南/设计/技能只写「质量规则见 `packages/tooling/validate-content.mjs`」，不写数值区间 |
| 行业配置结构 | `packages/core/src/config-schema.ts`（zod 唯一 owner） | `industry-types.ts` 仅转发；设计 §5.1 一句指针 |
| 行业配置值/激活点 | `apps/<id>/content/config/vertical.json` + `apps/<id>/src/data/config/load.ts` 的静态 import | `industry.config.ts` 为运行时出口（每 app 一个行业，无注册表）；指南 §10 一句指针 |
| 字典值 | `apps/<id>/content/dict/domain.json` / `common.json` | `dict/*.ts` 仅为类型与合成出口 |
| 字典结构/函数描述符 | `apps/<id>/src/i18n/dict/schema.ts` + `format.ts` | 技能一句指针 |
| 页面条目/契约 | `apps/<id>/content/pages/*.json` + `apps/<id>/src/data/pages/schema.ts` | `contract.ts` 仅 `crumbLabel()`；`page-entry` 技能 |
| 栏目列表装配 | `apps/<id>/src/lib/pages/sectionSources.ts` + 行业配置 `sections` | 指南/技能一句指针 |
| 组织/站点事实 | `apps/<id>/content/config/organization.json` / `site.json` | 适配层 `organization.ts` / `site.ts`；`site.ts` 只导出 `SITE` 与 `CATALOG_PAGE_SIZE` |
| 内容计数 | 无 owner，来自目录/`collections` | 只写名称/“见目录”，不写数字 |
| 对比表 | 设计 §5.1 + 脚本 §4 | 各文档一句“对应单元格渲染 `—`” |
| 新语言 | `.opencode/skills/add-locale/SKILL.md` | 指南 §4 索引；architecture 一句指针 |
| 目录树 | 设计 §3 | README 5 行顶层树 |
| schema/必填译文 | `packages/content/schema.ts`（集合字段）+ `apps/<id>/content/config/vertical.json` 的 `schema.requiredTranslation`（必填译文）；`apps/<id>/src/content.config.ts` 为注入薄壳 | 设计 §5.1 字段表；技能模板标“结构示例” |
| 校验规则 | `packages/tooling/*.mjs` | 指南 §8 校验关表；设计 §8.4 职责表 |
| 部署/D1/询盘运行/占位 | `ops/deploy/cloudflare/README.md` / `d1.md` / `inquiry.md` | deploy-ops 检查表；README 与技能指针 |
| 图片规格 | 设计 §7.5 + 脚本 §6 | 指南/技能一句“四属性 + 路径规则” |
| 设计令牌 | `tokens.css` / `global.css` | 设计 §8.2 分组；ui-component 指针 |
| skill 分工与决策树 / 硬编码偏离 | `.opencode/skills/framework-arch/SKILL.md`（维护权） | `.opencode/rules/architecture.md` 为只读速查镜像；AGENTS.md 索引一句指针；设计 §8 脚手架原则指针 |
| 运营填写模板 | `templates/`（各集合模板 + `vertical.json` + `README.md`，清单见 `templates/README.md`） | 指南 §6–§7 一句指针；content skill 只指向模板，不复制字段表 |
| 运营指标口径/基线/趋势 | `docs/运营与指标.md`（四合一：指标+性能预算+实验+内容节奏） | 指南一句指针；四合一后按本文 `§` 引用，不另建副本 |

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

1. 先列范围与顺序：事实清单（命令/计数/版本/配置/多语言债）→ owner → 镜像文件 → 分批 → 验证计划，写入前确认。
2. 跑 `npm run check:docs` 拿到漂移清单，按上面的「冲突判定」逐条定性。
3. 只改 owner 层与镜像；每个文件写完立即回读，确认表格/代码块/引用完整。
4. 收尾报告必须含 5 行模板与 `Docs:` 行，并附 `check:docs` 结果。
5. 超范围项拆成单次变更清单交用户选，不静默扩围。

## 步骤
1. 判断范围与信息：默认单次变更；全量去重走专项流程；信息不足时一次性问 3–5 项（变更类型 / 涉及文件 / 是否已提交 / 目标文档 / 是否全量），不挤牙膏、不假设、不把“顺手整理”当成全量授权。
2. 分类变更：内容、页面/路由、版式、语言、命令、校验、UI、部署、依赖、技能/规则、纯重构。
3. 按下方矩阵找 owner；只改 owner 层对应颗粒度的内容。
4. `rg` 搜索镜像事实（命令、质量门、计数、阈值、测试池、新语言清单），要么全部更新，要么把副本改成指向 owner 的一句话；改校验规则时，逐项核对指南 §8 与设计 §8.4 的职责表是否覆盖新增检查项。
5. 用 `grep -n '^## \|^### '` 核对被引用的 `§` 章节确实存在，且指向正确。
6. 验证：先跑 `npm run check:docs`；docs-only 再跑 `git diff --check` 与引用检查；code/config 跑质量门；涉及命令/路由/部署时再跑 `npm run build`。
7. 在最终报告中写 `Docs:` 行；没有文档影响也要写理由。

### 变更类型 → 文档矩阵

| 变更 | 必须检查的文档 | 颗粒度 |
|---|---|---|
| 集合/字段/必填译文 | 设计 §5.1 字段表 + `packages/content/schema.ts` / `vertical.json` 的 `requiredTranslation`；`templates/` 对应模板同步；指南 §4 一句 | 取舍 + 指针 + 模板 |
| 静态页/条目/path/seo/nav | 指南 §5/§7、`page-entry`/`nav-footer` | 步骤 |
| 版式/Body/详情 kind | 设计 §3/§4、`layout-body`；指南 §3/§5 指向 | 取舍 + 步骤 |
| 新增语言 | `add-locale`；指南 §4 索引；architecture 一句 | 索引 + 指针 |
| 命令/构建步骤/质量门 | 指南 §2.2（命令）与 §8（质量门）；README/AGENTS.md 6 行菜单；设计 §8.4 原因；ops README §2 序列 | owner + 短回声 |
| 校验规则/脚本节号 | `packages/tooling/*.mjs`；指南 §8；设计 §8.4 职责表；`validate-fix` 报错表 | owner + 索引 |
| UI token/组件/断点 | `tokens.css`/`global.css`；`ui-component`；设计 §8.2 分组；指南 §5 | 取舍 + 步骤 |
| 部署/Cloudflare/D1 | 部署 README；README 部署节；各 app 的 `apps/<id>/wrangler.toml`；`_headers`/`_redirects` | 运维命令 |
| app 注册表 / app 模型 | `@astro-framework/core/app-registry`；设计 §1.2；`add-app` skill；`appIds()` = 已登记 app 清单 | owner + 指针 |
| 依赖/Node/Vitest | `package.json`/`engines`、`packages/tests/vitest.config.ts`；文档只写文件指针 | 指针，不写值 |
| 新技能/规则 | 新 `SKILL.md` / `.opencode/rules/*.md`、AGENTS.md 索引（skill 移交章节归 `framework-arch`） | 流程 + 索引 |
| 架构决策/决策树/硬编码偏离 | `framework-arch` + 对应 skill 移交 | 路由 + 指针 |
| 纯重构/格式 | 通常无；报告 `Docs: no change — 原因` | 无 |
| 文档修正 | 目标文档 + 入站引用 + 章节号 | 按目标层 |
| 重命名/移动/删除 | 目标文档 + 入站链接 / `§` 引用 + AGENTS.md 索引 | 全量检查 |
| 其他/无法分类 | 不猜；列 2–3 个候选 owner + 需读事实源，问一次 | 先确认 |

## 不变量
- 规则强度：**必须** = 阻断交付；**严禁** = 不得出现；**建议** = 优先但不阻断。
- **必须**：同一事实只有一个 owner；其他文档只放指针或一句安全警告，不复制整表/数值/代码。
- **严禁**：写死数字计数；写 SEO 数值阈值（阈值已移除，数值长度不设门槛）；复制可执行代码。
- **必须**：代码/配置 owner 优先；文档无法确认时标 `待确认` 并列出需读源文件，不编造。
- **必须**：对比表不匹配说“对应单元格渲染 `—`”，不说“空列”；引用校验器原始报错时保留原文。
- **必须**：README 不写逐步操作；指南不写设计论证；设计文档不复制完整 schema/脚本。
- **必须**：`§` 引用能对应到真实标题；改章节号时同步所有引用。
- **必须**：新增/修改技能或规则时，更新 `AGENTS.md` 的技能/规则索引。
- **必须**：文档修正不得改变代码行为；涉及 `apps/<id>/public/`、`apps/<id>/content/**` 时先确认。
- **必须**：超范围请求礼貌拒答 + 指回对应技能或单独确认；不静默代做。
- **必须**：错误前提先给风险/反例，再按事实源判断；不迎合。
- **建议**：收尾只给一个具体下一步；多轮只报增量，不重复已交付内容。
- 常见失败：
  - 只改 README，漏掉指南/设计/部署里的同一事实。
  - 把设计取舍写进上手指南，导致两套解释。
  - 写死组件数/用例数/集合数，或把 Node 版本复制到多处，或写 SEO 数值阈值。
  - 引用 `§5.6` 但章节已改名。
  - 无法归类的变更硬套已有类别，导致改错文档。
  - 用“文档没问题”代替 `Docs:` 行。

## 模板
固定报告（领域专用部分，通用 5 行与 `Docs:` 见 `.opencode/rules/ai-collaboration.md` 规则 6）：
```text
变更分类：
Owner：
已改文档：
已查镜像：
验证：
```

**正例**：改 `packages/tests/vitest.config.ts` → 更新 `AGENTS.md` 测试行（如有）与指南 §8 指针；镜像已 grep；报告 5 行 + Docs；`Docs: updated — ...`。

**反例**：只改 `README.md`，漏掉指南 §8 / AGENTS.md；错在未查 owner 与镜像；应先按矩阵列出全部检查点再落盘。

## 验证
- **必跑**：`npm run check:docs`——机械对账硬编码计数/版本、`trailingSlash` 一致性、命令表镜像、多语言债；退出码 1 即先修再交。`check-doc-sync` 已挂进 build-guard 的 `astro:build:start`，直接 `astro build` 也绕不过；`check-skills` 只在 `npm run check:docs` / `check:skills` 执行，不随构建运行。
- docs-only：`git diff --check`；相对链接目标存在；`§` 引用可解析。
- grep 扫描：组件数/用例数/集合数等硬编码计数、过期字数/宽度示例、“空列”描述应为零（校验器的原始报错引用除外）；SEO 数值不应出现（数值长度门槛已移除）；质量门字符串只允许指南 §8。
- code/config：`npm run validate && npm run check && npm run test`；涉及命令/路由/部署时加 `npm run build`。
- 新技能：在 OpenCode 会话的 skill 列表确认可见（文件位于 `.opencode/skills/`），并确认 `AGENTS.md` 技能索引已列出（`npm run check:skills` 会校验）。
- 写后回读每个被改文档，确认表格、代码块与引用没有断裂。
- 输出前自检：owner 对？镜像全？`§` 可解析？报告 5 行 + Docs 齐？

## 移交
- 全站架构/skill 分工/硬编码偏离：`framework-arch`。
- 内容录入：`content-model` / `content-category` / `content-application-case` / `content-resources`。
- SEO 文案：`seo-copy`。
- 校验失败：`validate-fix`。
- 部署/D1：`deploy-ops`。
- 新增技能或规则：本技能负责更新 `AGENTS.md` 索引（skill 移交章节归 `framework-arch`）。
