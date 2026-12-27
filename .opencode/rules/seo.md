# SEO 约束（本仓核心目标）

> 「为什么」见 `docs/开发框架设计.md` §6；本文只列必须遵守的约束。

## 单一出口

- 元标签只经 `apps/<id>/src/components/seo/SEO.astro` 输出；页面不手写 `<title>` / `<meta name="description">` / `<script type="application/ld+json">`，一律经 `PageShell → BaseLayout → <SEO> / <JsonLd>`。
- 品牌后缀由 `apps/<id>/src/lib/seo/branding.ts` **单点**拼接，`buildMeta()` 与校验脚本共用；**内容里的 `seoTitle` 只写标题本体**，不带后缀、不写模板。
- `SEO.astro` 收到的 `title` 必须是已含后缀的完整标题（后缀由 `buildMeta()` 补，组件不补）。

## 页面可见标题（h1）

- **中文主标题不带品牌名或英文前缀**（如不要写「Beauty 产品选型」）；品牌名走 hero 的独立眉标 `<p class="hero-eyebrow">{SITE.name}</p>`，且**眉标仅在中文页显示**（`locale === 'zh'`）。各 app 的 `apps/<id>/src/components/pages/HomeBody.astro` 按此结构实现。
- 理由：中文 h1 受 `max-width: 16ch` 约束，衬线字体下英文前缀会把中文挤断（「Beauty 产 / 品选型」）；品牌名与标题解耦后既不丢品牌，又不破坏排版。英文页 h1 本身含品牌词（如「Industrial components」），再加眉标会重复，故英文页不渲染眉标。新增 app 从模板继承，勿在各 app 手写回英文前缀或给英文页加眉标。

## 域名与绝对地址

- 域名唯一来源是 `apps/<id>/astro.config.mjs` 的 `site`（优先级 `SITE_URL` → `CF_PAGES_URL`（稳定化）→ 各 app 配置内的 `https://<app>.pages.dev` 回退）；canonical、`og:url`、JSON-LD、sitemap、`robots.txt` 均由此推导，任何模块不得另存副本。
- 绝对地址一律走 `apps/<id>/src/lib/utils/url.ts` 的 `absoluteUrl()`（`lib/seo/meta.ts` re-export 兼容），不用 `new URL(x, Astro.site)`（后者在 `lib/seo` 的 schema 构造里拿不到）。

## URL 形态

- 全部 URL 带尾斜杠：链接层由 `localizePath` 统一（canonical、内链、sitemap 全部以 `/` 结尾），产物目录式（`build.format: 'directory'`）。匹配策略 `trailingSlash: 'ignore'`——`'always'` 会让 astro dev 在路由前拦截无尾斜杠请求（合法页 404、未知页弹品牌提示页）；dev 的 308 归一由 `apps/<id>/astro.config.mjs` 的 `devTrailingSlash` 集成完成，与 Pages 线上行为一致。

## sitemap 与 hreflang

- sitemap 集成排除 404 页；`site.json` 的 `noindex: true` 时全站不产出 sitemap（`astro.config.mjs` 的 `sitemap.filter`）。
- sitemap 集成的语言 alternate 取自 `LOCALES`，`serialize` 按页面语言表补 `x-default`（指向默认语言版本），与页面 head 的 `alternatePaths()`（全语言 + x-default；`SINGLE_LOCALE_ROUTES` 仅输出自身语言）保持一致。
- 用 `apps/<id>/src/lib/seo/lastmod.ts` 写逐页 `lastmod`（取产出该页的源文件最后提交时间）。

## noindex 页（404）

- 404 等 `noindex` 页**不输出** canonical、`og:url` 与 hreflang（`BaseLayout` 在 `noindex` 时清空 alternates，`SEO.astro` 自身也过滤一层——404 不是「某页面的语言版本」，强行声明会指向未生成路径）；同时输出 `<meta name="robots" content="noindex, follow">`。

## 关键词分工（行业化）

- 每个页面负责/禁用的词写在行业配置的 `seo.keywordOwnership`（按 PageId），不散落在文档话术里；写标题/描述前先查本页 `owns` / `forbidden`。
- 内容校验脚本只做字面兜底：默认告警，`REQUIRE_REAL_CONTENT=1` 的发布闸门才升级为错误；中英分词差异大，语义判断交给 `seo-copy` 技能。
- 维度筛选 `?dimension=` 与在售状态 `?status=` 查询串不进 sitemap / canonical，不生成独立 SEO 页——长尾词由首页维度卡、品类页正文与应用详情页承接。

## 生成与校验分离

- 页面级：`apps/<id>/src/lib/seo/meta.ts` 的 `buildMeta()` 负责补品牌后缀与修剪首尾空白；**空标题/空描述直接抛错**，但不校验数值长度（搜索展示宽度是动态的，单一区间既不是排名因素也不是索引规则）。
- 内容级：`packages/tooling/validate-content.mjs` 负责标题全站唯一、空值、语言错配、堆砌、占位词等质量规则，以及引用完整性、编码与文件名一致、品类对比表列覆盖。数值长度不构成硬失败。
