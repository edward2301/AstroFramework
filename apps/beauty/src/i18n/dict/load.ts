/**
 * 字典加载适配点（唯一出口）。
 *
 * JSON 只承载文案值；这里在加载期把命名占位模板合成为函数。
 * 显式静态导入（不用 import.meta.glob），Node 与 Astro 共用同一份。
 */
import commonRaw from '../../../content/dict/common.json' with { type: 'json' };
import domainRaw from '../../../content/dict/domain.json' with { type: 'json' };
import { LOCALES } from '@astro-framework/core';
import { materialize } from './format.ts';
import { COMMON_FUNC_FIELDS, FUNC_FIELDS } from './schema.ts';

/** 叶子路径 → 值（数组整体算叶子，键集合比对不看元素） */
type Leaves = Map<string, unknown>;

function collect(node: Record<string, unknown>, prefix: string, out: Leaves): void {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      collect(value as Record<string, unknown>, path, out);
    } else {
      out.set(path, value);
    }
  }
}

/**
 * 字典结构自检：各语言叶子键集必须一致，且值不能是空串。
 *
 * `Dict` 只在编译期约束直接访问；配置里的 `{ kind: 'dict', key: 'a.b' }`
 * 是按字符串取值的，少一个节点会静默渲染成空标签（页面上只剩裸数字）。
 * 这里把「某语言漏译/漏键」变成导入期错误，而不是等某个页面渲染时才暴露。
 */
function assertShape(raw: Record<string, unknown>, name: string): void {
  const [baselineLocale] = LOCALES;
  const baseline = new Map<string, unknown>();
  collect(raw[baselineLocale] as Record<string, unknown>, '', baseline);

  for (const locale of LOCALES) {
    const actual = new Map<string, unknown>();
    collect(raw[locale] as Record<string, unknown>, '', actual);

    const missing = [...baseline.keys()].filter((key) => !actual.has(key));
    const extra = [...actual.keys()].filter((key) => !baseline.has(key));
    if (missing.length > 0 || extra.length > 0) {
      throw new Error(
        `[dict] ${name}.${locale} 与 ${baselineLocale} 的键集不一致：` +
          `${missing.length ? `缺少 [${missing.join(', ')}]；` : ''}` +
          `${extra.length ? `多出 [${extra.join(', ')}]` : ''}`
      );
    }

    for (const [key, value] of actual) {
      if (typeof value === 'string' && value.trim() === '') {
        throw new Error(`[dict] ${name}.${locale}.${key} 是空字符串`);
      }
      if (Array.isArray(value) && value.length === 0) {
        throw new Error(`[dict] ${name}.${locale}.${key} 是空数组`);
      }
    }
  }
}

function build(
  raw: Record<string, unknown>,
  fields: Record<string, { readonly params: readonly string[]; readonly source?: string; readonly unitKeys?: readonly [string, string] }>,
  name: string
) {
  const dict = structuredClone(raw) as Record<string, any>;
  for (const locale of LOCALES) {
    if (!dict[locale]) throw new Error(`[dict] ${name} 缺少 ${locale} 语言`);
  }
  assertShape(dict, name);
  for (const locale of LOCALES) {
    materialize(dict[locale], locale, fields);
  }
  return dict;
}

export const COMMON = build(commonRaw, COMMON_FUNC_FIELDS, 'common');
export const DOMAIN = build(domainRaw, FUNC_FIELDS, 'domain');
