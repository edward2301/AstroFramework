# ADR 0002：框架定位为多项目（multi-app）脚手架

- 状态：已接受
- 日期：2026-12-13
- 关联：开发框架设计 §3 / §8；add-industry 技能背景；提升计划

> **名称演进说明（2026-12-14）**：本文记录当时的决策语境，文中 `apps/industry` 指默认 app（原名 `site`，现名 `industry`），`apps/beauty` 指第二个 app（原名 `other`，现名 `beauty`）。当前 app 清单以 `packages/core/src/app-registry.ts` 为准；已删除旧 app，并重建了 `industry` / `beauty` 两个 Pages 项目与 D1 库。下文保留历史名称不改写，以免与决策记录当时的语境冲突。

## 背景

本仓的 `package.json` 用 `workspaces: ["apps/*", "packages/*"]`，通配 `apps/*` 在结构上允许多个 app 共存。但现状是单应用脚手架：`docs/开发框架设计.md` 写「`apps/industry/` 唯一 Astro 应用」，`docs/上手指南.md` 与 `add-industry` 技能写「一套代码 = 一个独立站」并禁止按 host/env 选行业；所有根脚本硬编码 `-w @astro-framework/industry`，tooling / CI / 测试大量硬编码 `apps/industry`。「Monorepo」字样从未进入设计文档，仅在 `check-skills.mjs` 中作为一次旧路径迁移的注记出现。

单应用定位下已做过一次部署配置收敛：把 `wrangler.toml` 上移到仓库根、作为「唯一事实源」以满足 Root=`/` 的 Git 集成约束（见 ADR 0001 与部署手册历史）。该决定服务于单 app；当设计目标变为多 app 后不再成立。

用户明确要把「一个框架承载多个不同项目」定为正式设计目标：多个独立 app 共存于同一仓库，各自独立配置、内容、域名与部署。

## 决策

把框架定位改为 **multi-app 脚手架**：共享框架层（`packages/core`、`packages/tooling`、`packages/tests`、schema 工厂、dict、模板、文档）+ N 个 `apps/` 下的独立 app。每个 app 是一个独立部署单元：

1. **一个 app = 一个 Cloudflare Pages 项目 = 一份 `wrangler.toml` = 一份行业配置 = 一份内容树 = 一个域名**。`apps/industry` 是默认/既有 app，保持现有全部行为。
2. **保留每 app 内部的单站语义**：一次部署 = 一个 `INDUSTRY` + 一套语言 + 一个站点 origin。`add-industry` 的「禁止按 host/env 选行业」规则因此从「每仓库一份」下沉为「每 app 一份」，继续有效——SEO / i18n 的单源约束不被破坏。
3. **内容独立**：每 app 拥有自己的内容根（`apps/<id>/content/{data,pages,config,dict}`），`packages/content/schema.ts` 工厂化以 `contentRoot` 参数化。最初 `industry` 暂指向旧 `packages/content`；随后经逐路径确认，把 industry 内容迁入 `apps/industry/content/`，`packages/content/` 只保留共享 schema 工厂——两个 app 内容树至此完全对称独立（见本文末尾「后续决策」）。
4. **D1 独立**：每 app 一份 D1（`binding` / `database_name` / `database_id` / Secrets 各自独立），隔离、生命周期独立。
5. **Cloudflare 拓扑**：多 Pages 项目要求各项目 `name` 唯一、各自从自己的 Root 读 `wrangler.toml`。因此 **Root = `apps/<id>/`，每 app 一份 `wrangler.toml`**——**有意逆转「根 `wrangler.toml` 唯一事实源」的旧决定**；旧决定服务于单 app（Root=`/`），设计目标改变后不适用。
6. **单一 app 注册表**：新增 `@astro-framework/core/app-registry`（`packages/core/src/app-registry.ts`）作为 app 事实源，tooling / 根脚本 / app 配置统一经 `getAppContext()` 解析路径，不散落硬编码。新增 `add-app` skill 与 `add-industry` 分工：前者建 app，后者改单个 app 的行业。

## 理由

- 通配 `apps/*` 本就允许多个 app，名义上的单应用定位与结构不符，正式确立多 app 目标可消除歧义。
- 多 app 共享框架层，避免把 astro / 内容 schema / 校验脚本复制 N 份。
- 按 app 隔离内容 / D1 / 域名，才称得上「不同项目」，而非同一目录的换皮。
- 不破坏现有 `site` 的全绿构建与 SEO / i18n 单源语义，分阶段迁移、每阶段可验证。

## 后果

- 新增 `app-registry.ts` / `app-context.mjs` / `run.mjs` 与 `add-app` skill；`check-skills.mjs` 按目录枚举 skill（不再维护手写清单）。
- tooling（build-guard、validate-content、check-*、model-redirects、deprecations）与大部分测试需去 `apps/industry` 硬编码、改走 `getAppContext()`。
- 根脚本经 `run.mjs` 保持默认 `industry`，并新增 `*:all`（遍历 `appIds()`）；工程检查由 GitHub Actions `.github/workflows/ci.yml` 并行 `checks` / `build` 两 job（2026-12-27 恢复、2026-12-30 拆为两 job；push / PR 自动执行配置/版本/内容体检/单测/文档/架构/lint/新 App 验收/类型检查与 `build:all`）与推送前本地命令共同执行。
- 部署：每 app 一份 `apps/<id>/wrangler.toml`、Root=app 目录、install 在仓库根跑（依赖与唯一 lockfile 在根）。两个 Pages 项目共用同一 Git 仓库，需用 Build watch paths 区分触发：每项目 include 自身 `apps/<id>/*` + `packages/*` + 根级 `package.json` / `package-lock.json` / `.nvmrc` / `.node-version`，exclude 另一个 app 目录；官方通配符 `*` 已跨目录匹配，不用 `**`。于是 app 内改动只发对应站，共享底座 / 根依赖改动两站都发，纯文档改动都不发。每仓库最多 5 个 Pages 项目；空推送、3000+ 文件变更或 20+ commit 会绕过路径过滤。
- 文档 / 规则 / skill 需同步更新「唯一 Astro 应用」「一套代码 = 一个独立站」等措辞。

## 备选方案（未采纳）

- **共享单一内容树，只换行业配置**：app 之间只是换皮，不是真正独立项目，不符合「不同项目」目标。
- **单一 D1 加 app 区分列**：省数据库但与「一 app = 一事实源」耦合，生命周期不独立。
- **Root=`/` + 构建期物化多份 wrangler.toml**：Cloudflare 从 Root 只读一份配置，无法支撑多个 `name` 不同的 Pages 项目；不可行。
- **新增 app 时复制整个仓库**：失去共享框架层，维护成本随 app 数线性增长。

## 后续决策：site 内容根归位（两 app 对称）

初始落地时 `site` 暂用旧 `packages/content` 而 `other` 用 `apps/beauty/content`，两者不对称且 `packages/content` 混装了共享 schema 代码与 site 内容数据。经逐路径确认后完成归位：

- `packages/content/{config,data,dict,pages}` 用 `git mv` 迁到 `apps/industry/content/`，`packages/content/` 只留共享的 `schema.ts` + `package.json`（后者 exports 收窄为 `./schema`）。
- `site` 的 `content.config.ts` 像 `other` 一样传 `contentRoot: new URL('../content/', import.meta.url)`；`app-registry` 的 `industry.contentDir` 改指新根。
- 清理 `apps/beauty/content/schema.ts` 与 `package.json` 两个无人 import 的死副本，两 app 内容树至此完全对称（都只有 config/data/dict/pages）。
- 结果：删任一 app 不影响另一个，`packages/` 仅含共享底座代码，不再夹带任何 app 的内容数据。
