# 框架升级指南

本仓采用单仓库统一版本：根 `package.json` 的 `version` 是所有 `apps/*` 与 `packages/*` 的共同版本，
变更记录在 [CHANGELOG.md](../CHANGELOG.md)。不单独发布各 workspace 包。

## 1. 当前框架版本

以根 `package.json` 的 `version` 为准（不在文档里另存副本）。执行 `npm run check:version` 会同时核对：
根 `package.json`、所有 App / package workspace 的 `package.json`、`package-lock.json` 的根与
workspace 条目，以及 `CHANGELOG.md` 是否包含当前版本标题。

## 2. 版本号与格式变更判定

- 破坏现有 App 配置、内容 Schema 或生成器参数：升 MAJOR。
- 新增向后兼容功能：升 MINOR。
- 修复脚本或校验 bug：升 PATCH。

配置结构的唯一 owner 是 `packages/core/src/config-schema.ts`（行业配置取值在
`apps/<id>/content/config/vertical.json`）；内容 Schema 的 owner 是 `packages/content/schema.ts`；
App 生成模板在 `packages/tooling/app-templates/`。某次升级是否涉及配置 Schema、内容 Schema 或模板格式，
以 `CHANGELOG.md` 对应版本条目为准；条目标注 Breaking / Changed 时，先按下节完成迁移再上线。

发布统一版本时一次性更新根 `package.json`、`apps/*/package.json`、`packages/*/package.json` 与
`package-lock.json`，不要只改根版本。

## 3. 升级步骤与迁移命令

通用升级步骤（每个 App 一致）：

```sh
git pull
npm ci
npm run check:version
npm run check:app-config
npm run check:docs
```

若 `CHANGELOG.md` 的对应版本条目给出本次格式迁移命令，再按条目顺序执行迁移脚本；没有真实格式变化时
不创建空迁移系统，也不执行额外迁移。

升级后对每个 App 验证（`<id>` 替换为 `apps/<id>` 的 id）：

```sh
npm run validate -- --app <id>
npm run check -- --app <id>
npm run build -- --app <id>
```

跨 App 一起验证可用 `npm run validate:all`、`npm run test:all`、`npm run build:all`。单测是仓库级套件，不按单 App 过滤（不要用 `npm run test -- --app <id>`）。

## 4. 每个 App 的升级验证

- 内容与路由：`npm run validate -- --app <id>`（跨条目、SEO、配对、引用完整性）。
- 单测：`npm run test:all`（仓库级套件，不按单 App 过滤）。
- 类型检查：`npm run check -- --app <id>`。
- 完整构建：`npm run build -- --app <id>`（含构建守卫、产物链接/样式/301 检查）。
- 有配置或权限变化时：`npm run check:app-config` 与 `npm run test:all`（含 `opencode.json` 护栏契约）。
- 需要统计/预算与版式回归时另行执行 `npm run check:layout`、`npm run check:budget -- --strict`、`npm run test:visual`。

## 5. 回滚方式

- 升级提交尚未发布：`git revert <升级提交>`（或回退到上一版本 tag/commit），然后 `npm ci` 并运行
  `npm run check:version`、`npm run build -- --app <id>` 确认恢复。
- 已生成/导入但尚未提交：`content:import` 在 validate/build 失败时自动恢复覆盖文件并删除新增文件；
  `add-app` 失败时自动回滚目标目录、`app-registry.ts`、既有 `opencode.json` 与 `package-lock.json`。
  成功但尚未提交的改动按需用 `git status` 核对后手工还原对应文件。
- 已发布的构建：在 Cloudflare Pages 控制台回滚到上一个成功部署，并把仓库恢复到对应版本后重新构建；
  D1 数据结构变更的回滚须按当次迁移说明单独处理，不能只回退代码。
