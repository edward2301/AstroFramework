/**
 * 询盘表单静态页契约（两 app 共同要求）。
 *
 * 静态构建产物不随请求查询串变化，CTA 归因必须在客户端从 location.search 读取；
 * 防止退回 `Astro.url.searchParams.get('cta')`（构建期恒空）导致 cta_id 永远为空。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from '@astro-framework/core/app-registry';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const quoteBody = (appId: string) =>
  fs.readFileSync(path.join(REPO, `apps/${appId}/src/components/pages/QuoteBody.astro`), 'utf8');

for (const app of APPS) {
  const appId = app.id;
  describe(`${appId} QuoteBody.astro 静态页 CTA 归因`, () => {
    const source = quoteBody(appId);

    it('ctaId 隐藏字段构建期为空，不在模板里读 Astro.url.searchParams', () => {
      expect(source).toMatch(/<input\s+type="hidden"\s+name="ctaId"\s+value=""\s*\/>/);
      expect(source).not.toMatch(/name="ctaId"[^>]*Astro\.url\.searchParams/);
    });

    it('客户端提交载荷从 location.search 取 cta 并做小写白名单校验', () => {
      expect(source).toMatch(/new URLSearchParams\(window\.location\.search\)\.get\('cta'\)/);
      expect(source).toMatch(/\/\^\[a-z0-9\]\[a-z0-9_-\]\*\$\/\.test\(cta\)/);
      expect(source).toMatch(/ctaId,\s*\n\s*website:/);
      expect(source).toMatch(/get\('cf-turnstile-response'\)\s*\|\|\s*get\('cfTurnstileResponse'\)/);
    });
  });
}
