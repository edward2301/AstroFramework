/**
 * 递归 strict 护栏：合法配置/页面必须仍可 parse，任意层 typo 必须被拒。
 *
 * 这里刻意用真实配置与页面条目而不是自造 fixture：deepStrict 一旦重建时丢掉
 * record 的 refine 或 discriminatedUnion 的 discriminator，合法数据会先炸。
 *
 * 行业 schema 的输入是 config/vertical.json 的原始形状；`INDUSTRY` 是加载器
 * parse 之后又把 enumKeys 键控对象恢复成字面量元组的结果，因此这里取原始 JSON。
 */
import { describe, expect, it } from 'vitest';
import rawConfig from '@app/content/config/vertical.json' with { type: 'json' };
import { PAGES } from '@app/src/data/pages/index.ts';
import { industryConfigSchema, deepStrict } from '@astro-framework/core';
import { z } from 'astro/zod';
import { pageSchema } from '@app/src/data/pages/schema.ts';

type Mutable = { [key: string]: unknown };

/** 深拷贝后在 path 指向的对象上塞一个未知字段，模拟运营填错字段名 */
const withTypo = (base: object, path: readonly (string | number)[]): object => {
  const root = structuredClone(base) as Mutable;
  let cursor = root;
  for (const key of path.slice(0, -1)) {
    const next = cursor[String(key)];
    if (typeof next !== 'object' || next === null) throw new Error(`typo path 不存在：${key}`);
    cursor = next as Mutable;
  }
  const leaf = path[path.length - 1];
  if (leaf === undefined) throw new Error('typo path 为空');
  const target = cursor[String(leaf)];
  if (typeof target !== 'object' || target === null) throw new Error(`typo path 不存在：${leaf}`);
  (target as Mutable).typoField = 1;
  return root;
};

describe('deepStrict 合法 parse', () => {
  it('真实行业配置通过（record 的 refine 未被重建丢失）', () => {
    expect(() => industryConfigSchema.parse(rawConfig)).not.toThrow();
  });

  it('真实页面条目通过（discriminatedUnion 未被重建破坏）', () => {
    expect(() => pageSchema.parse(PAGES.home)).not.toThrow();
  });

  it('enumKeys 的 refine 在重建后仍生效（空枚举被拒）', () => {
    const emptyEnum = {
      ...rawConfig,
      schema: {
        ...rawConfig.schema,
        enums: { ...rawConfig.schema.enums, modelStatus: {} },
      },
    };
    expect(industryConfigSchema.safeParse(emptyEnum).success).toBe(false);
  });
});

describe('deepStrict 逐层拒绝 typo', () => {
  // 各行业维度规则结构不同（有的用 threshold 数组，有的只用 bucket）；动态找一条真实嵌套路径
  const nestedConditionPath: readonly (string | number)[] = (() => {
    const dims = rawConfig.conditions.dimensions;
    for (let i = 0; i < dims.length; i++) {
      for (let j = 0; j < dims[i].rules.length; j++) {
        const thresholds = (dims[i].rules[j] as { thresholds?: unknown[] }).thresholds;
        if (Array.isArray(thresholds) && thresholds.length > 0) {
          return ['conditions', 'dimensions', i, 'rules', j, 'thresholds', 0];
        }
      }
    }
    return ['conditions', 'dimensions', 0, 'rules', 0];
  })();
  const cases: readonly { name: string; path: readonly (string | number)[] }[] = [
    { name: 'schema.model', path: ['schema', 'model'] },
    { name: 'schema.enums.modelStatus', path: ['schema', 'enums', 'modelStatus'] },
    { name: 'conditions.dimensions[].rules[] 嵌套', path: nestedConditionPath },
    { name: "sections['/applications/'].fields", path: ['sections', '/applications/', 'fields'] },
    { name: 'seo.keywordOwnership.home', path: ['seo', 'keywordOwnership', 'home'] },
  ];

  for (const { name, path } of cases) {
    it(`行业配置 ${name} 出现未知字段被拒`, () => {
      expect(industryConfigSchema.safeParse(withTypo(rawConfig, path)).success).toBe(false);
    });
  }

  const pageCases: readonly { name: string; page: object; path: readonly string[] }[] = [
    { name: 'seo.en', page: PAGES.home, path: ['seo', 'en'] },
    { name: 'nav.main', page: PAGES.products, path: ['nav', 'main'] },
    { name: 'nav.footer', page: PAGES.products, path: ['nav', 'footer'] },
    { name: 'content.en', page: PAGES.applications, path: ['content', 'en'] },
  ];

  for (const { name, page, path } of pageCases) {
    it(`页面条目 ${name} 出现未知字段被拒`, () => {
      expect(pageSchema.safeParse(withTypo(page, path)).success).toBe(false);
    });
  }
});

/**
 * synthetic 用例：逐一验证 deepStrict 对各 zod 容器组合的递归 strict 行为。
 * 真实数据只能隐式覆盖，这里显式构造，防止某类容器在重建时漏加 strict。
 * 每个用例都断言「合法数据通过」+「内嵌未知字段被拒」，确保 strict 不误伤合法值。
 */
describe('deepStrict 各容器组合的递归 strict', () => {
  /** 合法值 + 在被标注的嵌套对象上塞未知字段后的值 */
  const pair = (ok: unknown, withUnknown: unknown) => ({ ok, withUnknown });
  const expectStrict = (schema: z.ZodType, data: { ok: unknown; withUnknown: unknown }) => {
    expect(schema.safeParse(data.ok).success, '合法值应通过').toBe(true);
    expect(schema.safeParse(data.withUnknown).success, '未知字段应被拒').toBe(false);
  };

  it('object 内嵌未知字段被拒', () => {
    expectStrict(
      deepStrict(z.object({ inner: z.object({ a: z.string() }) })),
      pair({ inner: { a: 'ok' } }, { inner: { a: 'ok', typo: 1 } })
    );
  });

  it('optional 内嵌对象未知字段被拒，缺省/合法通过', () => {
    const schema = deepStrict(z.object({ inner: z.object({ a: z.string() }).optional() }));
    expect(schema.safeParse({}).success).toBe(true);
    expectStrict(schema, pair({ inner: { a: 'ok' } }, { inner: { a: 'ok', typo: 1 } }));
  });

  it('nullable 内嵌对象未知字段被拒，null 通过', () => {
    const schema = deepStrict(z.object({ inner: z.object({ a: z.string() }).nullable() }));
    expect(schema.safeParse({ inner: null }).success).toBe(true);
    expectStrict(schema, pair({ inner: { a: 'ok' } }, { inner: { a: 'ok', typo: 1 } }));
  });

  it('default 内嵌对象未知字段被拒，缺省用默认值通过', () => {
    const schema = deepStrict(
      z.object({ inner: z.object({ a: z.string() }).default({ a: 'd' }) })
    );
    expect(schema.safeParse({}).success).toBe(true);
    expectStrict(schema, pair({ inner: { a: 'ok' } }, { inner: { a: 'ok', typo: 1 } }));
  });

  it('refine/check 在重建后仍生效（自定义约束未被丢）', () => {
    const schema = deepStrict(
      z.object({ n: z.number().refine((n) => n > 0, '必须为正') })
    );
    expect(schema.safeParse({ n: 1 }).success).toBe(true);
    expect(schema.safeParse({ n: -1 }).success).toBe(false);
  });

  it('union 各分支内嵌对象未知字段被拒', () => {
    const schema = deepStrict(
      z.object({
        item: z.union([z.object({ a: z.string() }), z.object({ b: z.number() })]),
      })
    );
    expectStrict(schema, pair({ item: { a: 'ok' } }, { item: { a: 'ok', typo: 1 } }));
    expectStrict(schema, pair({ item: { b: 1 } }, { item: { b: 1, typo: 1 } }));
  });

  it('discriminatedUnion 各分支内嵌对象未知字段被拒', () => {
    const schema = deepStrict(
      z.object({
        item: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('a'), a: z.string() }),
          z.object({ kind: z.literal('b'), b: z.number() }),
        ]),
      })
    );
    expectStrict(
      schema,
      pair({ item: { kind: 'a', a: 'ok' } }, { item: { kind: 'a', a: 'ok', typo: 1 } })
    );
    expectStrict(
      schema,
      pair({ item: { kind: 'b', b: 1 } }, { item: { kind: 'b', b: 1, typo: 1 } })
    );
  });

  it('record value 内嵌对象未知字段被拒', () => {
    const schema = deepStrict(z.record(z.string(), z.object({ a: z.string() })));
    expectStrict(
      schema,
      pair({ key: { a: 'ok' } }, { key: { a: 'ok', typo: 1 } })
    );
  });

  it('重建后解析结果类型不变：字符串/枚举原样透传', () => {
    const schema = deepStrict(z.object({ s: z.string(), e: z.enum(['x', 'y']) }));
    const parsed = schema.parse({ s: 'v', e: 'x' });
    expect(parsed).toEqual({ s: 'v', e: 'x' });
  });
});
