# ADR 0003：取消模板包，回归 app 自治 + 共享底座

- 状态：已接受（取代早前「可插拔模板包」方案）
- 日期：2026-12-18
- 关联：ADR 0002（多 app 脚手架）；`.opencode/skills/add-app/SKILL.md`

## 背景

多 app 脚手架早期用 `check-doc-sync` #9/#15 把每个 app 的 `src/**` 逐字节锁到统一骨架，导致各 app 页面设计无法不同。为解决它，曾引入「模板包 + 构建期合成」：中央源 + `pack.json` + `template.json` + `overrides/**` + `design.json` 合成到 `.generated/src`，app 不持有物理 `src/**`。

实践表明该方案方向错误：用户要的不是「统一契约下的可插拔模板」，而是**每个 app 完全自主设计页面，只共享框架底座**。合成层、BodyKey 契约、变体注册表反而把 app 绑住，且增加了大量间接层。

## 决策

**取消模板层，回归 app 自治**：

1. 每个 app 自己持有完整 `apps/<id>/src/**`（路由 / Body / 组件 / 布局 / lib / data / i18n / 样式），可自由设计与演化，app 之间互不约束、不要求字节一致。
2. 共享底座只放 app-agnostic 纯逻辑与工具：`packages/core`（routing / evaluate / validate / deep-strict / config-schema / collections / text / industry-loader / app-registry）、`packages/tooling`（build-guard / validate-content / check-* / model-redirects / run / app-context）、`packages/content/schema.ts`（内容集合 schema 工厂），以及后续 ADR 0004 收敛的 `packages/inquiry`（询盘 handler）。`packages/*` 不夹带任何 app 的页面设计或内容。
3. 删除模板体系：`packages/app-template` / `packages/framework-skeleton`、`packages/template-packs/editorial`、`compose-pack.mjs`、`pack-contract.mjs`、`app-template.mjs`、`design-contract.ts`、`template-registry.ts`，以及生成器 `generate-app.mjs` 与两个 verify 脚本。
4. `check-doc-sync` 回归「不约束设计」：删除 app 骨架对称、token/零二进制、标识改写、字节漂移、合成有效性等检查；只保留机械可查的漂移类型（内容计数/版本/命令表/多语言债/Secrets 卫生/迁移登记/过期 token/相对链接/文档内路径等，清单以 `check-doc-sync.mjs` 头部为准；GitHub Actions 于 2026-12-27 恢复、2026-12-30 调整为并行 `checks` / `build` 两 job，相关镜像规则仍不再存在；只有 `app-shared-contract.test.ts` 对白名单内单点链路做同步守卫）。
5. 新增 app 按 `add-app` 手工建：复制既有 app 的 `src/**` 作为起点，登记 `app-registry`，之后各自演化（2026-12-30 更新：已由 `npm run add-app` 生成器取代手工复制/登记，生成后各 app 仍独立演化；GitHub Actions 为并行 `checks` / `build` 两 job）。

## 理由

- 独立站的内容不同，页面设计本就应不同；统一契约与合成层与这个目标冲突。
- app 自治后，改某站版式不需要先改中央源再重新生成，认知负担最低。
- 共享底座收敛到纯逻辑，复用价值保留（schema、校验、路由、SEO 工具），又不限制设计。

## 后果

- app 的 `src/**`、`functions/`、`public/{_headers,_redirects,favicon.svg}` 恢复为受控文件；`.generated/`、`brand/`、`template.json`、`content/config/design.json` 删除。
- 质量门不再做跨 app 骨架对齐；两 app 的 `dist` 可以完全不同（本轮迁移时保持当前视觉不变，作为基线）。
- Cloudflare Pages watch paths 继续用 `apps/<id>/*` + `packages/*`，无需改。
- 全量构建与迁移前逐文件比对验证零可见变化。
