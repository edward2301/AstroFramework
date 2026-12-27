/**
 * 跨 app 共享契约文件同步守卫。
 *
 * 两个 app 的页面代码按设计各自演化，不做全量字节 parity；
 * 但以下单点链路一旦某个 app 漏同步就是线上问题（SEO 输出、安全响应头、
 * 404/301 规则、询盘入口）。修改这些文件时必须同步到所有 app，或在此显式调整白名单。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from '@astro-framework/core/app-registry';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

const SHARED_CONTRACT_FILES = [
  'functions/api/inquiry.ts',
  'public/_headers',
  'public/_redirects',
  'src/components/seo/Breadcrumb.astro',
  'src/components/seo/JsonLd.astro',
  'src/components/seo/SEO.astro',
  'src/lib/seo/branding.ts',
  'src/lib/seo/breadcrumb.ts',
  'src/lib/seo/copy.ts',
  'src/lib/seo/meta.ts',
  'src/lib/seo/schema.ts',
] as const;

describe('跨 app 共享契约文件同步守卫', () => {
  const [first, ...rest] = APPS;

  it('每个 app 都包含白名单文件', () => {
    for (const app of APPS) {
      for (const rel of SHARED_CONTRACT_FILES) {
        const file = path.join(REPO, app.dir, rel);
        expect(fs.existsSync(file), `${app.id} 缺少 ${rel}`).toBe(true);
      }
    }
  });

  it('SEO 输出链路、Pages 规则与询盘入口在各 app 保持一致', () => {
    for (const app of rest) {
      for (const rel of SHARED_CONTRACT_FILES) {
        const base = fs.readFileSync(path.join(REPO, first.dir, rel), 'utf8');
        const current = fs.readFileSync(path.join(REPO, app.dir, rel), 'utf8');
        expect(current, `${app.id}/${rel} 与 ${first.id} 不一致：同步修改所有 app 或显式调整白名单`).toBe(base);
      }
    }
  });
});
