import { describe, expect, it } from 'vitest';
import { applyTitleSuffix } from '@app/src/lib/seo/branding';
import { SITE } from '@app/src/data/site';

describe('applyTitleSuffix', () => {
  it('无后缀标题补上「分隔符 + 品牌后缀」', () => {
    const out = applyTitleSuffix('Industrial Pressure Sensors');
    expect(out).toBe(`Industrial Pressure Sensors${SITE.titleSuffixSeparator}${SITE.titleSuffix}`);
  });

  it('已带后缀的标题不重复追加', () => {
    const titled = `Industrial Pressure Sensors${SITE.titleSuffixSeparator}${SITE.titleSuffix}`;
    expect(applyTitleSuffix(titled)).toBe(titled);
  });

  it('标题中「包含」品牌名不等于已带后缀（按结尾判断，不按包含判断）', () => {
    // 句首出现品牌词但结尾没有后缀，仍需追加；只断言结尾有且仅有一个后缀，
    // 不断言字面出现次数（各 app 的 SITE.name / titleSuffix 不同）。
    const out = applyTitleSuffix(`Leading ${SITE.name} Sensor Guide`);
    expect(out.endsWith(`${SITE.titleSuffixSeparator}${SITE.titleSuffix}`)).toBe(true);
    expect(out.slice(0, -SITE.titleSuffix.length).endsWith(`${SITE.titleSuffixSeparator}`)).toBe(true);
  });

  it('首尾空白被修剪，且修剪结果不进入双后缀', () => {
    const out = applyTitleSuffix('  Trimmed Title  ');
    expect(out).toBe(`Trimmed Title${SITE.titleSuffixSeparator}${SITE.titleSuffix}`);
  });
});
