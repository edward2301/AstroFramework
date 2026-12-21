/**
 * 行业配置层护栏。
 *
 * 配置只声明数据，不藏逻辑——否则会复刻旧 conditions.ts 里 bucketOf 函数的教训。
 * 这里把「可序列化」「正则合法」「桶自洽」变成机械约束。
 */
import { describe, expect, it } from 'vitest';
import { INDUSTRY } from '@app/src/data/industry.config.ts';
import type { BucketRule, RedirectRule, SectionMetric } from '@astro-framework/core';
import { PAGES } from '@app/src/data/pages/index.ts';
import { detailPath } from '@app/src/data/routes.ts';

describe('行业配置层', () => {
  it('激活的行业有合法 id', () => {
    expect(INDUSTRY.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('配置可 JSON 序列化（无函数 / RegExp 对象 / class 实例）', () => {
    expect(JSON.parse(JSON.stringify(INDUSTRY)), INDUSTRY.id).toEqual(INDUSTRY);
  });

  it('维度规则的 pattern 都是合法正则', () => {
    for (const d of INDUSTRY.conditions.dimensions) {
      for (const raw of d.rules) {
        const rule: BucketRule = raw;
        expect(() => new RegExp(rule.pattern, rule.flags ?? 'i'), `${d.id}: ${rule.pattern}`).not.toThrow();
        const unit = rule.unit;
        if (unit) {
          expect(() => new RegExp(unit, 'i'), `${d.id}: unit ${unit}`).not.toThrow();
        }
      }
    }
  });

  it('每条规则的桶 id 都在对应维度的 values 内', () => {
    for (const d of INDUSTRY.conditions.dimensions) {
      for (const raw of d.rules) {
        const rule: BucketRule = raw;
        if (rule.bucket) expect(d.values, `${d.id}: ${rule.bucket}`).toContain(rule.bucket);
        for (const t of rule.thresholds ?? []) {
          expect(d.values, `${d.id}: ${t.bucket}`).toContain(t.bucket);
        }
      }
    }
  });

  // 未知字段拒绝（含各层嵌套）由 tests/deep-strict.test.ts 逐层覆盖。
  // 旧版顶层 safeParse({ ...INDUSTRY, typoField: 1 }) 恒为 false —— INDUSTRY 是加载器
  // 产物，enum 已恢复成元组，与 schema 的输入形状不符，属于虚假安全感，故不再重复。

  it('factFields 的 key 都是型号视图上的真实字段', () => {
    const allowed = new Set([
      'certifications', 'dimensions', 'interface',
      'code', 'name', 'status', 'category', 'applications', 'relatedCases',
    ]);
    for (const field of INDUSTRY.schema.model.factFields) {
      expect(allowed, field.key).toContain(field.key);
    }
  });

  it('keywordOwnership 的键必须是已登记的页面 id', () => {
    for (const pageId of Object.keys(INDUSTRY.seo.keywordOwnership)) {
      expect(Object.prototype.hasOwnProperty.call(PAGES, pageId), pageId).toBe(true);
    }
  });

  it('停售取值必须在 modelStatus 枚举内', () => {
    expect(INDUSTRY.schema.enums.modelStatus).toContain(INDUSTRY.schema.enums.discontinuedValue);
  });

  it('placeholders 的正则与路径合法', () => {
    for (const p of INDUSTRY.placeholders) {
      expect(p.file, p.pattern).toMatch(/^[\w./-]+$/);
      expect(() => new RegExp(p.pattern), p.pattern).not.toThrow();
    }
  });

  it('migrations 声明的字段完整', () => {
    for (const raw of INDUSTRY.migrations) {
      const m: RedirectRule = raw;
      if (m.kind === 'literal') {
        expect(m.from, m.kind).toBeTruthy();
        expect(m.to, m.kind).toBeTruthy();
      } else {
        // discriminated union 穷尽两种 kind；未知 kind 在 zod parse 阶段已被拒绝
        expect(m.collection, m.kind).toBeTruthy();
        expect(m.parentField, m.kind).toBeTruthy();
        expect(m.segment, m.kind).toBeTruthy();
      }
    }
  });

  it('sections 的 collection、href 与 metrics 取值合法', () => {
    const collections = ['applications', 'cases', 'guides', 'faqs', 'downloads', 'about'];
    for (const [path, src] of Object.entries(INDUSTRY.sections)) {
      expect(path, path).toMatch(/^\//);
      expect(collections, `${path}.collection`).toContain(src.collection);
      expect(src.fields.title, path).toBeTruthy();
      expect(['detail', 'file', 'path'], `${path}.href.kind`).toContain(src.href.kind);
      if (src.href.kind === 'detail') {
        expect(
          Object.prototype.hasOwnProperty.call(detailPath, src.href.detailPath ?? ''),
          `${path}.href.detailPath`
        ).toBe(true);
      }
      for (const raw of src.metrics) {
        const metric: SectionMetric = raw;
        expect(['heading', 'dict'], path).toContain(metric.label.kind);
        expect(['count', 'unique', 'orgCerts', 'aboutResponse', 'literal'], path).toContain(
          metric.value.kind
        );
        if (metric.value.kind === 'unique') expect(metric.value.field, path).toBeTruthy();
        if (metric.value.kind === 'literal') expect(metric.value.literal, path).toBeTruthy();
      }
    }
  });

  it('feat 开关与必填译文配置齐全', () => {
    expect(typeof INDUSTRY.features.conditions).toBe('boolean');
    expect(typeof INDUSTRY.features.statusFilter).toBe('boolean');
    expect(typeof INDUSTRY.features.replacements).toBe('boolean');
    expect(Object.keys(INDUSTRY.schema.requiredTranslation).length).toBeGreaterThan(0);
  });
});
