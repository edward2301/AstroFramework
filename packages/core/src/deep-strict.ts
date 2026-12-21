/**
 * 递归 strict 工具（架构唯一 owner）。
 *
 * Zod（astro/zod 固定版本）的 `.strict()` 只作用于当前 ZodObject；配置与页面条目里
 * 大量嵌套对象仍是默认 strip 模式，填错字段名会被静默丢弃。这里按 schema 结构递归
 * 重建容器，让任意一层出现未知字段都在 parse 阶段失败。
 *
 * 用 instanceof 判断容器类型而非 `def.type` 字符串：astro/zod 版本固定，类名稳定。
 * 非容器（string / number / enum / literal 等）原样返回——尤其 `enumKeys` 是
 * `z.record(...).refine(...)`，重建记录时必须把 refine 挂回去，不能丢。
 */
import { z } from 'astro/zod';

/** Zod 4 把 refine / custom check 存在 def.checks 上 */
type CheckedDef = { checks?: z.core.$ZodCheck<unknown>[] };

/** 读取原 schema 上的 check，重建容器后原样带回 */
function carryChecks<T extends z.ZodType>(built: T, source: z.ZodType): T {
  const def = source.def as CheckedDef;
  const checks = def.checks;
  if (!checks || checks.length === 0) return built;
  return built.check(...(checks as unknown as Parameters<T['check']>));
}

/** 容器内部字段在 Zod 4 类型里是 core.$ZodType，这里收窄回 classic ZodType */
const child = (value: unknown): z.ZodType => value as z.ZodType;

/**
 * 递归给 schema 及其所有子 schema 加 strict。
 *
 * 返回值同 T：strict 只改变 unknown-key 的解析行为，不改变 z.output 的推导结果，
 * 这样 `z.output<typeof industryConfigSchema>` 等下游类型仍然精确。
 */
export function deepStrict<T extends z.ZodType>(schema: T): T {
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, unknown>;
    const rebuilt = Object.fromEntries(
      Object.entries(shape).map(([key, value]) => [key, deepStrict(child(value))])
    );
    return carryChecks(z.object(rebuilt).strict() as unknown as T, schema);
  }

  if (schema instanceof z.ZodArray) {
    return carryChecks(z.array(deepStrict(child(schema.element))) as unknown as T, schema);
  }

  if (schema instanceof z.ZodOptional) {
    return carryChecks(
      deepStrict(child(schema.unwrap())).optional() as unknown as T,
      schema
    );
  }

  if (schema instanceof z.ZodNullable) {
    return carryChecks(
      deepStrict(child(schema.unwrap())).nullable() as unknown as T,
      schema
    );
  }

  if (schema instanceof z.ZodDefault) {
    const defaultValue = (schema.def as unknown as { defaultValue: unknown }).defaultValue;
    return carryChecks(
      deepStrict(child(schema.unwrap())).default(defaultValue) as unknown as T,
      schema
    );
  }

  if (schema instanceof z.ZodUnion) {
    const options = schema.options.map((option) => deepStrict(child(option)));
    return carryChecks(
      z.union(options as [z.ZodType, z.ZodType, ...z.ZodType[]]) as unknown as T,
      schema
    );
  }

  if (schema instanceof z.ZodDiscriminatedUnion) {
    const options = schema.options.map((option) => deepStrict(child(option)));
    return carryChecks(
      z.discriminatedUnion(
        (schema.def as unknown as { discriminator: string }).discriminator,
        options as [z.ZodObject, ...z.ZodObject[]]
      ) as unknown as T,
      schema
    );
  }

  if (schema instanceof z.ZodRecord) {
    return carryChecks(
      z.record(schema.keyType, deepStrict(child(schema.valueType))) as unknown as T,
      schema
    );
  }

  return schema;
}
