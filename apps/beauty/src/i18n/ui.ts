/**
 * 界面文案字典（合并出口）。
 *
 * 通用段在 src/i18n/dict/common.ts —— 跨行业值一致；
 * 领域段在 src/i18n/dict/domain.ts —— 由行业填充。
 * t(locale) 签名不变，所有组件零改动。
 *
 * 只放「界面骨架」的文案：导航、按钮、栏目标题、字段标签、提示语。
 * 产品自身的文字（品类名、型号名、规格、采购信息）属于内容，存在 content 下的
 * JSON 里，由各条目的 locales 提供译文 —— 两者边界不能混。
 *
 * 带参数的条目写成函数，避免在模板里拼字符串导致语序无法调整。
 */
import { LOCALES, type Locale } from '@astro-framework/core';
import { COMMON, DOMAIN } from './dict/load.ts';
import type { CommonDict } from './dict/common.ts';
import type { DomainDict } from './dict/domain.ts';

/** 交叉类型：同名段必须整体归 common 或整体归 domain，不能拆成两段各写一半 */
export type Dict = CommonDict & DomainDict;

export const UI = Object.fromEntries(
  LOCALES.map((locale) => [locale, { ...COMMON[locale], ...DOMAIN[locale] }])
) as Record<Locale, Dict>;

/** 签名不变：所有组件里的 t(locale) 调用一行不用改 */
export function t(locale: Locale): Dict {
  return UI[locale];
}
