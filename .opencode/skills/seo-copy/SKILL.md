---
name: seo-copy
description: "撰写或返修 seoTitle、seoDescription 与页面级 meta 文案。当用户说「写 SEO 标题 / 描述超长 / 标题重复 / meta 文案 / title width / 标题太短」时使用；只处理文案规则与测量，不新增内容条目（用对应 content-*），不修构建错误（用 validate-fix）。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：

# SEO 文案（seoTitle / seoDescription）

## 目标与边界
- 负责内容条目、译文块、页面条目里的 `seoTitle` / `seoDescription` 文案撰写与返修判断。
- 输出链路结构约束见 `.opencode/rules/seo.md` 与设计 §6；不新增内容条目（去 `content-*`），不改校验脚本。

## 意图矩阵（写作时的词类/页面目的判断依据）

> 关键词取值不在此表——按页面 id 的 `owns` / `forbidden` 事实源是 `apps/<id>/content/config/vertical.json` 的 `seo.keywordOwnership`。本表只讲「这类词归哪页、写什么目的」，不是配置值。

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
- 组装：`apps/<id>/src/lib/seo/meta.ts` 的 `buildMeta()`（补后缀、修剪空白；空标题/空描述抛错）。
- 机械质检：`apps/<id>/src/lib/seo/copy.ts` 的 `findTitleIssues()` / `findDescriptionIssues()` / `hasPlaceholder()`。
- 构建期校验与无数值长度门槛约束：`.opencode/rules/seo.md` 与 `packages/tooling/validate-content.mjs` 第 1 节（检查项细节以脚本为准）。
- 关键词分工：`apps/<id>/content/config/vertical.json` 的 `seo.keywordOwnership`（脚本只字面兜底，默认告警级别见 `docs/上手指南.md` §8；语义判断在本技能）。

## 步骤
1. 确认字段位置（内容顶层、`locales.<lang>` 还是页面条目 `seo.<locale>`），并读该页 `keywordOwnership` 的 `owns` / `forbidden`。
2. 写 `seoTitle`：只写本体、不写品牌后缀；信息完整贴本主题，不砍决定性参数（量程/精度等）去凑短，也不加虚词凑字数。
3. 写 `seoDescription`：写出本页差异点，不复制其它条目或跨主题共用同一模板句。
4. 查重与机械自检：
   - 标题在全站一张表（已发布内容 + 译文标题 + 含 draft 页面条目 `seo`）中唯一；
   - 不以 `— quick` / `— 快速解答` 等填充桩结尾，不以破折号或省略号结尾，无相邻段/尾段重复；描述无重复句；清理占位词；
   - 覆盖 `owns` 核心词且不触碰 `forbidden`（若该页有声明）。
5. 改完按目标归属技能落盘，跑 `npm run validate`；页面级 meta 改动跑 `npm run build` 触发 `buildMeta()` 校验。

## 不变量
- 品牌后缀只由 `branding.ts` 拼接；内容里的 `seoTitle` 与组件里的二次拼接都不允许（`SEO.astro` 收到的 `title` 已是完整标题）。
- 标题查全站唯一；描述不强制全站唯一，但必须有本页差异点、无重复句。
- 机械质检只判可机械判定的特征，不做语法推断；不要为了绕开规则写畸形句子，也不要为绕宽度检查删掉实质参数。
- 常见失败：
  - `标题与 ... 重复：<标题>`
  - `缺少 seoTitle` / `缺少 seoDescription`（空值）
  - `标题以破折号结尾，结构上必然是截断`

## 模板
交付 SEO 建议时按此结构给出（供落盘方直接替换字段）：
```text
目标文件与字段：<路径 / locales.<lang> / seo.<locale>>
seoTitle：<仅标题本体>
seoDescription：<本页差异点>
命中 owns 词 / 避开 forbidden 词：<按该页配置填写>
自检结果：全站无重名、无填充桩/截断结尾、无重复句；npm run validate 已通过
```
**反例**：标题补上真实参数后显得「太长」 → 不要删掉量程/精度等决定性信息去凑短；把 A 主题的描述模板句套到 B 主题 → 不报错但内容与页面主题脱节。

## 验证
- `npm run validate`：SEO 相关错误清零。
- 改到页面条目/组件时跑 `npm run check` 与 `npm run build`（`buildMeta()` 对空值抛错）。
- `npm run test`：`packages/tests/branding.test.ts`、`packages/tests/copy.test.ts`、`packages/tests/text.test.ts` 通过。
- 抽查产物 `<title>` 与 `<meta name="description">`，确认后缀只出现一次。

## 移交
- 新增/修改内容条目：对应 `content-model` / `content-category` / `content-application-case` / `content-resources`。
- 新增/修改页面条目：`page-entry`。
- 构建/校验报错：`validate-fix`。
- 改站点名或后缀：先改 `apps/<id>/content/config/site.json`，再全站复验（属于配置变更，先确认）。
