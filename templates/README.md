# 内容填写模板

给运营填写 `apps/<id>/content/data/**` 内容用的带注释模板。每个集合一份，字段逐条注释，照着填不会漏。这里是业务数据示例的唯一 owner；各 app 的 `content/data/**` 只放自身业务数据，不放通用种子数据。

> 本目录仅用于人工填写内容，**不是** `add-app` 的 App 脚手架模板。生成新 App 用的机器模板（行业配置 + 基础配置）在 `packages/tooling/app-templates/`，说明见 `packages/tooling/app-templates/README.md`。

## 怎么用

1. 复制对应模板到目标位置（路径见下表）；
2. **删除所有独占一行的 `//` 注释行**（JSON 不接受注释）；`.md` 模板里 `---` 之间的 YAML `#` 注释可留可删，但 **`---` 之后正文里的 `# ` 会渲染成 Markdown 标题，必须删除**；
3. 把 `<...>` 占位逐个换成真实内容——**尖括号必须全部替换掉**；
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
| `[SEO]` | 写法见 `seo-copy` 技能；无数值长度门槛，质量规则见 `packages/tooling/validate-content.mjs` |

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

SEO 标题只写本体（品牌后缀由程序补），信息完整独特、全站唯一；不设数值长度门槛，中文按原有写作习惯撰写即可。

带「编辑验收 checklist」的模板（models / categories / applications / cases / guides / faqs）头部清单是发布前逐项核对提示（质量规则见 `packages/tooling/validate-content.mjs`，写作见 `seo-copy` 技能，强制项见 `docs/开发框架设计.md` §7.1）；它是注释行，复制后随其他 `//` 注释一起删除，不要留在正式内容里。

填完跑 `npm run validate` 与 `npm run test` 确认无误。
