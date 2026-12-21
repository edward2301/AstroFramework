/**
 * 维度聚合。
 *
 *  taxonomy 在 src/data/conditions.ts；这里负责两件事：
 *   1. 型号 → 维度桶标签（从 specs 的 {id,value} 派生，规则判不了的走 CONDITION_OVERRIDES）
 *   2. 维度 → 覆盖型号数 / 各档位计数，供首页维度卡与 /products/ 筛选条使用
 *
 *  型号内容 JSON 不存维度标签：新型号录入即自动归类，schema 与译文校验不受影响。
 *  缓存纪律与 relations.ts 一致：构建期一次遍历、dev 不缓存。
 */
import { CONDITIONS, CONDITION_OVERRIDES, type DimensionId } from '../../data/conditions';
import { deriveTags } from '@astro-framework/core';
import { getCatalogModels } from './models';
import { ROUTES } from '../../data/routes';
import { localizePath, type Locale } from '@astro-framework/core';

export type ConditionTags = Partial<Record<DimensionId, string>>;

export interface ConditionCardData {
  id: DimensionId;
  /** 维度名在字典里的点路径，由装配层经 getPath 取文案 */
  labelKey: string;
  image: string;
  modelCount: number;
  values: { id: string; count: number }[];
}

let indexPromise: Promise<Map<string, ConditionTags>> | null = null;

function loadIndex(): Promise<Map<string, ConditionTags>> {
  const build = async (): Promise<Map<string, ConditionTags>> => {
    const index = new Map<string, ConditionTags>();
    for (const m of await getCatalogModels()) {
      const tags: ConditionTags = deriveTags(
        m.data.specs ?? [],
        CONDITIONS,
        CONDITION_OVERRIDES[m.id] ?? {}
      );
      index.set(m.id, tags);
    }
    return index;
  };
  if (!import.meta.env.PROD) return build();
  indexPromise ??= build();
  return indexPromise;
}

/** 型号 id → 维度桶标签；缺键表示该维度不适用 */
export const getConditionIndex = () => loadIndex();

/** 首页维度卡数据（语言无关；名称/说明由装配层从 ui.ts 取） */
export async function getConditionCards(): Promise<ConditionCardData[]> {
  const [models, index] = await Promise.all([getCatalogModels(), loadIndex()]);
  return CONDITIONS.map((d) => {
    const buckets = new Map<string, string[]>();
    for (const m of models) {
      const v = index.get(m.id)?.[d.id];
      if (!v) continue;
      buckets.set(v, [...(buckets.get(v) ?? []), m.id]);
    }
    return {
      id: d.id,
      labelKey: d.labelKey,
      image: d.image,
      modelCount: [...buckets.values()].reduce((n, list) => n + list.length, 0),
      values: d.values
        .filter((v) => buckets.has(v))
        .map((v) => ({ id: v, count: buckets.get(v)!.length })),
    };
  });
}

/** 维度入口 URL（语言前缀只在这里拼一次） */
export function conditionHref(locale: Locale, dimensionId: DimensionId, value?: string): string {
  const base = localizePath(locale, ROUTES.products);
  return value
    ? `${base}?dimension=${dimensionId}&value=${encodeURIComponent(value)}`
    : `${base}?dimension=${dimensionId}`;
}
