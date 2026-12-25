---
name: seo-copy
description: "撰写或返修 seoTitle、seoDescription 与页面级 meta 文案。当用户说「写 SEO 标题 / 描述超长 / 标题重复 / meta 文案 / title width / 标题太短」时使用；只处理文案规则与测量，不新增内容条目（用对应 content-*），不修构建错误（用 validate-fix）。"
---

> 工作协议：通用规则见 `.codebuddy/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# SEO 文案（seoTitle / seoDescription）

## 目标与边界
- 负责内容条目、译文块、页面条目里的 `seoTitle` / `seoDescription`。
- 负责判断"标题为什么超宽/太短/被判重复"，并给出可落地的改法。
- 负责 SEO 输出链路结构：`apps/<id>/src/layouts/PageShell.astro` → `apps/<id>/src/layouts/BaseLayout.astro`、`apps/<id>/src/components/seo/{SEO,JsonLd}.astro`、`apps/<id>/src/lib/seo/{branding,meta,copy,schema,lastmod,breadcrumb}.ts`。
- 不负责新增型号/品类/案例/资源（去对应 `content-*`），不负责改校验脚本。

## 意图矩阵（写作时的词类/页面目的判断依据）

> 取值不在此表——按页面 id 的 `owns` / `forbidden` 事实源是 `apps/<id>/content/config/vertical.json` 的 `seo.keywordOwnership`。本表只讲"这类词归哪页、这页写什么目的"，是写作判断依据，不是配置值。

| 词类 | 承接页面 | 意图 |
|---|---|---|
| 行业词 | 首页 | 了解供应商能力、行业定位 |
| 品类词 | 品类页 | 浏览某类产品、比较选型 |
| 型号词 | 型号页 | 查参数、量程、接口、认证 |
| 应用场景词 | 应用详情页 | 判断适配性、工况边界 |
| 采购问题词 | FAQ / 指南 / 案例页 | 交期、贸易术语、资料、售后 |
| 选型问题词 | 指南 / FAQ / 型号页正文 | 精度 vs 量程、防护等级、替代路径 |

| 页面 | 目的 | 避免 |
|---|---|---|
| 首页 | 建立行业可信度、给出核心产品与入口 | 堆砌全部型号参数 |
| 品类页 | 解释品类差异、给出对比表与选型要点 | 只做参数列表 |
| 型号页 | 给全可核实参数、应用、资料、询价 CTA | 占位文案、虚构价格 |
| 应用页 | 说明工况边界与推荐型号 | 与型号页内容重复 |
| 案例页 | 证明真实交付与选型过程 | 空泛宣传语 |
| 询盘页 | 低摩擦收集中必要字段 | 冗长表单 |

## 事实源
- 后缀：`apps/<id>/src/lib/seo/branding.ts` 的 `applyTitleSuffix()`；站点名与分隔符在 `apps/<id>/content/config/site.json`。
- 组装：`apps/<id>/src/lib/seo/meta.ts` 的 `buildMeta()`（补后缀、修剪空白；**空标题/空描述抛错**，**不校验数值长度**）。
- 机械质检：`apps/<id>/src/lib/seo/copy.ts` 的 `findTitleIssues()` / `findDescriptionIssues()` / `hasPlaceholder()`。
- 构建期质量判错：`packages/tooling/validate-content.mjs` 第 1 节检查空值、全站重复与质量规则，不设数值长度门槛。
- 构建期校验：`packages/tooling/validate-content.mjs` 第 1 节与第 1.1 节。
- 关键词分工：`apps/<id>/content/config/vertical.json` 的 `seo.keywordOwnership`——写标题前先查本页 `owns` / `forbidden`；脚本只做字面兜底（默认告警），语义判断在本技能。

## 步骤
1. 确认字段归属：内容条目顶层、`locales.<lang>` 译文块、还是页面条目 `seo.<locale>`。
2. 标题只写本体，不写品牌后缀；后缀由 `applyTitleSuffix()` 单点拼接。
3. 标题/描述不设数值长度门槛；以信息完整、独特、与页面可见内容一致为准，不要为凑字数加虚词。
4. 描述写出本页差异点，不复制其他条目。
5. 标题查全站唯一性：内容条目 + 译文标题 + 全部页面条目的 seo 共用一个表；页面条目的 draft 也会参与。
6. 过 `copy.ts` 的机械质检：
   - 标题不得以 `— quick` / `— 快速解答` 等填充桩结尾；
   - 不得以破折号或省略号结尾；
   - 不得有相邻段重复或前段尾部重复；
   - 描述不得有重复句；
   - 占位词只告警，不是错误，但发布前应清理。
7. 描述不需要全站唯一，但不要把同一句复制到多条；每条应写出该页的差异点。
8. 改完交回所属技能落盘（或直接改目标字段），再跑 `npm run validate`；页面级文案改动跑 `npm run build` 触发 `buildMeta()`。

## 不变量
- 后缀只能由 `branding.ts` 拼；内容里的 `seoTitle` 不带后缀。
- `SEO.astro` 收到的 `title` 必须是已含后缀的完整标题；不要在组件里再拼一次。
- 标题唯一性是全站一张表；描述只查重复句等质量特征，不查全站唯一。
- 机械质检只判可机械判定的特征，不做语法推断；不要为了绕开规则写畸形句子。
- 常见失败：
  - `标题与 ... 重复：<标题>`
  - `缺少 seoTitle` / `缺少 seoDescription`（空值）
  - `标题以破折号结尾，结构上必然是截断`

## 模板
修改前的自检清单（逐条打勾）：
```text
[ ] seoTitle 不含品牌后缀
[ ] 标题/描述信息完整、独特，与页面可见内容一致（无数值长度要求）
[ ] 标题未以 — quick / — 快速解答 / 破折号 / 省略号结尾
[ ] 标题没有相邻段或尾段重复
[ ] 描述没有重复句
[ ] 标题在内容 + 译文 + 页面 seo 的全站表中唯一
[ ] 标题/描述未出现本页 keywordOwnership.forbidden 中的词
[ ] 标题/描述至少覆盖本页 keywordOwnership.owns 中的一个核心词（若该页有声明）
[ ] 描述写出了本页差异点，不是复制其他条目
```
写完直接跑 `npm run validate`，按质量报错调整；无需测量宽度。

**反例**：标题补上真实参数后显得「太长」 → 不要删掉量程/精度等决定性信息去凑短；宽度不是硬规则。描述复制另一条 → 不报错但失去差异点。

**完成后报告**：格式见 `.codebuddy/rules/ai-collaboration.md` rule 7（含 `Docs:` 行），此处不复制。

**收尾**：报告后只给一个具体下一步（验证/提交/继续下一项），不泛泛问。

## 验证
- `npm run validate`：SEO 相关错误清零。
- `npm run check`：改到页面条目/组件时运行。
- `npm run build`：页面级 meta 会经 `buildMeta()`，不合规直接抛错。
- `npm run test`：`packages/tests/branding.test.ts`、`packages/tests/copy.test.ts`、`packages/tests/text.test.ts` 通过。
- 抽查产物 `<title>` 与 `<meta name="description">`，确认后缀只出现一次。

## 移交
- 新增/修改内容条目：对应 `content-model` / `content-category` / `content-application-case` / `content-resources`。
- 新增/修改页面条目：`page-entry`。
- 构建/校验报错：`validate-fix`。
- 改站点名或后缀：先改 `apps/<id>/content/config/site.json`，再全站复验（属于配置变更，先确认）。
