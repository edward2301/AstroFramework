---
# 指南模板（templates/guides.md），不在集合目录、不会被构建读取。
# 复制到 apps/<id>/content/data/guides/<slug>.md；同一 slug 必须再建 apps/<id>/content/data/guides/zh/<slug>.md。
# 两种语言各写各的 title / tldr / seoTitle / seoDescription，不要复制同一句或跨主题套用同一模板句；
# 关系字段只在默认英文文件写，中文文件写 relatedModels: [] 与 relatedApplications: [] 以触发按 slug 回落
# （guide 只有在 relatedModels 为空时才同时回落 relatedModels 与 relatedApplications，见 src/lib/content/guides.ts 逻辑）。
# image 语言无关但不跨语言回落：en 与 zh 两个文件都必须写同一个路径，否则非默认语言列表卡片丢图。
# 键顺序保持 draft → title → tldr → updated → image → relatedModels → relatedApplications → seoTitle → seoDescription，frontmatter 内不留空行。
# 下面是 YAML 注释，只能独占一行，复制填好后随本注释块一起删除。
#
# ── 编辑验收 checklist（质量规则见 packages/tooling/validate-content.mjs，写作见 seo-copy）──
#   [ ] tldr 一两句概括本主题结论（详情页已把 tldr 渲染为导语，正文不要再写一遍）
#   [ ] 正文为 4–5 个不带数字编号的 ## 小节，中英小节数与主题对应；不跨 slug 复用同一组通用小节
#   [ ] 每节有具体步骤/示例/限制条件；数值、参数与认证只取自本 app 已核实的型号与配置数据
#   [ ] 中文关系字段留 [] 走回落；英文关联型号/应用与正文真实相关；image 中英同路径且文件存在
#   [ ] updated 为真实编辑日期（仅实质改写正文才更新）；SEO 各语言独立撰写、标题全站唯一
# ──────────────────────────────────────────────────
draft: false
# [必填][双语] 指南标题
title: "<指南标题>"
# [必填][双语] 一两句核心结论
tldr: "<一两句本主题结论>"
# [必填][双语各自维护] 带引号的 YYYY-MM-DD 编辑日期，影响 lastmod
updated: "2026-09-15"
# [易漏] 列表卡片配图：指向 apps/<id>/public/ 下的 WebP；en 与 zh 写同一个路径
image: "/images/guides/<slug>.webp"
# [默认] [] 已发布型号 id（如 ["a1"]）；只写在默认英文文件，中文文件留 []
relatedModels: []
# [默认] [] 已发布应用方向 id（如 ["constant-duty"]）；只写在默认英文文件，中文文件留 []
relatedApplications: []
# [必填][双语][SEO] 只写本体，后缀自动补；全站唯一、贴本主题，不设数值长度门槛
seoTitle: "<本主题专属 SEO 标题本体>"
# [必填][双语][SEO] 本主题差异点，不套其它指南的描述模板
seoDescription: "<本指南专属 SEO 描述>"
---

<!-- 复制后删除本说明：不要写引言段（避免与上方渲染的 tldr 重复）；直接写 4–5 个 ## 小节，替换下面全部占位，需要第 5 节时按同样结构加一节。 -->

## <小节标题一>

<2–4 句本小节核心内容，写清操作要点与原因；或写 3–4 步有序列表并补一句限制条件。>

## <小节标题二>

<2–4 句具体操作或核对方法，结合真实型号/字段示例，不虚构数值。>

## <小节标题三>

<2–4 句常见误区或适用限制说明，写清什么情况下结论不适用。>

## <小节标题四>

<2–4 句落地核对清单或记录方法，说明归档哪些字段供下次使用。>
