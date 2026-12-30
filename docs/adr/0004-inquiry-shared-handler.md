# ADR 0004：询盘 handler 收敛为内部共享模块

- 状态：已接受
- 日期：2026-12-23
- 关联：[ADR 0001](0001-pages-functions-inquiry.md)（Pages Functions + D1 询盘）· [ADR 0003](0003-template-packs.md)（app 自治 + 共享底座）；[开发框架设计](../开发框架设计.md) §9.3（共享准入）

## 背景

决策当时 `apps/industry` 与 `apps/beauty` 的 `apps/<id>/functions/api/inquiry.ts` 各自持有字节相同的大段实现（当时约 419 行），覆盖请求体上限、字段白名单、Turnstile、按邮箱限流、去重、D1 持久化与邮件通知。两份独立实现导致安全修复与行为变更必须双处同步，存在遗漏风险。

[ADR 0003](0003-template-packs.md) 要求共享底座只放与页面设计无关的共享逻辑。询盘 handler 与视觉设计无关，且两 app 的业务语义与修改节奏一致，符合共享准入规则。

## 决策

1. 设立 `packages/inquiry`（`@astro-framework/inquiry`），`src/handler.ts` 持有唯一 `onRequestPost` 实现，只从 `@astro-framework/core` 导入纯校验/摘要函数，不导入任何 app 模块、不读取 app 名称或资源 ID。
2. 各 app 的 `apps/<id>/functions/api/inquiry.ts` 保留为 Pages Functions 入口，只薄导出共享 handler（`export { onRequestPost } from '@astro-framework/inquiry/handler'`），由各自的 `context.request` / `context.env` / `context.waitUntil` 注入运行环境。
3. **`packages/inquiry` 是内部 TypeScript 共享模块，不是独立服务**：不监听端口、不拥有独立域名、不单独部署、不新增 URL 或基础设施；各 app 仍是独立 Pages 项目、独立 D1 与独立 Secrets。
4. 契约测试对多个入口执行同一组用例并断言薄导出一致；当前包导出 `@astro-framework/inquiry/handler` 已在两 app 中正常解析使用（无需退回相对路径复制源码）。

## 理由

- 业务语义相同且安全修复必须一处完成，符合 `docs/开发框架设计.md` §9.3 的共享准入规则。
- 运行拓扑、接口、响应格式、D1 模型与 Secrets 隔离均不变，风险局限在模块解析一层。
- 不引入独立询盘服务、队列或额外配置中心，维持 [ADR 0001](0001-pages-functions-inquiry.md) 的简单链路。

## 后果与当前状态

- `packages/inquiry` 已是正式 npm workspace（`package.json` exports 暴露 `./handler`），由各 app 的 `astro check` 严格类型检查；运行期键集合统一读 `packages/inquiry/runtime-config.json`（配置与运维见 `ops/deploy/cloudflare/inquiry.md`）。
- 共享实现的正确性由 `packages/tests/inquiry-api.test.ts`（入口契约）与 `packages/tests/inquiry-d1.integration.test.ts`（真实 SQL）等测试守护，具体运行方式见 `docs/上手指南.md` §8。
- 未来若各 app 的询盘流程出现稳定分化，按共享准入规则把差异留回 app 入口或拆回各自实现，不把业务特例塞进共享 handler 开关。

## 备选方案（未采纳）

- **维持多份独立实现**：安全修复需多处同步，易遗漏。
- **独立询盘 API 服务 / Worker + Queue**：增加部署单元与运维复杂度，超出当前业务规模（在 [ADR 0001](0001-pages-functions-inquiry.md) 的「备选方案（未采纳）」一节中同样已否决独立 Worker + Queue 方案）。
