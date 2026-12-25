import { describe, expect, it } from 'vitest';
import { appForPackageSpecifier } from '../tooling/shared/app-target.mjs';

const apps = new Set(['industry', 'beauty']);

describe('架构守卫 app 包识别', () => {
  it('识别精确包名和任意子路径', () => {
    expect(appForPackageSpecifier('@astro-framework/industry', apps)).toBe('industry');
    expect(appForPackageSpecifier('@astro-framework/industry/internal', apps)).toBe('industry');
    expect(appForPackageSpecifier('@astro-framework/industry/a/b', apps)).toBe('industry');
  });

  it('不把其它包或近似前缀误判为 app', () => {
    expect(appForPackageSpecifier('@astro-framework/core', apps)).toBeNull();
    expect(appForPackageSpecifier('@astro-framework/industryx', apps)).toBeNull();
    expect(appForPackageSpecifier('astro', apps)).toBeNull();
  });
});
