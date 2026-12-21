import { describe, expect, it } from 'vitest';
import { SITE } from '@app/src/data/site';
import { absoluteUrl, buildMeta, SITE_ORIGIN } from '@app/src/lib/seo/meta';

const suffix = `${SITE.titleSuffixSeparator}${SITE.titleSuffix}`;

describe('buildMeta', () => {
  it('补品牌后缀并修剪首尾空白', () => {
    const out = buildMeta('  Pressure Transmitter  ', '  Description  ');
    expect(out.title).toBe(`Pressure Transmitter${suffix}`);
    expect(out.description).toBe('Description');
  });

  it('空标题或空描述直接抛错（数值长度不校验，但缺失是真正的错误）', () => {
    expect(() => buildMeta('', 'D', 'products/a1/')).toThrow(/products\/a1\/.*标题为空/);
    expect(() => buildMeta('   ', 'D')).toThrow(/标题为空/);
    expect(() => buildMeta('A', '')).toThrow(/描述为空/);
    expect(() => buildMeta('A', '   ')).toThrow(/描述为空/);
  });

  it('不再按数值长度拦截：短标题、长标题、短描述、长描述都正常组装', () => {
    expect(buildMeta('A', 'D').title).toBe(`A${suffix}`);
    expect(buildMeta('压'.repeat(200), '描'.repeat(500)).title).toBe(`${'压'.repeat(200)}${suffix}`);
    expect(() => buildMeta('A', 'D')).not.toThrow();
    expect(() => buildMeta('A'.repeat(200), 'D'.repeat(500))).not.toThrow();
  });

  it('中文全角标题补后缀后不重复拼接品牌名', () => {
    expect(buildMeta('压力变送器', '描述').title).toBe(`压力变送器${suffix}`);
  });
});

describe('absoluteUrl', () => {
  it('生成带尾斜杠的绝对地址', () => {
    expect(absoluteUrl('/products/a1/')).toBe(`${SITE_ORIGIN}/products/a1/`);
  });

  it('去掉前导斜杠，避免拼出双斜杠', () => {
    expect(absoluteUrl('products/a1/')).toBe(`${SITE_ORIGIN}/products/a1/`);
  });
});
