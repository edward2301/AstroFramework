/**
 * specs 参数单源的语言投影（纯函数，不依赖 astro:content）。
 *
 * 值与标签在**一处**完成本地化——首屏、规格表、品类卡片、品类对比表共用
 * 这里产出的 specs，避免四处各自做 locales 回落而漂移。源语言值仍保留在
 * 调用方的 RawModelView（modelView 的透传结果）中。
 */
import { INDUSTRY } from '../../data/industry.config';
import type { Locale } from '@astro-framework/core';
import type { Dict } from '../../i18n/ui';

/** 可投影的 spec 最小结构：由 content schema 的 spec 输出满足。 */
type ProjectableSpec = {
  id: string;
  group: string;
  value: string;
  featured: boolean;
  label?: string;
  /**
   * schema 经 localized() 派生出的 locales 值类型是 unknown（参数按 z.ZodType 传），
   * 故这里用 unknown 约束、在函数内按结构收窄，避免泛型推断退化为约束本身。
   */
  locales?: unknown;
};

/** 从 schema 派生的 locales 值里安全取当前语言的 value / label 覆盖。 */
function localeOverride(locales: unknown, locale: Locale): { value?: string; label?: string } {
  if (!locales || typeof locales !== 'object') return {};
  const tr = (locales as Record<string, unknown>)[locale];
  if (!tr || typeof tr !== 'object') return {};
  const candidate = tr as { value?: unknown; label?: unknown };
  return {
    value: typeof candidate.value === 'string' ? candidate.value : undefined,
    label: typeof candidate.label === 'string' ? candidate.label : undefined,
  };
}

export function projectSpecs<V extends { specs: ProjectableSpec[] }>(
  view: V,
  dict: Dict,
  locale: Locale
) {
  const specs = view.specs.map((s) => {
    const tr = localeOverride(s.locales, locale);
    return { ...s, value: tr.value ?? s.value, label: tr.label ?? s.label };
  });
  const labelOf = (s: { id: string; label?: string }) =>
    s.label ?? dict.model.spec[s.id] ?? s.id;
  const keyParams = specs
    .filter((s) => s.featured)
    .map((s) => ({ k: labelOf(s), v: s.value }));
  const specGroups = INDUSTRY.schema.model.specGroups
    .map((gid) => ({
      title: dict.model.specGroup[gid] ?? gid,
      rows: specs
        .filter((s) => s.group === gid)
        .map((s) => ({ k: labelOf(s), v: s.value })),
    }))
    .filter((g) => g.rows.length > 0);
  return { ...view, specs, keyParams, specGroups };
}
