import { defineConfig } from 'vitest/config';

/**
 * Vitest 5 的默认 forks 池在 Node 24.14.1 下会让测试文件与 runner 各持一份
 * vitest 模块状态，describe 在收集阶段报 "Cannot read properties of undefined
 * (reading 'config')"。vmForks 在独立 VM 上下文里共享同一份 runner 状态，
 * 测试全部通过；不要随手改回默认池。
 */
export default defineConfig({
  // meta.ts / schema.ts 在模块加载期读 import.meta.env.SITE（生产由 Astro 注入），
  // 测试里用占位域名注入，避免测试文件一导入就抛错。
  define: {
    'import.meta.env.SITE': JSON.stringify('https://example.com'),
    'import.meta.env.BASE_URL': JSON.stringify('/'),
  },
  resolve: {
    // 每 app 的测试可用 @app/* 指向 apps/<APP:-industry>/*；默认 industry 不影响既有导入。
    alias: {
      '@app': new URL(`../../apps/${process.env.APP ?? 'industry'}/`, import.meta.url).pathname.replace(/\/$/, ''),
    },
  },
  test: {
    pool: 'vmForks',
    // 只收 *.test.*；Playwright 的 *.spec.ts 由 npm run test:visual 单独运行
    include: ['**/*.test.{ts,mjs}'],
  },
});
