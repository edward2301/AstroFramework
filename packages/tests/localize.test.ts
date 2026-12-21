/**
 * 译文视图的回落语义。
 *
 * localize.ts 的 xxxView() 是「页面只认视图、不认字段来源」的核心，
 * 之前零测试——aboutView 的逐段合并与空串回落尤其容易静默出错。
 */
import { describe, expect, it, vi } from 'vitest';

// content.config.ts 静态 import astro:content（Astro 虚拟模块），测试里 mock 掉取数部分。
// localize 只用其导出的 zod schema，zod 本身是真实包。
vi.mock('astro:content', async () => {
  const { z } = await import('astro/zod');
  return {
    defineCollection: (x: unknown) => x,
    reference: () => z.string().optional(),
    getCollection: async () => [],
    getEntry: async () => undefined,
    getEntries: async () => [],
  };
});

const { aboutView, downloadView, modelView } = await import('@app/src/lib/content/localize');

// 构造最小 entry，绕过 astro:content 运行时（view 只读 entry.data）
const aboutEntry = (overrides: Record<string, unknown> = {}) => ({
  data: {
    responseValue: '1',
    responseLabel: 'working day reply',
    sections: [
      { t: 'Production', d: 'EN production', hrefPage: 'certifications', image: '/images/pages/about-production.webp' },
      { t: 'Docs', d: 'EN docs', hrefPage: 'downloads', image: '/images/pages/about-documents.webp' },
      { t: 'Response', d: 'EN response', hrefPage: 'quote', image: '/images/pages/about-inspection.webp' },
    ],
    ...overrides,
  },
}) as Parameters<typeof aboutView>[0];

describe('aboutView', () => {
  it('英文回落顶层，三段 href/image 保留（语言无关）', () => {
    const view = aboutView(aboutEntry(), 'en');
    expect(view.responseLabel).toBe('working day reply');
    expect(view.sections.map((s) => s.hrefPage)).toEqual([
      'certifications',
      'downloads',
      'quote',
    ]);
    expect(view.sections.map((s) => s.image)).toEqual([
      '/images/pages/about-production.webp',
      '/images/pages/about-documents.webp',
      '/images/pages/about-inspection.webp',
    ]);
  });

  it('中文译文只覆盖 t/d，href/image 不丢', () => {
    const view = aboutView(
      aboutEntry({
        locales: {
          zh: {
            responseLabel: '个工作日回复',
            sections: [{ t: '生产', d: '中文生产' }, { t: '文档', d: '中文文档' }],
          },
        },
      }),
      'zh'
    );
    expect(view.responseLabel).toBe('个工作日回复');
    expect(view.sections[0].t).toBe('生产');
    expect(view.sections[0].d).toBe('中文生产');
    expect(view.sections[0].hrefPage).toBe('certifications');
    expect(view.sections[1].hrefPage).toBe('downloads');
    expect(view.sections[0].image).toBe('/images/pages/about-production.webp');
    expect(view.sections[1].image).toBe('/images/pages/about-documents.webp');
  });

  it('译文缺段时回落顶层文案', () => {
    const view = aboutView(
      aboutEntry({ locales: { zh: { sections: [{ t: '生产' }] } } }),
      'zh'
    );
    expect(view.sections[0].d).toBe('EN production');
    expect(view.sections[2].t).toBe('Response');
  });
});

describe('modelView（参数单源 specs）', () => {
  const entry = (data: Record<string, unknown>) => ({ data }) as Parameters<typeof modelView>[0];
  const specs = [
    { id: 'range', group: 'performance', value: '0–1.6 MPa', featured: true },
    { id: 'accuracy', group: 'performance', value: '±0.5% FS', featured: true },
    { id: 'output', group: 'electrical', value: '4–20 mA', featured: false },
  ];

  it('specs 语言中性：英文与中文视图都原样透传', () => {
    const data = { code: 'A1', name: 'A1', specs };
    expect(modelView(entry(data), 'en').specs).toEqual(specs);
    expect(modelView(entry(data), 'zh').specs).toEqual(specs);
  });
});

describe('downloadView', () => {
  const entry = (data: Record<string, unknown>) => ({ data }) as Parameters<typeof downloadView>[0];

  it('无译文回落顶层 title', () => {
    expect(downloadView(entry({ title: 'Data sheet' }), 'zh').title).toBe('Data sheet');
  });

  it('有译文取译文；空串属缺译，由 validate 拦截而非视图层回落', () => {
    expect(downloadView(entry({ title: 'Data sheet', locales: { zh: { title: '规格书' } } }), 'zh').title).toBe('规格书');
    expect(downloadView(entry({ title: 'Data sheet', locales: { zh: { title: '' } } }), 'zh').title).toBe('');
  });
});
