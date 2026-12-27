---
name: deploy-ops
description: "发布 Cloudflare Pages、配置域名/部署、D1 运维与上线检查。当用户说「部署 / 上线 / wrangler / D1 备份 / 域名 / pages deploy / 回滚」时使用；构建内容错误先用 validate-fix，新增语言用 add-locale，页面/导航问题用 page-entry/nav-footer。"
---

> 工作协议：通用规则见 `.claude/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 任何外网部署、生产域名变更、远程 D1 写入前，先列出命令与影响并得到确认。
> 2. 每次远程写入前先备份；每次部署后按清单烟测。

# 发布与 Cloudflare 运维

## 目标与边界
- 负责 Cloudflare Pages 发布、预览、回滚，域名/部署配置，D1 初始化与数据读写。
- 负责上线前占位替换检查（`organization`、`site`、logo、OG 图、ICP）。
- 不负责修内容/构建错误（先 `validate-fix`），不负责改页面结构。

## 事实源
- 脚本：`package.json` 的 `build`、`deploy`、`validate`、`test`、`check-links`。
- 域名：各 app 的 `apps/<id>/astro.config.mjs` 的 `site`（每 app 唯一来源）。
- Pages/D1/询盘：各 app 的 `apps/<id>/wrangler.toml`、`ops/deploy/cloudflare/README.md` / `d1.md` / `inquiry.md`；app 清单见 `app-registry`。
- 路由与缓存：`apps/<id>/public/_headers`、`apps/<id>/public/_redirects`。
- 构建守卫：`packages/tooling/build-guard.mjs`。
- CI：`.github/workflows/ci.yml` 单 job `checks` 在 push `main` / PR 自动执行类型检查、单测、文档对账、架构守卫与 `lint`（不跑 build / layout / budget / visual，不负责部署、不阻断 Pages 自动部署；除非启用 PR 要求与 required check）。推送前仍按本地质量门执行（类型检查 `npm run check:all` 或 `npm run check`，以及 `check:docs`、`check:architecture`、`lint`、`test:all`、`build`，按需 `check:layout` / `check:budget -- --strict` / `test:visual`）。合并/推送 `main` 后由 Pages Git 集成自动部署。
- robots：`apps/<id>/src/pages/robots.txt.ts`。
- 组织与占位：`apps/<id>/content/config/organization.json`、`apps/<id>/content/config/site.json`、`apps/<id>/public/logo.png`、`apps/<id>/public/og-default.webp`。

## 步骤
1. 预检：Node 版本见 `.nvmrc`（`nvm use`）、完整 git 历史（sitemap `lastmod` 依赖）、`site` 不是占位域名（`example.com` / `localhost` / `yourdomain.com`；`CI=true` 或 `REQUIRE_REAL_DOMAIN=1` 时会直接失败；`REQUIRE_REAL_DOMAIN=1` 还会拒绝占位内容）。
2. 质量门：按指南 §8 执行。`npm run build` 只含 check + 构建守卫，不含 Vitest，别把 test 省掉。
3. 构建：`npm run build`；确认 `dist/` 有分语言 404、`sitemap-index.xml`、`robots.txt`。
4. 预览：默认用本地 `npm run dev` / `npm run preview` 验收，**暂不采用 Cloudflare Pages 云端预览部署**；云端预览仅作备用且复用生产 D1（见 `ops/deploy/cloudflare/README.md` §2.2）。
5. 生产：本地检查通过后推送 / 合并到 `main`（当前分支保护允许直推，仍禁止强推与删除分支），由 Pages Git 集成自动部署；发布前按 `docs/production-acceptance.md` 完成人工验收。`npm run deploy` 仅作无 Git 集成时的本地备用路径。
6. D1：按 `ops/deploy/cloudflare/d1.md`；先 `--local` 演练，远程写入前 `d1 export` 备份，再 `--remote` 执行。每 app 只有一份 D1，不设 staging / preview 库，临时远程演练库用完即删。
7. 烟测：按 `ops/deploy/cloudflare/README.md` §3 的 curl 清单检查 404、301、尾斜杠、正常页、中文 404、询盘 400 与 D1 绑定。
8. 回滚：Pages 在控制台/`wrangler pages deployment list` 回滚；D1 不会随 Pages 回滚，数据要单独恢复。

## 不变量
- 域名唯一来源是 `apps/<id>/astro.config.mjs` 的 `site`；不要在组件或内容里再写一份域名。
- 静态页面不连 D1；动态询盘由 Pages Functions（`apps/<id>/functions/api/inquiry.ts`）经 `DB` binding 写入，运维用 Wrangler CLI 查询/迁移/备份。
- 每 app 只有一份 D1（独立 `database_id`），不设独立 staging / preview 库；Pages 预览复用生产绑定。
- `apps/<id>/wrangler.toml` 的 `database_id` 已回填真实 id；换库或重建后必须同步更新，全零会让 Pages Function 发布失败（`Error 8000022`）。
- 远程 D1 写入前必须 `d1 export` 备份；`.sql` 文件不提交仓库。
- Pages 回滚不回滚 D1；数据恢复必须单独执行。
- `_headers`：`/_astro/*` immutable；404、sitemap、robots 用 `no-store`。`_redirects`：只写精确匹配 301，不写通配/SPA fallback。
- `CI=true` 或 `REQUIRE_REAL_DOMAIN=1` 时占位域名必失败；这是故意的上线闸门。
- sitemap 的逐页 `lastmod` 需要完整 git 历史；浅克隆会静默缺失。
- 任何生产部署与远程 D1 写入都要先得到用户确认。
- 常见失败：
  - `[seo] apps/<id>/astro.config.mjs 未配置 site`：先配 `site`，再构建。
  - 不存在的路径返回 200：检查 `_redirects` 是否误加通配。
  - `/404.html` 返回 200：检查 `_redirects` 的直访 301 是否还在。
  - 中文 404 仍是英文：检查 `<prefix>/404.html` 是否被 build-guard 复制。
  - `apps/<id>/wrangler.toml` 的 `database_id` 仍是全零：远程 D1 命令会失败；先 `d1 create` 回填。
  - 部署前未确认当前分支/产物：可能把未合并代码推上线。
  - token 出现在命令历史或日志：用 Cloudflare Pages Secrets 或本地 `.dev.vars`，不写进命令行。
  - 预览域名混入 canonical 或 sitemap：预览只用于验收，不写进内容。
  - `_headers` / `_redirects` 不在 `dist/`：先检查构建产物再上传。

## 模板
发布前检查清单：

- [ ] 预检：Node 见 `.nvmrc`、完整 git 历史、`site` 非占位域名（`example.com` / `localhost` / `yourdomain.com`）
- [ ] 质量门按指南 §8
- [ ] `npm run build` 产物含分语言 404、sitemap、robots
- [ ] 预览/生产与烟测见 `ops/deploy/cloudflare/README.md` §2–§3
- [ ] D1 远程写入先 `d1 export`；命令见 `ops/deploy/cloudflare/d1.md`
- [ ] Secrets / Turnstile / 邮件配置见 `ops/deploy/cloudflare/inquiry.md`

**反例**：只跑 `npm run build`（不含 Vitest）就发布 → 质量门缺口；必须补 `npm run test`。

**完成后报告**：格式见 `.claude/rules/ai-collaboration.md` rule 7（含 `Docs:` 行），此处不复制。

**收尾**：报告后只给一个具体下一步（验证/提交/继续下一项），不泛泛问。

## 验证
- 构建成功，`dist/` 含分语言 404、sitemap-index、robots。
- 本地 `npm run dev` / `npm run preview` 预览正常（本仓暂不采用云端预览部署）；生产 curl 清单全部符合预期。
- D1 查询返回预期；备份文件存在且未提交。
- 回滚路径已记录（Pages 部署列表 + D1 备份文件）。
- 写后回读 `apps/<id>/wrangler.toml`、`_headers`、`_redirects`，确认没有被误改。

## 移交
- 构建/内容错误：`validate-fix`。
- 新增语言：`add-locale`。
- 页面/导航问题：`page-entry` / `nav-footer`。
- 上线占位替换：本技能内完成（organization、site、logo、OG、ICP）。
