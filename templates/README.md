# 内容填写模板

给运营填写 `apps/<id>/content/data/**` 内容用的带注释模板。每个集合一份，字段逐条注释，照着填不会漏。这里是业务数据示例的唯一 owner；各 app 的 `content/data/**` 只放自身业务数据，不放通用种子数据。

> 本目录仅用于人工填写内容，**不是** `add-app` 的 App 脚手架模板。生成新 App 用的机器模板在 `packages/tooling/app-templates/`，说明见 `packages/tooling/app-templates/README.md`（两个目录已互相链接区分）。

## 怎么用

1. 复制对应模板到目标位置（路径见下表）；
2. **删除所有独占一行的 `//` 注释行**（JSON 不接受注释）；`.md` 模板里 `---` 之间的 YAML `#` 注释可留可删，但 **`---` 之后正文的占位注释与 `<...>` 提示必须替换为正式内容**；
3. 把 `<...>` 占位逐个换成真实内容——**尖括号必须全部替换掉**（`guides.md` 里 `## <小节标题>` 要替换成真实小节标题并保留 `##` 层级）；
4. 另存为正式文件（注意扩展名：`.jsonc` → `.json`，`.md` 保持 `.md`）。

> **绝不能把模板直接放进 `apps/<id>/content/data/**` 或改成 `.json` 就提交**：Astro 与校验脚本会把它当真实内容读取，导致构建 / 校验 / 测试失败。误改扩展名会因 JSON 解析失败而中断构建（响亮失败，不会静默上线）。

## 标记

| 标记 | 含义 |
|---|---|
| `[必填]` | 缺了构建报错 |
| `[可选]` | 可省略 |
| `[默认]` | 省略时取注释里的值，运营不用填 |
| `[易漏]` | 不填页面会静默少一块内容 |
| `[双语]` | `locales.zh` 里也要写；guides/faqs 是另建 `zh/` 文件 |
| `[SEO]` | 写法见 `seo-copy` 技能，质量规则见 `packages/tooling/validate-content.mjs` |

`<...>` = 待替换占位；注释**只能独占一行**，不要写在值后面。

## 文件对应

| 集合 | 模板 | 正式文件位置 |
|---|---|---|
| models | `models.jsonc` | `apps/<id>/content/data/models/<slug>.json` |
| categories | `categories.jsonc` | `apps/<id>/content/data/categories/<id>.json` |
| applications | `applications.jsonc` | `apps/<id>/content/data/applications/<id>.json` |
| cases | `cases.jsonc` | `apps/<id>/content/data/cases/<id>.json` |
| downloads | `downloads.jsonc` | `apps/<id>/content/data/downloads/<id>.json` |
| about（单例） | `about.jsonc` | `apps/<id>/content/data/about/about.json`（只此一个，不要建第二个） |
| guides | `guides.md` | `apps/<id>/content/data/guides/<slug>.md` + `apps/<id>/content/data/guides/zh/<slug>.md` |
| faqs | `faqs.md` | `apps/<id>/content/data/faqs/<slug>.md` + `apps/<id>/content/data/faqs/zh/<slug>.md` |
| 行业配置 | `vertical.json` | `apps/<id>/content/config/vertical.json`（纯 JSON，无注释可删；枚举用键控对象） |

参数型集合的中英双语写在同一个 JSON 的 `locales.zh` 里；guides/faqs 按目录分文件，同一 slug 两个语言各一份。

## guides / faqs 结构与关联规则

字段全集以 `packages/content/schema.ts` 为准；键顺序与 `templates/guides.md`、`templates/faqs.md` 一致，frontmatter 内不留空行。跨语言关系与配图的代码依据见 [开发框架设计.md](../docs/开发框架设计.md) §5.4，录入步骤见 `content-resources` 技能：

- **关系字段只在默认英文文件写**：中文文件的 `relatedModels` / `relatedApplications` / `relatedFaqs` 全部留 `[]` 触发回落（guide 在 `relatedModels` 为空时回落两者；FAQ 在 `relatedModels` 与 `relatedFaqs` 同时为空时回落两者，并自动映射到中文问答 id）。中文文件不要单独抄一份关联 id，否则关闭回落后容易造成中英文关联不一致。
- **`image` 不跨语言回落**：en 与 zh 文件写同一个 `/images/...webp` 路径，否则非默认语言列表卡片会丢图。
- **指南正文颗粒度**：4–5 个不带数字编号的 `##` 小节（中英小节数量与主题对应），每节 2–4 句或有序步骤 + 一句限制说明；不另写重复 `tldr` 的引言段（详情页已把 `tldr` 渲染为导语）。只有实质改写正文时才把 `updated` 更新为当天编辑日期。
- **问答正文颗粒度**：固定 2 段——第 1 段直接给答案与适用条件，第 2 段给该问题专属的操作/示例/例外；不写跨问题复用的模板句或「参见上文」。英文默认文件给每条 FAQ 填 2 个相关已发布 slug 的 `relatedFaqs`（不自引），中文留 `[]` 由代码映射到对应语言。
- **SEO 文案**：`seoTitle` 只写本体（后缀由程序补），标题全站唯一、描述贴本主题独立撰写；不设数值长度门槛，具体写法见 `seo-copy` 技能与 `.opencode/rules/seo.md`。

头部带「编辑验收 checklist」的注释块（models / categories / applications / cases / guides / faqs）只是填写期提示，复制后随注释删除，不要留在正式内容文件里。

填完跑 `npm run validate`（跨 app 用 `npm run validate:all`）与 `npm run test` 确认无误。
