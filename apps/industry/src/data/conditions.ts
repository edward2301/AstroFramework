/**
 * 维度 taxonomy 的薄转发层（保留旧名字，减少下游改动面）。
 *
 * 维度规则与取值已从本文件迁到行业配置：
 *   · 数据 → packages/core/src/industry-types.ts 的 ConditionDef + content/config/vertical.json
 *   · 求值 → packages/core/src/evaluate.ts 的 bucketOf / deriveTags
 * 这里只做转发。维度名/说明/桶名文案在 content/dict/domain.json，新增语言只补字典。
 *
 * 型号侧仍不存维度标签：由 evaluate.ts 从 specs 的 {id,value} 实时派生；
 * 判不了的用配置的 overrides 兜底，仍不碰内容 JSON。
 */
import { INDUSTRY } from './industry.config.ts';
import type { ConditionDef } from '@astro-framework/core';

/** 维度 id 由行业配置决定，不再写死字面量联合 */
export type DimensionId = string;
export type ConditionDimension = ConditionDef;

export const CONDITIONS: readonly ConditionDimension[] = INDUSTRY.conditions.dimensions;
export const CONDITION_OVERRIDES: Readonly<Record<string, Record<string, string>>> =
  INDUSTRY.conditions.overrides;
