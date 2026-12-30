# ADR 0002：框架定位为多项目（multi-app）脚手架

- 状态：已接受（新增 app 的创建方式已由 `npm run add-app` 生成器落地）
- 日期：2026-12-13
- 关联：[开发框架设计](../开发框架设计.md) §1.2（多 app 模型）· §3（目录约定）· §9（共享边界）；[上手指南](../上手指南.md) §11（新增 App）；当时外部规划材料（未入库）；早期模板包方案后被 [ADR 0003](0003-template-packs.md) 取代

> **名称演进说明**：本文决策语境中，`site` 后来更名为默认 app `industry`（`apps/industry`），早期另一示例名 `other` 对应后来的 `beauty`（`apps/beauty`）。下文历史语境里的旧名称保留以便溯源；**当前 app 清单、目录与默认 app 一律以 `packages/core/src/app-registry.ts` 为准**。

## 背景

决策当时仓库 `package.json` 的 workspaces 已是 `apps/*` + `packages/*`，但代码定位仍是单应用脚手架：文档写单一 Astro 应用，根脚本与 tooling/测试大量硬编码默认 app 路径。此前为适配单 app 的 Root=`/` 部署，曾把 `wrangler.toml` 上移到仓库根作为「唯一事实源」（见 [ADR 0001](0001-pages-functions-inquiry.md)）；当目标改为多独立项目共存时，这一配置归属不再成立。

用户明确把「一个框架承载多个不同项目」定为正式设计目标：多个独立 app 共存于同一仓库，各自独立配置、内容、域名与部署。

## 决策

把框架定位改为 **multi-app 脚手架**：共享底座（`packages/core`、`packages/tooling`、`packages/tests`、`packages/content/schema.ts` 的 schema 工厂、文档，以及后来 [ADR 0004](0004-inquiry-shared-handler.md) 收敛的 `packages/inquiry`）+ N 个 `apps/` 下的独立 app。注意：**字典 `dict`、行业配置与内容数据都是各 app 独有，不在共享底座**。每个 app 是一个独立部署单元：

1. **一个 app = 一个 Cloudflare Pages 项目 = 一份 `apps/<id>/wrangler.toml` = 一份行业配置 = 一份内容树 = 一个域名**。
2. **保留每 app 内部的单站语义**：一次部署 = 一个 `INDUSTRY` + 一套语言 + 一个站点 origin。「禁止按 host/env 选行业」规则下沉为「每 app 一份」，继续有效。
3. **内容独立**：每 app 拥有自己的内容根 `apps/<id>/content/`，`packages/content/schema.ts` 工厂化并以 `contentRoot` 参数化，共享 `packages/content/` 只保留 schema 代码。
4. **D1 独立**：每 app 一份 D1（独立 binding/database_name/database_id 与 Secrets），生命周期独立（单库边界运维细则见 `ops/deploy/cloudflare/d1.md` §1）。
5. **Cloudflare 拓扑**：Root = `apps/<id>/`，每 app 一份 `wrangler.toml`——**有意逆转「根 `wrangler.toml` 唯一事实源」的旧决定**；install 在仓库根跑、共用根 lockfile。
6. **单一 app 注册表**：`packages/core/src/app-registry.ts` 为 app 事实源，tooling / 根脚本经 `getAppContext()` 解析路径。新增 app 由 `npm run add-app` 生成器完成生成与登记，`add-industry` 负责改单个 app 的行业（分工见 `framework-arch` 决策树）。

## 理由

- workspaces 本就允许 `apps/*`，正式确立多 app 目标可消除名义与结构歧义。
- 多 app 共享框架底座，避免把构建、schema 与校验逻辑复制多份。
- 按 app 隔离内容 / D1 / 域名，才称得上「不同项目」，而非同一目录换皮。
- 在不破坏单站 SEO / i18n 单源语义的前提下分阶段迁移，每阶段可验证。

## 后果与当前状态

- `app-registry.ts`、`packages/tooling/shared/app-context.mjs` 与 `packages/tooling/run.mjs` 支撑多 app 分发；`npm run build`/`check` 等根脚本默认跑默认 app，另提供 `*:all` 跨 app 脚本（命令全表见 `docs/上手指南.md` §2.2）。
- 新增 app 的起点创建已从「手工复制 src 再手工登记」演进为 **`npm run add-app` 生成器**（参数、模板、回滚与验收见 `docs/上手指南.md` §11、`.opencode/skills/add-app/SKILL.md` 和 `packages/tooling/app-templates/README.md`）。
- CI 与部署：`.github/workflows/ci.yml` 以并行两 job 作工程质量门（执行项见 `docs/上手指南.md` §8），生产部署仍由各 Pages 项目走 Git 集成；分支保护是否阻断合并见 `ops/deploy/cloudflare/README.md` §1。
- 多 Pages 项目共用仓库时的 Root、build command、Build watch paths 与平台项目数上限等运维配置归 `ops/deploy/cloudflare/README.md` §1（owner），本文不复制 watch 列表。

## 备选方案（未采纳）

- **共享单一内容树，只换行业配置**：app 之间只是换皮，不是真正独立项目。
- **单一 D1 加 app 区分列**：数据库生命周期与「一 app 一事实源」耦合。
- **Root=`/` + 构建期物化多份 wrangler.toml**：Cloudflare 从 Root 只读一份配置，不可行。
- **新增 app 时复制整个仓库**：失去共享框架层，维护成本随 app 数线性增长。

## 后续决策记录：内容根归位（已完成）

初始迁移时默认 app（当时 `site`）曾暂用旧 `packages/content` 内容数据，与另一 app 不对称。随后已逐路径确认完成归位：

- 默认 app 内容迁入 `apps/industry/content/`，`packages/content/` 只保留共享 `schema.ts` 与包配置（exports 收窄到 schema 子路径）。
- 两个 app 的 `apps/<id>/src/content.config.ts` 都通过 `contentRoot` 指向各自 `content/` 树，`app-registry` 的 `contentDir` 与之一致。
- 结果：删除任一 app 不影响另一个，`packages/` 不夹带任何 app 的内容或品牌数据。当前目录与内容树约束见 `docs/开发框架设计.md` §1.2 与 §3。
