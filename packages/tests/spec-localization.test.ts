import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectSpecs as industryProjectSpecs } from '../../apps/industry/src/lib/pages/spec-projection';
import { projectSpecs as beautyProjectSpecs } from '../../apps/beauty/src/lib/pages/spec-projection';
import { specLocaleSchema } from '../content/schema';

const REPO = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

const dict = {
  model: {
    spec: { range: 'Range', accuracy: 'Accuracy', output: 'Output' },
    specGroup: { performance: 'Performance', electrical: 'Electrical', mechanical: 'Mechanical' },
  },
} as never;

function view() {
  return {
    code: 'A1',
    name: 'A1',
    status: 'active',
    specs: [
      { id: 'range', group: 'performance', value: '0–1.6 MPa', featured: true },
      {
        id: 'accuracy',
        group: 'performance',
        value: '±0.5% FS',
        featured: true,
        locales: { zh: { value: '精度 ±0.5% FS' } },
      },
      { id: 'output', group: 'electrical', value: '4–20 mA', featured: false },
    ],
    certifications: [],
    seoTitle: 't',
    seoDescription: 'd',
  };
}

/**
 * 跨 app 行为契约：同一组输入在两个 app 的投影模块上必须得到相同的值投影结果。
 * 真实 import 两个 app 的模块（不再只查源文件文本），任一 app 单独退化都能被发现。
 */
describe.each([
  ['industry', industryProjectSpecs],
  ['beauty', beautyProjectSpecs],
] as const)('%s projectSpecs 值投影', (_app, projectSpecs) => {
  it('无 zh 覆盖时，中文视图回退到源语言值', () => {
    const v = projectSpecs(view(), dict, 'zh');
    expect(v.keyParams.find((k) => k.k === 'Range')?.v).toBe('0–1.6 MPa');
  });

  it('有 zh 覆盖时，中文视图使用覆盖值', () => {
    const v = projectSpecs(view(), dict, 'zh');
    expect(v.keyParams.find((k) => k.k === 'Accuracy')?.v).toBe('精度 ±0.5% FS');
  });

  it('英文视图始终使用源值，不被中文覆盖污染', () => {
    const v = projectSpecs(view(), dict, 'en');
    expect(v.keyParams.find((k) => k.k === 'Accuracy')?.v).toBe('±0.5% FS');
  });

  it('首屏与投影后的 specs 复用同一值（不重复实现本地化）', () => {
    const v = projectSpecs(view(), dict, 'zh');
    const projected = v.specs.find((s) => s.id === 'accuracy');
    expect(projected?.value).toBe('精度 ±0.5% FS');
    expect(v.keyParams.find((k) => k.k === 'Accuracy')?.v).toBe(projected?.value);
  });
});

// 分组依赖各 app 的行业配置，属垂直业务差异；仅验证 industry 的 specGroups 投影（view 的 group 与其配置匹配）。
describe('industry 规格分组投影', () => {
  it('按配置的 specGroups 顺序投影分组并复用本地化值', () => {
    const v = industryProjectSpecs(view(), dict, 'zh');
    expect(v.specGroups.map((g) => g.title)).toEqual(['Performance', 'Electrical']);
    expect(v.specGroups.flatMap((g) => g.rows).find((r) => r.k === 'Accuracy')?.v).toBe('精度 ±0.5% FS');
  });
});

describe('spec locale 覆盖值非空校验', () => {
  it('value 为空串时校验失败', () => {
    expect(specLocaleSchema.safeParse({ value: '' }).success).toBe(false);
  });

  it('label 为纯空格时校验失败', () => {
    expect(specLocaleSchema.safeParse({ label: '   ' }).success).toBe(false);
  });

  it('未提供覆盖字段时校验通过并回退源值', () => {
    expect(specLocaleSchema.safeParse({}).success).toBe(true);
    expect(specLocaleSchema.safeParse({ label: '标签' }).success).toBe(true);
    const v = industryProjectSpecs(view(), dict, 'zh');
    expect(v.keyParams.find((k) => k.k === 'Range')?.v).toBe('0–1.6 MPa');
  });

  it('非空覆盖值校验通过', () => {
    expect(specLocaleSchema.safeParse({ value: '精华' }).success).toBe(true);
    expect(specLocaleSchema.safeParse({ value: ' 精华 ' }).success).toBe(true);
  });
});

describe('beauty 参数值语言覆盖数据', () => {
  const dir = path.join(REPO, 'apps/beauty/content/data/models');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const naturalLanguageIds = new Set(['format', 'suitability', 'finish', 'ingredient']);

  it('每个型号的 4 类自然语言参数都有中文覆盖，volume 不加覆盖', () => {
    for (const file of files) {
      const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      for (const spec of data.specs) {
        if (naturalLanguageIds.has(spec.id)) {
          expect(spec.locales?.zh?.value, `${file} 的 ${spec.id}`).toBeTruthy();
        } else {
          expect(spec.locales, `${file} 的 ${spec.id} 无需语言覆盖`).toBeUndefined();
        }
      }
    }
  });

  it('英文源值保持英文，不被中文覆盖替换', () => {
    const a1 = JSON.parse(fs.readFileSync(path.join(dir, 'a1.json'), 'utf8'));
    expect(a1.specs.find((s: { id: string }) => s.id === 'format').value).toBe('Serum');
    expect(a1.specs.find((s: { id: string }) => s.id === 'format').locales.zh.value).toBe('精华');
  });

  it('参数 locales 键只使用已登记语言（未知语言键不得混入）', () => {
    for (const file of files) {
      const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      for (const spec of data.specs) {
        for (const key of Object.keys(spec.locales ?? {})) {
          expect(['en', 'zh'], `${file} 的 ${spec.id} 含未知语言键 ${key}`).toContain(key);
        }
      }
    }
  });
});
