/**
 * 栏目装配的两个回归：
 *  - unique 指标取「视图里没有」的语言无关字段（recommended / config）时不能恒为 0；
 *  - 卡片图片取配置声明的 fields.image，而不是硬编码的 view.image。
 */
import { describe, expect, it, vi } from 'vitest';
import type { SectionSource } from '@astro-framework/core';

// content.config.ts 静态 import astro:content，localize.ts 也经它取 zod schema；
// 沿用 tests/localize.test.ts 的 mock 口径，并按集合名喂 fixture。
const fixtures = vi.hoisted(() => ({
  applications: [
    {
      id: 'clean-process',
      collection: 'applications',
      data: {
        draft: false,
        name: 'Clean process',
        condition: 'Stainless steel lines',
        image: '/images/applications/clean-process.webp',
        recommended: [
          { id: 'b3', collection: 'models' },
          { id: 'b4', collection: 'models' },
          { id: 'b5', collection: 'models' },
        ],
        locales: { zh: { name: '洁净工艺', condition: '不锈钢管路' } },
      },
    },
    {
      id: 'humid-outdoor',
      collection: 'applications',
      data: {
        draft: false,
        name: 'Humid outdoor',
        condition: 'Outdoor humidity',
        image: '/images/applications/humid-outdoor.webp',
        // b4 与上面重叠，用于验证去重
        recommended: [
          { id: 'b4', collection: 'models' },
          { id: 'b6', collection: 'models' },
        ],
        locales: { zh: { name: '潮湿户外', condition: '户外湿度' } },
      },
    },
  ],
  cases: [
    {
      id: 'plant-retrofit',
      collection: 'cases',
      data: {
        draft: false,
        title: 'Plant retrofit',
        background: 'Replaced old meters',
        image: '/images/cases/plant-retrofit.webp',
        config: [
          { id: 'b3', collection: 'models' },
          { id: 'b5', collection: 'models' },
        ],
        date: new Date('2025-03-10'),
        locales: { zh: { title: '工厂改造', background: '替换旧流量计' } },
      },
    },
    {
      id: 'water-utility',
      collection: 'cases',
      data: {
        draft: false,
        title: 'Water utility',
        background: 'Municipal water',
        image: '/images/cases/water-utility.webp',
        config: [
          { id: 'b5', collection: 'models' },
          { id: 'b7', collection: 'models' },
        ],
        date: new Date('2024-11-02'),
        locales: { zh: { title: '水务项目', background: '市政供水' } },
      },
    },
  ],
}));

vi.mock('astro:content', async () => {
  const { z } = await import('astro/zod');
  const byCollection: Record<string, unknown[]> = {
    applications: fixtures.applications,
    cases: fixtures.cases,
  };
  return {
    defineCollection: (x: unknown) => x,
    reference: () => z.string().optional(),
    getCollection: async (name: string, filter?: (e: unknown) => boolean) => {
      const all = byCollection[name] ?? [];
      return filter ? all.filter(filter) : all;
    },
    getEntry: async () => undefined,
    getEntries: async () => [],
  };
});

const { loadSectionItems } = await import('@app/src/lib/pages/sectionSources');

const appSource: SectionSource = {
  collection: 'applications',
  fields: { title: 'name', meta: 'condition', image: 'image' },
  href: { kind: 'detail', detailPath: 'application' },
  metrics: [
    {
      label: { kind: 'dict', key: 'section.modelsCovered' },
      value: { kind: 'unique', field: 'recommended' },
    },
  ],
};

const caseSource: SectionSource = {
  collection: 'cases',
  fields: { title: 'title', meta: 'background', image: 'image' },
  href: { kind: 'detail', detailPath: 'caseStudy' },
  metrics: [
    {
      label: { kind: 'dict', key: 'section.modelsCovered' },
      value: { kind: 'unique', field: 'config' },
    },
  ],
};

describe('loadSectionItems — unique 指标', () => {
  it('applications 从 recommended 去重后得到非零型号数', async () => {
    const result = await loadSectionItems(appSource, 'en', 'Applications');
    const value = result.metrics[0].value;
    expect(Number(value)).toBeGreaterThan(0);
    expect(value).toBe('4'); // b3/b4/b5/b6，b4 只记一次
  });

  it('cases 从 config 去重后得到非零型号数', async () => {
    const result = await loadSectionItems(caseSource, 'en', 'Case studies');
    const value = result.metrics[0].value;
    expect(Number(value)).toBeGreaterThan(0);
    expect(value).toBe('3'); // b3/b5/b7
  });
});

describe('loadSectionItems — 卡片图片', () => {
  it('en / zh 两种语言都取到配置 fields.image 指定的图片', async () => {
    for (const locale of ['en', 'zh'] as const) {
      for (const [source, prefix] of [
        [appSource, '/images/applications/'],
        [caseSource, '/images/cases/'],
      ] as const) {
        const result = await loadSectionItems(source, locale, 'Section');
        expect(result.items).toHaveLength(2);
        for (const item of result.items) {
          expect(item.image).toBeTypeOf('string');
          expect(item.image).toMatch(new RegExp(`^${prefix}`));
        }
      }
    }
  });

  it('fields.image 指向非 image 字段时按配置取值（不是硬编码）', async () => {
    const coverSource: SectionSource = {
      ...appSource,
      fields: { title: 'name', image: 'cover' },
    };
    // fixture 没有 cover：旧代码写死 view.image 反而会拿到 image，这里应为空
    const withoutCover = await loadSectionItems(coverSource, 'en', 'Applications');
    expect(withoutCover.items.map((i) => i.image)).toEqual([undefined, undefined]);

    fixtures.applications.forEach((e) => {
      (e.data as Record<string, unknown>).cover = `/covers/${e.id}.webp`;
    });
    try {
      const withCover = await loadSectionItems(coverSource, 'en', 'Applications');
      expect(withCover.items.map((i) => i.image)).toEqual([
        '/covers/clean-process.webp',
        '/covers/humid-outdoor.webp',
      ]);
    } finally {
      fixtures.applications.forEach((e) => {
        delete (e.data as Record<string, unknown>).cover;
      });
    }
  });

  it('标题仍走视图优先：中文取 locales.zh 的译文', async () => {
    const result = await loadSectionItems(appSource, 'zh', 'Applications');
    expect(result.items.map((i) => i.title)).toEqual(['洁净工艺', '潮湿户外']);
  });
});
