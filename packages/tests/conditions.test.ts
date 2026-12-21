/**
 * 维度 taxonomy 测试（按行业配置派生）。
 *
 * 不写死「五个维度」或具体的桶 id 前缀——那些是工业品行业的值，
 * 换行业后应自动跟随配置。这里锁的是「配置与派生结果自洽」的不变量。
 *
 * 聚合层依赖 astro:content（虚拟模块），测试里不 mock 它的取数，而是直接用
 * 框架的 deriveTags 扫磁盘 JSON——与运行时 getConditionIndex 同源。
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// conditions.ts 间接 import models.ts（依赖 astro:content 虚拟模块）。
// 本测试只用纯函数与 conditionHref，mock 到可加载即可。
vi.mock('astro:content', () => ({
  getCollection: async () => [],
  getEntry: async () => undefined,
  getEntries: async () => [],
}));

const { CONDITIONS, CONDITION_OVERRIDES } = await import('@app/src/data/conditions');
const { conditionHref } = await import('@app/src/lib/content/conditions');
const { deriveTags } = await import('@astro-framework/core');
const { resolveApp } = await import('@astro-framework/core/app-registry');

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const APP = resolveApp();
const SITE = path.join(REPO, APP.dir);
const MODELS = path.join(REPO, APP.contentDir, 'data', 'models');
const readModels = () =>
  fs.readdirSync(MODELS)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ id: f.slice(0, -5), data: JSON.parse(fs.readFileSync(path.join(MODELS, f), 'utf8')) }));

describe('维度 taxonomy（按行业配置派生）', () => {
  const models = readModels();
  const modelIds = models.map((m) => m.id);

  it('维度 id 与桶 id 各自唯一，每个维度至少有一条规则', () => {
    const ids = CONDITIONS.map((d) => d.id);
    expect(new Set(ids).size, '维度 id 重复').toBe(ids.length);
    for (const d of CONDITIONS) {
      expect(new Set(d.values).size, `${d.id}: 桶 id 重复`).toBe(d.values.length);
      expect(d.rules.length, `${d.id}: 无规则`).toBeGreaterThan(0);
      expect(d.image, d.id).toMatch(/^\/images\/[a-z0-9/-]+\.webp$/i);
    }
  });

  it('override 的桶 id 属于对应维度，引用的型号存在', () => {
    for (const [modelId, tags] of Object.entries(CONDITION_OVERRIDES)) {
      expect(modelIds, modelId).toContain(modelId);
      for (const [dim, bucket] of Object.entries(tags)) {
        const d = CONDITIONS.find((x) => x.id === dim);
        expect(d, `${modelId}.${dim}`).toBeDefined();
        expect(d!.values, `${modelId}.${dim}`).toContain(bucket);
      }
    }
  });

  it('每个维度至少命中一个型号，所有派生桶 id 都在 values 内', () => {
    const tags = models.map((m) =>
      deriveTags(m.data.specs ?? [], CONDITIONS, CONDITION_OVERRIDES[m.id] ?? {})
    );
    for (const d of CONDITIONS) {
      const hit = tags.filter((t) => t[d.id]);
      expect(hit.length, d.id).toBeGreaterThan(0);
      for (const t of hit) {
        expect(d.values, t[d.id]).toContain(t[d.id]);
      }
    }
  });

  it('每张维度卡配图在 public/ 下存在', () => {
    for (const d of CONDITIONS) {
      const file = path.join(SITE, 'public', d.image.replace(/^\//, ''));
      expect(fs.existsSync(file), d.image).toBe(true);
    }
  });

  it('入口 URL 带正确语言前缀与查询参数（从当前配置派生期望值）', () => {
    const d = CONDITIONS[0];
    const value = d.values[0];
    expect(conditionHref('en', d.id)).toBe(`/products/?dimension=${d.id}`);
    expect(conditionHref('en', d.id)).not.toContain('value='); // 首页维度卡深链只带裸 dimension
    expect(conditionHref('zh', d.id, value)).toBe(
      `/zh/products/?dimension=${d.id}&value=${encodeURIComponent(value)}`
    );
  });

  it('ProductsBody 保留深链降级所需的结构钩子', () => {
    const source = fs.readFileSync(
      path.join(REPO, 'apps', 'industry', 'src', 'components', 'pages', 'ProductsBody.astro'),
      'utf8'
    );
    for (const hook of [
      'data-dimension-group',
      'data-dimension-disclosure',
      'data-clear-all',
      'data-filter-summary',
    ]) {
      expect(source, hook).toContain(hook);
    }
  });
});
