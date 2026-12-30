# Changelog

本仓采用单仓库统一版本：根 `package.json`、所有 `apps/*` 与 `packages/*` 的 workspace 版本保持一致，
由 `npm run check:version` 校验；版本号按破坏性变更 MAJOR、兼容新增 MINOR、修复 PATCH 递增。

## [0.0.1] - 2026-12-30

### Added

- `check:app-config`：App 注册表与 workspace 配置一致性检查（唯一性、路径归属、wrangler/D1、默认 App）。
- `add-app`：从行业模板与参考 App 代码骨架生成新 App（含 dry-run、占位 D1、边界回滚与 `opencode.json` 权限同步）。
- `packages/tooling/app-templates/`：`industrial` / `beauty` 行业模板与基础配置模板。
- `content:import`：按当前 JSON / Markdown 内容格式批量导入，失败自动回滚。
- `check:version`：统一版本检查（根 package、workspace package 与 lockfile、CHANGELOG 标题）。
- `check:new-app`：在临时目录生成测试 App 做结构验收，不污染正式 `apps/`。
- CI 拆为并行 `checks` 与 `build` 两个 job。

### Fixed

- `app-settings-guard` 测试改为按注册表遍历，不再写死两个 App。
