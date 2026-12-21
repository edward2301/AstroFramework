import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createLastmod } from '../../apps/industry/src/lib/seo/lastmod.ts';
import { getAppContext } from '../tooling/shared/app-context.mjs';

// createLastmod 期望 root 是该 app 的根目录（生产环境 = process.cwd()）。
// 显式传 'industry'：不带参数会读 APP env，测试结果会随外部环境漂移。
const industryRoot = getAppContext('industry').appRoot;

const ISO = /^\d{4}-\d{2}-\d{2}T/;

describe('createLastmod 静态页 lastmod', () => {
  const lastmodFor = createLastmod(industryRoot);

  it('静态页（apps/industry/content/pages/*.json）能取到 lastmod', () => {
    expect(lastmodFor('https://example.com/')).toMatch(ISO);
    expect(lastmodFor('https://example.com/products/')).toMatch(ISO);
    expect(lastmodFor('https://example.com/zh/about/')).toMatch(ISO);
  });

  it('内容页（models 目录）同样能取到 lastmod', () => {
    expect(lastmodFor('https://example.com/products/a1/')).toMatch(ISO);
  });

  it('取不到源文件时返回 null，不用构建时间兜底', () => {
    expect(lastmodFor('https://example.com/no-such-page/')).toBeNull();
  });

  it('按 app 目录解析内容树：beauty 使用自己的源文件，不误读默认 app', () => {
    // 裸 astro build 不设 APP；用 git 直接查 beauty 自己页面条目的提交时间作为期望值。
    // 若误读默认 app（industry）的内容树，时间戳不会与 beauty 源文件一致。
    const committed = execFileSync('git', ['log', '-1', '--pretty=format:%cI', '--', 'apps/beauty/content/pages/products.json'], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      encoding: 'utf8',
    }).trim();
    const expected = committed ? new Date(committed).toISOString() : null;

    const beautyLastmod = createLastmod(getAppContext('beauty').appRoot);
    expect(beautyLastmod('https://example.com/products/')).toBe(expected);
  });
});
