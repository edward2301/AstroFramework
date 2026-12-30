---
# 问答模板（templates/faqs.md），不在集合目录、不会被构建读取。
# 复制到 apps/<id>/content/data/faqs/<slug>.md；同一 slug 必须再建 apps/<id>/content/data/faqs/zh/<slug>.md。
# 两种语言各写各的 question / seoTitle / seoDescription，不要复制同一句；
# cluster 各语言取同一枚举值；关系字段只在默认英文文件写，中文文件 relatedModels 与 relatedFaqs 都留 [] 才触发回落
# （FAQ 必须 relatedModels 和 relatedFaqs 同时为空才回落两者，见 src/lib/content/faqs.ts 逻辑，relatedFaqs 会自动映射语言目录）。
# image 语言无关但不跨语言回落：en 与 zh 两个文件都必须写同一个路径，否则非默认语言列表卡片丢图。
# 键顺序保持 draft → question → cluster → relatedModels → relatedFaqs → image → seoTitle → seoDescription，frontmatter 内不留空行。
# 下面是 YAML 注释，只能独占一行，复制填好后随本注释块一起删除。
#
# ── 编辑验收 checklist（质量规则见 packages/tooling/validate-content.mjs，写作见 seo-copy）──
#   [ ] 一个问题对应一个明确答案；正文固定 2 段（直接回答 + 专属条件/例子），不复制指南全文
#   [ ] 第 2 段为本问题专属说明，不写跨问题复用的模板句或「参见上文/打开链接型号」空指代
#   [ ] cluster 是已登记枚举；中文两个关系数组留 [] 走回落，英文 relatedFaqs 填 2 个相关已发布 slug（不自引）
#   [ ] image 中英写同一路径且 WebP 已存在；question/seo 中英各自撰写，与页面可见答案一致（JSON-LD 同源）
# ──────────────────────────────────────────────────
draft: false
# [必填][双语] 问题
question: "<问题>"
# [必填] 取值见 apps/<id>/content/config/vertical.json 的 schema.enums.faqCluster（如 selection / params / install / troubleshoot）
cluster: install
# [默认] [] 已发布型号 id（如 ["a1"]）；只在默认英文文件写，中文文件留 []
relatedModels: []
# [默认] [] 相关 FAQ 的 slug（不带 zh/ 前缀、不自引）；英文默认文件建议写 2 个相关 slug，中文留 []
relatedFaqs: []
# [易漏] 卡片配图路径：en 与 zh 写同一个路径
image: "/images/faqs/<slug>.webp"
# [必填][双语][SEO] 只写本体，后缀自动补；信息完整独特、全站唯一（无数值长度门槛）；写法见 seo-copy
seoTitle: "<按 seo-copy 规则撰写>"
# [必填][双语][SEO] 本问题专属描述，不套其它 FAQ 模板句
seoDescription: "<本问题专属 SEO 描述>"
---

<!-- 复制后删除本注释：正文固定为下面 2 个自然段，段间空一行，不加 Markdown 标题。 -->

<第 1 段：直接回答核心问题，给出明确结论与最关键的适用条件，自洽完整。>

<第 2 段：给出本问题专属的具体操作步骤、参数/数值例子或例外边界（只用已核实数据，不套用跨问题通用句，不依赖上文指代）。>
