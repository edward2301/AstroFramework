# Cloudflare Pages 部署与运维

静态 Astro 站点部署在 Cloudflare Pages；询盘由 Pages Functions 写入每个 app 自己的 D1。

| 主题 | owner |
|---|---|
| Pages 项目、域名、构建、部署、回滚、smoke、路由规则 | 本文 |
| D1 初始化、迁移、查询、备份恢复、保留期 | [d1.md](d1.md) |
| Secrets、Turnstile、Email Sending、限流与反垃圾 | [inquiry.md](inquiry.md) |

静态资产（图片 / PDF）始终由 `apps/<id>/public/` 随 `dist/` 发布，不使用 Workers KV / R2；KV 当前未接入。

## 1. 环境与项目配置

- Node 版本以 `.nvmrc` 为准；`npm ci` 安装依赖；`npx wrangler login` 交互登录。
- 非交互环境用 `CLOUDFLARE_API_TOKEN`（Pages: Edit、D1: Edit）与 `CLOUDFLARE_ACCOUNT_ID`；不写入仓库，本地可放根目录 `.dev.vars`（已忽略）。

每个 app 的 `apps/<id>/wrangler.toml` 是其 Pages 项目与 D1 的唯一事实源；`name` 全仓唯一，Root directory = `apps/<id>/`。当前 app：`industry`（默认）、`beauty`。

| 字段 | 说明 |
|---|---|
| `name` | Pages 项目名，与 app id 同名且全仓唯一 |
| `pages_build_output_dir = "dist"` | 相对 app 根目录的输出目录 |
| `[[d1_databases]]` | binding `DB`、`database_name` 与 app id 同名、真实 `database_id`；同一 id 不得被两个 app 复用。每 app 只有一份 D1，不设 staging / preview 库；本地用 `--local`，Pages 预览复用生产绑定 |
| `[vars]` | 仅作仓库留档；运行期 Secrets 不得写同名 var，否则会替换并删除线上 Secret |

页面的静态渲染不读 D1；运行期配置与 Secrets 见 [inquiry.md](inquiry.md) 与 `packages/inquiry/runtime-config.json`。新增 app 走 `add-app` 技能。

### Pages 项目与 Git 集成

生产发版走 **Git 集成**：本地检查通过后 push / 合并到 `main`（分支保护允许直推，仍禁止强推与删除分支），由 Cloudflare 云端 build + deploy；本地 `npm run deploy` 仅在无 Git 集成时备用。仓库根的 `.github/workflows/ci.yml` 是并行 `checks`（App 配置、统一版本、内容体检、单测、文档对账、架构守卫、lint、新 App 验收与类型检查）与 `build`（`build:all`）两 job 工程质量门，不负责部署；直接推 `main` 时 CI 与 Pages 构建并行，CI 结果不会阻断本次 Pages 部署，要阻断合并需在 GitHub 启用 PR 要求并把 `checks` / `build` 设为必需检查。

每个 app 一个 Pages 项目：

| 配置项 | 值 |
|---|---|
| Root directory | `apps/<id>/` |
| Build command | `cd ../.. && npm ci && cd apps/<id> && npm run build`（不要传 `--app`；依赖与 lockfile 在仓库根） |
| Build output directory | 由 `wrangler.toml` 的 `pages_build_output_dir` 指定 |
| 构建变量 `SKIP_DEPENDENCY_INSTALL` | `1`（依赖统一由根安装） |
| 构建变量 `NODE_VERSION` | 与 `.nvmrc` 一致 |
| Build watch paths | include：`apps/<id>/*`、`packages/*`、`package.json`、`package-lock.json`、`.nvmrc`、`.node-version`；exclude：另一个 app 的 `apps/<id>/*`（用 `*` 不用 `**`） |
| 生产分支 | `main` |
| 构建变量 `PUBLIC_TURNSTILE_SITE_KEY` | 公开 site key，注入前端 widget；发布 / Cloudflare 构建缺失会被阻断；值见 [inquiry.md](inquiry.md) |

Functions 入口在 `apps/<id>/functions/api/inquiry.ts`，D1 与 Pages 配置在 `apps/<id>/wrangler.toml`；`wrangler pages deploy` 不支持 `--config`，本地直传须进入 app 目录执行。

**域名来源**：`apps/<id>/astro.config.mjs` 的 `site` 唯一来源，优先级为显式 `SITE_URL` > Pages 注入的 `CF_PAGES_URL`（`stableOrigin()` 稳定化后缀）> 各 app 配置内的 `https://<app>.pages.dev` 回退。自定义域绑定后按真实域名配置 `SITE_URL`；`CI=true` / `REQUIRE_REAL_DOMAIN=1` 时占位域名（`example.com` / `localhost` / `yourdomain.com`）会构建失败，`REQUIRE_REAL_DOMAIN=1` 还会把占位内容升级为错误。构建守卫挂在 `astro:build:start` / `astro:build:done`，直接 `astro build` 也会执行域名/占位/询盘构建变量守卫、内容体检、文档对账、链接检查、样式完整性检查、404 复制与 301 生成。

逐页 `lastmod` 依赖完整 git 历史；Pages 构建若为浅克隆需关闭。Build watch paths 的 Dashboard 操作需在两个项目各配置一次。

## 2. 部署、回滚与事故处置

**发布步骤**：

1. 本地工程检查通过：类型检查 `npm run check:all`（各 app `astro check`，单 app 用 `npm run check`）、`npm run check:docs`、`npm run check:architecture`、`npm run lint`、`npm run test:all`、`npm run build -- --app <id>`；必要时加 `npm run check:layout` / `npm run check:budget -- --strict` / `npm run test:visual`。`.github/workflows/ci.yml` 在 push `main` / PR 后自动重跑 `checks`（App 配置、统一版本、内容体检、单测、文档对账、架构守卫、lint、新 App 验收与类型检查）与 `build`（`build:all`）；layout / budget / visual 仍按需本地执行。
2. 按 `docs/production-acceptance.md` 完成人工验收。
3. push / 合并到 `main`，由 Cloudflare Pages Git 集成自动部署；核对部署 commit SHA 与预期发布 SHA 一致，并确认该 commit 的 `checks` 与 `build` 状态均通过。

本地备用路径：`npm run deploy -- --app <id>`（构建后 `wrangler pages deploy`）；不替代 Git 集成。

**预览与静态回滚**：

- 默认用本地 `npm run dev` / `npm run preview` 验收，**暂不采用 Cloudflare Pages 云端预览部署**；需要时可用 `(cd apps/<id> && npx wrangler pages deploy --branch preview)`，但 D1 仍绑定生产库，写入会落到生产数据。
- 静态回滚：Cloudflare 控制台或 `npx wrangler pages deployment list` 选择上一健康部署回滚；回滚只影响静态产物，不回滚 D1。回滚后重跑下方 smoke。

**事故处置**：

- 发布前检查：类型检查 `npm run check:all`（或 `npm run check`）、`npm run check:docs`、`npm run check:architecture`、`npm run lint`、`npm run test:all`、`npm run build`、`npm run check:redirects`；涉及 D1 迁移时先在本地 `--local` 或一次性临时库验证（见 [d1.md](d1.md)），再发布代码。
- 故障定位顺序：D1_ERROR（表 / 字段 / binding）→ Turnstile（Secret / hostname / action）→ 邮件通知（`notification_status` / `notification_error` / Activity log）→ Pages 路由 / 缓存头。
- 数据错误或迁移失败：先导出当前 D1，按 [d1.md](d1.md) 恢复；Pages 回滚不会恢复数据。
- 邮件失败但线索已入库：不重发前端请求，按 `notification_status='failed'` / `config_missing` 排查配置或人工补发。
- 实时日志：`npx wrangler pages deployment tail`（受网络影响）；无法连接时直接查 D1 与发送接口错误码。

## 3. 部署后验证（smoke）

将 `<domain>` 替换为目标 app 的真实域名：

```sh
# ① 不存在路径必须 404
curl -sI https://<domain>/this-does-not-exist/ | head -1
# ② /404.html 直访 301 到首页
curl -sI https://<domain>/404.html | head -1
# ③ 漏尾斜杠 3xx 补齐
curl -sI https://<domain>/products/category-a | head -3
# ④ 正常页 200
curl -sI https://<domain>/products/category-a/ | head -1
# ⑤ 中文 404 的 html lang
curl -s https://<domain>/zh/this-does-not-exist/ | grep -o '<html lang="[^"]*"'
# ⑥ 旧型号路径 301（多 app 必须传 --app）
npm run check:redirects -- --app <id> --base https://<domain>
# ⑦ 安全响应头
curl -sI https://<domain>/ | grep -iE 'x-content-type-options|referrer-policy|permissions-policy'
# ⑧ 无 token 的询盘请求应为 400（503 = 缺 TURNSTILE_SECRET，切勿移除 secret）
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<domain>/api/inquiry \
  -H 'Content-Type: application/json' \
  -d '{"model":"A1","qty":"200","name":"Test","email":"test@example.com","locale":"en"}'
# ⑨ D1 binding 只读查询（<DB> 取该 app wrangler.toml 的 database_name）
npx wrangler d1 execute <DB> --remote --config apps/<id>/wrangler.toml --command "SELECT 1"
```

`/api/inquiry` 10 秒内连测超过 5 次会命中边缘限流（429），连测请间隔 >10 秒。smoke 历史以 git 提交记录为准；验收勾选见 `docs/production-acceptance.md`。

## 4. 路由规则：`_headers` 与 `_redirects`

| 规则 | 位置 | 作用 |
|---|---|---|
| 安全响应头 | `apps/<id>/public/_headers` | `X-Content-Type-Options: nosniff`、`Referrer-Policy`、`Permissions-Policy`；刻意不设 CSP / HSTS（CSP 漏配会挡 Turnstile，HSTS 难撤回，见 `_headers` 头注释） |
| 404 产物 `no-store` | `apps/<id>/public/_headers` | 禁止边缘缓存固化错误页（含各语言前缀 404 产物） |
| 404 直访 301 | `apps/<id>/public/_redirects` | 避免错误页被当正常页收录；只作用于直接请求 `/404.html` |
| 尾斜杠补齐 | Cloudflare Pages 默认 | 目录式产物自动补齐，不要写通配 rewrite |
| `_astro/` 长缓存 | `public/_headers` | hash 文件缓存一年 |
| 图片缓存 | `public/_headers` | 同名覆盖的运营资产非 hash，缓存 1 天（覆盖次日生效） |
| sitemap / robots 不缓存 | `public/_headers` | 新页面及时发现 |
| 旧链接 301 | `public/_redirects` + 构建期 `model-redirects.mjs` | 精确匹配；型号旧路径由构建期追加到 `dist/_redirects` |

同一路径多条规则会合并响应头；不要写 SPA fallback `/* /index.html 200`。

**分语言 404**：`apps/<id>/src/pages/[lang]/404.astro` 按 `LOCALES` 产出页面，`build-guard.mjs` 在 `build:done` 复制为 `dist/<prefix>/404.html`；根 404 由 `src/pages/404.astro` 产出。新增语言时按语言前缀给 `_headers` / `_redirects` 各补两条规则。

## 5. 上线前必须替换

以下为全仓唯一权威清单；占位扫描与验收由 `REQUIRE_REAL_DOMAIN=1` / `REQUIRE_REAL_CONTENT=1` 与 `docs/production-acceptance.md` 执行。

| 项 | 位置 | 说明 |
|---|---|---|
| 域名 | `apps/<id>/astro.config.mjs` 的 `site` | canonical / sitemap / robots 唯一来源 |
| 域名绑定 | Cloudflare Pages 自定义域 | 与 `site` 一致 |
| Pages 项目名 | `apps/<id>/wrangler.toml` 的 `name` | 全仓唯一 |
| D1 | `apps/<id>/wrangler.toml` 的 `database_id` + 迁移 | 按 [d1.md](d1.md) 初始化并核对表结构 |
| ICP / 索引开关 | `apps/<id>/content/config/site.json` | `icp` 填真实备案号或留空；`noindex` 按站点决定（当前保持 `true`） |
| 品牌标识 / 分享图 / 型号图 | `apps/<id>/public/` | 占位资源由运营同名替换 |
| 公司信息 / 站名 | `apps/<id>/content/config/organization.json` / `site.json` | 真实身份与标题后缀 |
| Turnstile 与邮件 | Cloudflare Pages 构建变量 + Secrets | 按 [inquiry.md](inquiry.md) 配置并验证 |
| Wrangler 凭据 | `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | 仅直传或运维命令使用，不进仓库 |

替换后按 smoke 清单逐条实测；`REQUIRE_REAL_DOMAIN=1` 时占位域名或占位内容会阻断构建。`noindex` 不强制改 `false`，开放索引时改 `site.json` 并用 `REQUIRE_NOINDEX_FALSE=1` 过闸。

**发布前检查（按需手动执行）**：`REQUIRE_REAL_CONTENT=1 npm run validate -- --app <id>`、`SITE_URL=https://<domain> REQUIRE_REAL_DOMAIN=1 npm run build -- --app <id>`、`npm run check:secrets -- --app <id>`。（命令见 `docs/上手指南.md` §2.2，质量门见 §8。）

## 6. 常见运维命令

| 想做什么 | 命令 / 位置 |
|---|---|
| 看当前账号与权限 | `npx wrangler whoami` |
| 看 Pages 部署历史 / 回滚 | `npx wrangler pages deployment list` / Cloudflare 控制台 |
| 看 Pages 实时日志 | `npx wrangler pages deployment tail` |
| 看 D1 库列表 | `npx wrangler d1 list`（详见 [d1.md](d1.md)） |
| 看构建期校验 | 部署日志中的构建守卫输出（validate-content / check-doc-sync / check-links / check-css-scope） |
| 访问趋势 | Cloudflare Web Analytics |
