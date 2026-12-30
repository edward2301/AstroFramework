# ADR 0003：取消模板包，回归 app 自治 + 共享底座

- 状态：已接受（取代早前「可插拔模板包」方案；新增 app 生成方式已升级为生成器）
- 日期：2026-12-18
- 关联：[ADR 0002](0002-multi-project-apps.md)（多 app 脚手架）· [ADR 0004](0004-inquiry-shared-handler.md)（共享询盘 handler）；[开发框架设计](../开发框架设计.md) §1.2 与 §9；`.opencode/skills/add-app/SKILL.md`

## 背景

多 app 脚手架早期曾用 `check-doc-sync` 当时编号的骨架对齐检查（#9/#15，编号与现行脚本规则不同，勿对照现行编号）把各 app 的 `src/**` 锁到统一骨架，导致页面设计无法分化。随后曾尝试「模板包 + 构建期合成」（中央源 + pack 配置合成到生成目录、app 不持有完整物理 `src/**`）。实践证明该方向偏离了目标：用户要的是**每个 app 自主设计页面，只共享框架底座**，合成层与变体注册表反而限制了 app。

## 决策

**取消模板合成层，回归 app 自治**（其中工具与生成方式按当前实现表述）：

1. 每个 app 自己持有完整 `apps/<id>/src/**`（路由 / Body / 组件 / 布局 / lib / data / i18n / 样式），可自由设计与演化，app 之间不要求字节一致。
2. 共享底座只放 app-agnostic 纯逻辑与工具：`packages/core`（路由/语言/配置结构/评估/注册表等纯逻辑）、`packages/tooling`（构建守卫、校验与生成脚本等）、`packages/content/schema.ts`（schema 工厂），以及 [ADR 0004](0004-inquiry-shared-handler.md) 收敛的 `packages/inquiry` 与共享测试 `packages/tests`。`packages/*` 不夹带任何 app 的页面设计或业务内容。
3. 已删除早期中央模板合成体系（app-template / framework-skeleton / template-packs / compose-pack / pack-contract / generate-app 等旧包与脚本）；现存的 `packages/tooling/app-templates/` 是 **`add-app` 生成新 App 时的起点模板**（不是运行时或构建期合成层，见 `packages/tooling/app-templates/README.md`）。
4. `check-doc-sync` 只保留机械可查的文档/配置漂移检查（具体清单以 `packages/tooling/check-doc-sync.mjs` 头部为准），**不约束 app 的页面设计或跨 app 字节对齐**；仅白名单内的单点共享契约由 `packages/tests/app-shared-contract.test.ts` 做同步守卫。CI 为并行工程质量门（见 `docs/上手指南.md` §8），不做骨架对齐。
5. 新增 app 通过 **`npm run add-app` 生成器**创建：从行业机器模板与参考 App（`--from`，默认 default App）代码起点生成新 app，自动登记 `packages/core/src/app-registry.ts`、同步权限配置与 lockfile，失败自动回滚；生成后各 app 独立演化。步骤与验收见 `docs/上手指南.md` §11 和 `add-app` 技能。

## 理由

- 独立站的业务与视觉方向不同，页面设计本就应独立演化；统一骨架或合成层与这个目标冲突。
- app 自治后，改某站版式不需要先改中央源再重新生成，认知负担最低。
- 共享底座收敛到纯逻辑与单点契约，既保留复用价值，又不限制设计。

## 后果与当前状态

- 各 app 自持完整 `apps/<id>/src/`、`functions/`、`public/` 与 `content/`；早期合成目录与模板包配置文件已不存在。
- 质量门不做跨 app 页面字节对称；`packages/tooling/app-templates/` 只负责「新站出生时的起点」，与运营内容模板目录 `templates/` 严格区分（各自 README 有互相消歧说明）。
- Pages 的 Build watch paths 只需覆盖自身 app 与 `packages/*` 等共享改动（配置 owner 为 `ops/deploy/cloudflare/README.md` §1），不依赖模板合成配置。
- 新增 app 的验收通过沙盒生成检查（`npm run check:new-app`）与全 app 测试/构建保障，不污染正式 `apps/`（清单见 `add-app` 技能的「验证」）。
