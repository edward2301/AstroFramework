# ADR 0004：询盘 handler 收敛为内部共享模块

- 状态：已接受
- 日期：2026-12-23
- 关联：ADR 0001（询盘链路采用 Pages Functions + D1）、ADR 0003（app 自治 + 共享底座）；`docs/共享代码边界.md` §2；`docs/改进计划.md` R02 / X06

## 背景

`apps/industry/functions/api/inquiry.ts` 与 `apps/beauty/functions/api/inquiry.ts` 字节一致（419 行），共享同一套请求体上限、字段白名单、Turnstile 验证、按邮箱限流、业务去重、D1 持久化与邮件通知流程。两份独立实现导致安全修复与行为变更必须双处同步，存在遗漏风险。

ADR 0003 要求共享底座只放 app-agnostic 纯逻辑与工具，不为降行数强行抽取页面与组件。询盘 handler 与页面设计无关，且两 app 的业务语义与修改节奏长期一致，符合 `docs/共享代码边界.md` §2 的共享准入规则。

## 决策

1. 新增 `packages/inquiry`（`@astro-framework/inquiry`），`src/handler.ts` 持有唯一的 `onRequestPost` 实现，仅从 `@astro-framework/core` 导入纯校验/摘要函数，不导入任何 app 模块，不读取 app 名称或资源 ID。
2. `apps/<id>/functions/api/inquiry.ts` 保留为 Pages Functions 入口，只做 `export { onRequestPost } from '@astro-framework/inquiry/handler';`，运行期 `context.request` / `context.env` / `context.waitUntil` 由各 app 自己注入。
3. **`packages/inquiry` 是内部 TypeScript 共享模块，不是独立服务**：不监听端口、不拥有独立域名、不单独部署、不新增 URL 或基础设施；两 app 仍是两个 Pages 项目、两份 D1、两套 Secrets。
4. 双 app 契约测试 `packages/tests/inquiry-api.test.ts` 继续对两个入口执行同一组用例，并断言入口薄导出与共享实现一致；Cloudflare Pages Functions 打包须实测 workspace 包解析，不能解析时两入口改用相对路径导入共享源码，仍保持逻辑单源。

## 理由

- 业务语义相同且安全修复必须一处完成，符合共享准入五条规则（见 `docs/共享代码边界.md` §2）。
- 运行拓扑、业务接口、响应格式、D1 数据模型与 Secrets 隔离均不变，风险局限在模块解析一层。
- 不引入独立询盘服务、队列、消费者或额外配置中心，维持 ADR 0001 的简单链路。

## 后果

- `packages/inquiry` 成为 npm workspace 包，需同步 `package.json` / `package-lock.json`；两个 app 的 `astro check` 会严格类型检查其 `.ts` 源码。
- 未来若两 app 的询盘流程出现稳定分化，按共享准入规则第 2 条把差异留回 app 入口或拆回各自实现，不把业务特例塞进共享 handler 的开关。
- 异常与通知失败处理、迁移文件和运维人工补发方式保持不变。

## 备选方案（未采纳）

- **维持两份独立实现**：安全修复需双处同步，易遗漏。
- **独立询盘 API 服务 / Worker + Queue**：增加部署单元与运维复杂度，超出当前业务规模（ADR 0001 §备选方案已否决）。
