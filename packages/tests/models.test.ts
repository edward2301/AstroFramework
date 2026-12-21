/**
 * 型号在售过滤必须从行业配置派生，不能写死 'active'。
 * 这里用一套与默认枚举完全不同的取值（current/legacy）做夹具：
 * 若代码里仍是硬编码 'active'，两个型号都会被过滤掉，测试立刻失败。
 */
import { describe, expect, it, vi } from 'vitest';

// 换一套枚举：停产值 = 'legacy'，与默认 'discontinued' 不同。
vi.mock('@app/src/data/industry.config.ts', () => ({
  INDUSTRY: {
    schema: {
      enums: {
        modelStatus: ['current', 'legacy'],
        discontinuedValue: 'legacy',
      },
    },
  },
  DISCONTINUED: 'legacy',
}));

const models = [
  { id: 'm1', data: { code: 'A-1', status: 'current', draft: false, category: { id: 'cat-a' } } },
  { id: 'm2', data: { code: 'A-2', status: 'legacy', draft: false, category: { id: 'cat-a' } } },
];

vi.mock('astro:content', async () => {
  const { z } = await import('astro/zod');
  return {
    defineCollection: (x: unknown) => x,
    reference: () => z.string().optional(),
    getCollection: async (_name: string, filter?: (e: (typeof models)[number]) => boolean) =>
      filter ? models.filter(filter) : models,
    getEntry: async () => undefined,
    getEntries: async () => [],
  };
});

const { getAllModels, getModelsByCategory, getCatalogModels } = await import(
  '@app/src/lib/content/models'
);

describe('型号在售过滤（派生自行业配置）', () => {
  it('getAllModels 默认只返回在售型号，legacy 被排除', async () => {
    expect((await getAllModels()).map((m) => m.id)).toEqual(['m1']);
  });

  it('getAllModels(true) 返回全部型号，含停产', async () => {
    expect((await getAllModels(true)).map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('getModelsByCategory 两处过滤口径一致', async () => {
    expect((await getModelsByCategory('cat-a')).map((m) => m.id)).toEqual(['m1']);
    expect((await getModelsByCategory('cat-a', true)).map((m) => m.id)).toEqual(['m1', 'm2']);
    expect((await getModelsByCategory('cat-b')).map((m) => m.id)).toEqual([]);
  });

  it('getCatalogModels 目录统计口径含停产', async () => {
    expect((await getCatalogModels()).map((m) => m.id)).toEqual(['m1', 'm2']);
  });
});
