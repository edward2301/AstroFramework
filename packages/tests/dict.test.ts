/**
 * 字典完整性测试。
 *
 * Dict 类型能保证键位一致，但保证不了「值是空串」「数组长度不同」
 * 这类运行期才暴露的问题；这里把每种语言的字典结构逐键比对。
 *
 * 断言从 LOCALES 与行业配置派生：新增语言或换行业时不需要手写新基线。
 */
import { describe, expect, it } from 'vitest';
import { LOCALES } from '@astro-framework/core';
import { t } from '@app/src/i18n/ui';
import { COMMON, DOMAIN } from '@app/src/i18n/dict/load';
import { INDUSTRY } from '@app/src/data/industry.config';

type Dict = Record<string, unknown>;

const paths = (node: Dict, prefix = ''): string[] =>
  Object.entries(node).flatMap(([k, v]) => {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) return paths(v as Dict, key);
    return [key];
  });

const get = (node: Dict, key: string): unknown =>
  key.split('.').reduce<unknown>((acc, part) => (acc as Dict)?.[part], node);

const dicts = Object.fromEntries(LOCALES.map((l) => [l, t(l) as unknown as Dict]));
const base = LOCALES[0];
const baseline = dicts[base];

describe(`字典（${LOCALES.join('/')}）`, () => {
  it('所有语言的键集合完全一致', () => {
    const expected = paths(baseline).sort();
    for (const locale of LOCALES) {
      expect(paths(dicts[locale]).sort(), locale).toEqual(expected);
    }
  });

  it('字符串值都不为空', () => {
    const empty: string[] = [];
    for (const key of paths(baseline)) {
      for (const locale of LOCALES) {
        const v = get(dicts[locale], key);
        if (typeof v === 'string' && v.trim() === '') empty.push(locale + ':' + key);
      }
    }
    expect(empty).toEqual([]);
  });

  it('数组长度一致（步骤、要点等并排文案不能错位）', () => {
    const mismatch: string[] = [];
    for (const key of paths(baseline)) {
      const lengths = LOCALES.map((locale) => {
        const v = get(dicts[locale], key);
        return Array.isArray(v) ? v.length : -1;
      });
      if (lengths.some((n) => n >= 0) && new Set(lengths).size > 1) {
        mismatch.push(`${key} (${lengths.join(' vs ')})`);
      }
    }
    expect(mismatch).toEqual([]);
  });

  it('通用与领域字典的语言键集合都等于 LOCALES', () => {
    const expected = [...LOCALES].sort();
    expect(Object.keys(COMMON).sort(), 'common').toEqual(expected);
    expect(Object.keys(DOMAIN).sort(), 'domain').toEqual(expected);
  });

  it('通用段跨语言键集合一致（common 不被行业值污染）', () => {
    const expected = paths(COMMON[base] as unknown as Dict).sort();
    for (const locale of LOCALES) {
      expect(paths(COMMON[locale] as unknown as Dict).sort(), locale).toEqual(expected);
    }
  });

  it('动态键覆盖当前行业配置声明的 id', () => {
    for (const locale of LOCALES) {
      const d = dicts[locale];
      for (const dim of INDUSTRY.conditions.dimensions) {
        expect(get(d, `conditions.dimensions.${dim.id}`), `${locale}.${dim.id}`).toBeTypeOf('string');
        expect(get(d, `conditions.summary.${dim.id}`), `${locale}.${dim.id}`).toBeTypeOf('string');
        for (const value of dim.values) {
          expect(get(d, `conditions.values.${value}`), `${locale}.${value}`).toBeTypeOf('string');
        }
      }
      for (const cluster of INDUSTRY.schema.enums.faqCluster) {
        expect(get(d, `section.clusterLabels.${cluster}`), `${locale}.${cluster}`).toBeTypeOf('string');
      }
      for (const docType of INDUSTRY.schema.enums.docType) {
        expect(get(d, `section.docTypeLabels.${docType}`), `${locale}.${docType}`).toBeTypeOf('string');
      }
    }
  });
});
