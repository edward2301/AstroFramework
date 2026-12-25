---
# 问答模板（templates/faqs.md），不在集合目录、不会被构建读取。
# 复制到 apps/industry/content/data/faqs/<slug>.md；同一 slug 必须再建 apps/industry/content/data/faqs/zh/<slug>.md。
# 两种语言各写各的 question / seoTitle / seoDescription，不要复制同一句；
# cluster / relatedModels / relatedFaqs 两种语言一致；中文文件留 [] 按 slug 回落。
# image 语言无关：en 与 zh 两个文件写同一个路径，指向同一张图。
# 下面是 YAML 注释，删不删都行，但只能独占一行，不能写在值后面。
#
# ── 编辑验收 checklist（填完逐项核对；质量规则见 packages/tooling/validate-content.mjs，写作见 seo-copy）──
#   [ ] 一个问题对应一个明确答案；复杂问题拆为指南，不复制指南全文
#   [ ] 答案简明必要、与页面可见内容一致（JSON-LD 答案同源）
#   [ ] cluster 是已登记枚举；relatedModels/relatedFaqs 指向已发布条目
#   [ ] image 路径 WebP 已放 public/；question/seo 中英各自撰写
# ──────────────────────────────────────────────────

# [可选][易漏] 栏目卡片配图：public/ 下 /images/faqs/<slug>.webp；en/zh 写相同路径
image: "/images/faqs/<slug>.webp"
# [必填][双语] 问题
question: "<问题>"
# [必填] 取值见 vertical.json 的 schema.enums.faqCluster（示例：selection / params / install / troubleshoot）
cluster: install
# [默认] [] [易漏] 已发布型号 id；只在默认语言文件写，中文文件留 []
relatedModels: ["a1"]
# [默认] [] [易漏] 其他 FAQ 的 slug（不带 zh/ 前缀、不得指向自身）
relatedFaqs: []
# [必填][双语][SEO] 只写本体，后缀自动补；信息完整独特、全站唯一（无数值长度门槛）；写法见 seo-copy
seoTitle: "<按 seo-copy 规则撰写>"
# [必填][双语][SEO] 同上，信息完整独特、全站唯一（无数值长度门槛）
seoDescription: "<按 seo-copy 规则撰写>"
---

<!-- 正文：1–2 段直接答案，不能为空，不要写「参见上文」。复制后删除这行说明。 -->

<直接答案，1–2 段，写完整不依赖上下文。>
