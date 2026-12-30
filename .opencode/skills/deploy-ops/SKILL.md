---
name: deploy-ops
description: "发布 Cloudflare Pages、配置域名/部署、D1 运维与上线检查。当用户说「部署 / 上线 / wrangler / D1 备份 / 域名 / pages deploy / 回滚」时使用；构建内容错误先用 validate-fix，新增语言用 add-locale，页面/导航问题用 page-entry/nav-footer。"
---

> 工作协议：通用规则见 `.opencode/rules/ai-collaboration.md`（启动时自动加载，此处不复述）；以下仅列本技能专属步骤：
> 1. 任何外网部署、生产域名变更、远程 D1 写入前，先列出命令与影响并得到用户确认。
> 2. 每次远程写入前先备份；每次部署后按 ops 手册 smoke 清单验收。

# 发布与 Cloudflare 运维

## 目标与边界
- 负责 Cloudflare Pages 发布、回滚，域名/部署配置，D1 初始化与数据运维执行，以及上线前占位替换检查（`organization`、`site`、logo、OG、ICP）。
- 不负责修内容/构建错误（先去 `validate-fix`），不负责改页面结构。

## 事实源（本技能只编排流程，可复制命令与阈值归以下手册）
- **Pages 部署、回滚、smoke、路由规则、占位清单、分支保护**：`ops/deploy/cloudflare/README.md`（§1–§5）。
- **D1 初始化/迁移、查询、备份恢复、保留与结构核对**：`ops/deploy/cloudflare/d1.md`（§1–§7，DDL owner 为 `ops/migrations/`）。
- **Secrets、Turnstile、Email Sending、限流**：`ops/deploy/cloudflare/inquiry.md` 与 `packages/inquiry/runtime-config.json`。
- 配置与代码 owner：各 app `apps/<id>/wrangler.toml`、`apps/<id>/astro.config.mjs` 的 `site`、`apps/<id>/public/_headers` 与 `apps/<id>/public/_redirects`；构建守卫 `packages/tooling/build-guard.mjs`；质量门索引 `docs/上手指南.md` §8；CI 步骤 `.github/workflows/ci.yml`（人读摘要与分支保护说明见指南 §8 与 ops README §1）。

## 步骤
1. **预检**：`nvm use`（Node 以 `.nvmrc` 为准）并确认 git 历史完整（逐页 `lastmod` 依赖）；核对 `site` 非占位域名、`apps/<id>/wrangler.toml` 的 `database_id` 非全零占位（占位与闸门规则见 ops README §5）。
2. **质量门与构建**：按 `docs/上手指南.md` §8 执行本地工程检查（布局/预算/视觉按需），再跑 `npm run build -- --app <id>`；确认 `dist/` 有分语言 404 与 `robots.txt`。sitemap 产物按 `site.json` 的 `noindex` 决定（`noindex: true` 时不生成 sitemap-index.xml 属预期，见 `.opencode/rules/seo.md`）。
3. **预览与生产**：默认本地 `npm run dev` / `npm run preview` 验收（云端预览复用生产 D1 有风险，仅按 ops README §2 备用执行）；人工验收按 `docs/production-acceptance.md`。确认后 push / 合并 `main` 走 Pages Git 集成自动部署（分支保护规则见 ops README §1）；`npm run deploy -- --app <id>` 仅无 Git 集成时备用。
4. **D1 操作**：按 `ops/deploy/cloudflare/d1.md` 执行：先 `--local` 演练，远程写入前用 `d1 export` 备份，再 `--remote` 按迁移序列执行；一次性临时远程演练库用完即删。
5. **Secrets / Turnstile / 邮件**：按 `ops/deploy/cloudflare/inquiry.md` §2–§4 配置并执行 §6 检查（不在本技能另写键名清单或环境变量细节）。
6. **烟测与回滚**：部署后按 ops README §3 的 curl 清单实测并核对验收清单；需回滚时按 ops README §2 做 Pages 静态回滚、按 `d1.md` §5–§6 单独恢复数据。将本次结果记入下方执行记录模板。

## 不变量
- 域名唯一来源是 `apps/<id>/astro.config.mjs` 的 `site`；组件或内容里不另存域名副本。
- 静态页面构建不连 D1；动态询盘经 `apps/<id>/functions/api/inquiry.ts`（Pages Functions）用 `DB` binding 写库。
- **单 D1 边界**：每 app 只有一份生产 D1（独立 `database_id`），不设独立 staging / preview 库；Pages 预览复用生产绑定，演练只走本地 D1 或用完即删的一次性临时库。
- 远程 D1 写入前必须 `d1 export` 备份且 `.sql` 导出文件不提交仓库；Pages 回滚不会回滚 D1，数据恢复必须单独执行。
- 路由/缓存配置红线：不写 SPA fallback 通配 rewrite（缓存与 301 明细以 ops README §4 为准）；运行期 Secret 不写 `wrangler.toml` 同名 `[vars]`，token 不进命令行明文/日志/仓库。
- 任何生产部署（含 push `main` 触发的 Pages 自动部署）与远程 D1 写入都必须先得到用户明确确认；未确认当前分支/产物不发布。
- 常见失败速查：
  - 路径返回 200 或 `/404.html` 返回 200 → 查 `_redirects` 是否误加通配或漏直访 301（见 ops README §4）；中文 404 为英文 → 查 build-guard 分语言 404 产物；
  - 询盘报 `no such table` 或 D1 远程失败 → 先按 `d1.md` §2 迁移/回填真实 `database_id`；全零 `database_id` 发布会报 `Error 8000022`；
  - 预览域混进 canonical/sitemap 或产物缺 `_headers`/`_redirects` → 预览不作生产域名，检查构建 `dist/` 完整再上传。

## 模板
每次运维执行后填写一份执行记录（敏感值/Token 不写入记录）：
```text
目标 app 与 Pages 项目：
部署分支 / commit SHA / Pages 部署 ID（或 D1 操作窗口）：
已确认人/确认时间：
执行的质量门与 smoke 结果（链接或关键结论）：
D1 备份文件名与 sha256（无 D1 变更则写「不涉及」）：
回滚目标（上一健康 Pages 部署 ID + 对应 D1 备份）与遗留项：
```
**反例**：只跑 `npm run build`（其中只含类型检查与构建守卫，不含 Vitest）就直接发布 → 漏掉单测质量门，必须补跑 `npm run test` / `npm run test:all`（质量门全表见 `docs/上手指南.md` §8）。

## 验证
- 上述质量门与 `npm run build` 通过，产物含分语言 404 与 `robots.txt`（sitemap 在 `noindex: true` 时不产出，按 `.opencode/rules/seo.md` 判断）。
- 线上 smoke 按 `ops/deploy/cloudflare/README.md` §3 全部通过；涉及询盘配置时 `ops/deploy/cloudflare/inquiry.md` §6 与 E2E 验收通过。
- D1 查询结果符合预期，备份文件存在且未进入 git 跟踪；回滚路径与备份位置已写入执行记录。
- 写后回读改动过的 `apps/<id>/wrangler.toml`、`_headers`、`_redirects`，确认没有误改；执行记录包含回滚目标与遗留项。

## 移交
- 构建/内容错误：`validate-fix`。
- 新增语言：`add-locale`。
- 页面/导航问题：`page-entry` / `nav-footer`。
- 上线占位替换：本技能按 `ops/deploy/cloudflare/README.md` §5 执行并回填核对。
