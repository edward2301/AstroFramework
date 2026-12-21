import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appIds } from '@astro-framework/core/app-registry';

const REPO = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

/**
 * devTrailingSlash 依赖 Vite 中间件的内部形态（server.middlewares.stack.unshift）。
 * 这里锁定它的源码契约：升级 Astro/Vite 时若实现被移除或退化，先跑这条再人工 dev 冒烟。
 */
describe('devTrailingSlash 集成（Vite 内部依赖回归守卫）', () => {
  for (const id of appIds()) {
    const rel = `apps/${id}/astro.config.mjs`;
    const src = fs.readFileSync(path.join(REPO, rel), 'utf8');

    it(`${id}：集成已注册且使用 308 归一`, () => {
      expect(src).toContain('function devTrailingSlash()');
      expect(src).toContain('devTrailingSlash(),');
      expect(src).toContain("'astro:server:setup'");
      expect(src).toContain('res.writeHead(308');
    });

    it(`${id}：中间件必须 unshift 到栈顶（Astro 拦截器在前，use 排不到）`, () => {
      expect(src).toMatch(/middlewares\.stack\.unshift\(/);
      expect(src).not.toMatch(/middlewares\.use\(normalize\)/);
    });
  }
});
