/**
 * Cloudflare Pages Functions 入口：复用共享询盘 handler，env / D1 / Secrets 由本 app 注入。
 * 共享实现见 packages/inquiry/src/handler.ts；边界登记见 docs/adr/0004-inquiry-shared-handler.md。
 */
export { onRequestPost } from '@astro-framework/inquiry/handler';
