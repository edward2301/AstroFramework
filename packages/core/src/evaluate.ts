/**
 * 维度规则求值器（框架固定，运营不碰）。
 *
 * 行业配置里只声明 BucketRule 数据，所有匹配逻辑都在这里——这是「配置只声明数据，
 * 算法只有一个家」的落点。判定顺序敏感：第一条命中的规则胜出。
 */
import type { BucketRule, ConditionDef } from './industry-types.ts';

/** 与旧 conditions.ts 的 norm() 等价：打平长破折号、全角与省略号 */
export const normalize = (s: string): string =>
  s
    .normalize('NFKC')
    .replace(/[–—−~…]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** 单个规则命中判定 */
function applyRule(rule: BucketRule, v: string): string | null {
  const m = new RegExp(rule.pattern, rule.flags ?? 'i').exec(v);
  if (!m) return null;

  // unit 约束作用于整段归一化字符串，不是捕获片段（精度的 %FS / °C / mm 都靠这条）
  if (rule.unit && !new RegExp(rule.unit, 'i').test(v)) return null;

  if (!rule.thresholds) return rule.bucket ?? null;

  const source = rule.capture ? m[rule.capture] : m[0];
  const n = Number(source?.match(/-?\d+(?:\.\d+)?/)?.[0]);
  if (!Number.isFinite(n)) return null;

  // min/max 均为闭区间；都不填的阈值是兜底项，必须放在最后
  const hit = rule.thresholds.find(
    (t) => (t.min === undefined || n >= t.min) && (t.max === undefined || n <= t.max)
  );
  return hit?.bucket ?? null;
}

/** 归一化后的值 → 稳定桶 id；无法归类返回 null */
export function bucketOf(def: ConditionDef, raw: string): string | null {
  const v = normalize(raw);
  for (const rule of def.rules) {
    const bucket = applyRule(rule, v);
    if (bucket) return bucket;
  }
  return null;
}

/**
 * 型号 → 维度标签；新型号录入即自动归类，判不了的用 overrides 兜底。
 *
 * 参数单源后从 specs 的 {id, value} 派生：维度 id 与 specs.id 对应（如 ip/range/volume），
 * keyAliases 作为兜底（维度 id 与参数 id 不同名时仍能匹配）。不再依赖展示标签。
 */
export function deriveTags(
  specs: readonly { id: string; value: string }[],
  dimensions: readonly ConditionDef[],
  overrides: Record<string, string> = {}
): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const d of dimensions) {
    const spec = specs.find(
      (s) => s.id === d.id || d.keyAliases.some((a) => a.toLowerCase() === s.id.toLowerCase())
    );
    if (!spec) continue;
    const bucket = bucketOf(d, spec.value);
    if (bucket) tags[d.id] = bucket;
  }
  return { ...tags, ...overrides };
}
