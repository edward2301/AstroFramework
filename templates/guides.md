---
# 指南模板（templates/guides.md），不在集合目录、不会被构建读取。
# 复制到 apps/industry/content/data/guides/<slug>.md；同一 slug 必须再建 apps/industry/content/data/guides/zh/<slug>.md。
# 两种语言各写各的 title / tldr / seoTitle / seoDescription，不要复制同一句；
# relatedModels / relatedApplications 只在默认语言文件写，中文文件留 [] 按 slug 回落。
# image 语言无关：en 与 zh 两个文件写同一个路径，指向同一张图。
# 下面是 YAML 注释，删不删都行，但只能独占一行，不能写在值后面。
#
# ── 编辑验收 checklist（填完逐项核对；质量规则见 packages/tooling/validate-content.mjs，写作见 seo-copy）──
#   [ ] tldr 一两句回答核心问题；正文有清晰步骤、示例、限制条件
#   [ ] 内容能独立解决问题，不是重复产品参数或空泛营销
#   [ ] updated 写真实编辑日期（影响 lastmod）；en/zh 各写各的
#   [ ] relatedModels / relatedApplications 只在默认语言文件写，服务于读者不堆砌
#   [ ] image 路径 WebP 已放 public/；seoTitle/seoDescription 中英各自撰写
# ──────────────────────────────────────────────────

# [可选][易漏] 栏目卡片配图：public/ 下 /images/guides/<slug>.webp；en/zh 写相同路径
image: "/images/guides/<slug>.webp"
# [必填][双语] 指南标题
title: "<指南标题>"
# [必填][双语] 一两句结论
tldr: "<一两句结论>"
# [必填] 日期，能被解析，如 2026-09-15
updated: 2026-09-15
# [默认] [] [易漏] 已发布型号 id；只在默认语言文件写，中文文件留 []
relatedModels: ["a1"]
# [默认] [] [易漏] 已发布应用方向 id；同上
relatedApplications: ["constant-duty"]
# [必填][双语][SEO] 只写本体，后缀自动补；信息完整独特、全站唯一（无数值长度门槛）；写法见 seo-copy
seoTitle: "<按 seo-copy 规则撰写>"
# [必填][双语][SEO] 同上，信息完整独特、全站唯一（无数值长度门槛）
seoDescription: "<按 seo-copy 规则撰写>"
---

<!-- 正文：至少一段，不能为空；指南用 ## 分段。复制后删除这两行说明。 -->

## <小节标题>

<该小节的正文，至少一段，写有信息量的技术内容。>
