/**
 * 内容契约测试（与 validate-content.mjs 分工）。
 * 跨文件引用、资产存在性（默认告警/strict 升级）与双语文件配对归 validate-content.mjs 唯一负责；
 * 这里只保留 schema 参数约束与 templates/ 录入模板契约等独有断言。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDUSTRY } from '@app/src/data/industry.config.ts';
import { resolveApp } from '@astro-framework/core/app-registry';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const APP = resolveApp();
const SCHEMA = INDUSTRY.schema;
const CONTENT = path.join(REPO, APP.contentDir, 'data');
const TEMPLATES = path.join(REPO, 'templates');

// 递归扫描，与 validate-content.mjs 的 glob 口径一致——子目录条目不能逃测。
const readJsonDir = (name: string) => {
  const dir = path.join(CONTENT, name);
  if (!fs.existsSync(dir)) return [];
  return fs
    .globSync('**/*.json', { cwd: dir })
    .map((f) => ({ file: f, data: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
};

const models = readJsonDir('models');
const categories = readJsonDir('categories');
const about = readJsonDir('about');

describe('型号', () => {
  it('每个型号 specs 的 featured 数与行业配置一致', () => {
    for (const m of models) {
      expect(m.data.specs.filter((s: { featured: boolean }) => s.featured), m.file).toHaveLength(SCHEMA.model.keyParamCount);
    }
  });

  it('停产型号给出了替代路径或明确标注', () => {
    const discontinued = models.filter((m) => m.data.status === 'discontinued');
    for (const m of discontinued) {
      expect(Array.isArray(m.data.replacement), m.file).toBe(true);
    }
  });
});

describe('品类', () => {
  it('对比列数量与行业配置一致（表格与卡片的共同数据源）', () => {
    for (const c of categories) {
      const cols = c.data.comparisonParams ?? c.data.locales?.en?.comparisonParams ?? [];
      expect(cols.length, c.file).toBeGreaterThanOrEqual(SCHEMA.category.comparison.min);
      expect(cols.length, c.file).toBeLessThanOrEqual(SCHEMA.category.comparison.max);
    }
  });
});

describe('关于页', () => {
  it('单例条目恰好三段卡片（含 href/image），中文译文三字段齐全', () => {
    expect(about).toHaveLength(1);
    const data = about[0].data;
    expect(data.sections, about[0].file).toHaveLength(3);
    expect(data.sections[0].hrefPage, about[0].file).toBeTruthy();
    expect(data.sections[2].hrefPage, about[0].file).toBeTruthy();
    expect(data.sections[0].image, about[0].file).toMatch(/^\/images\/pages\//);
    expect(data.sections[2].image, about[0].file).toMatch(/^\/images\/pages\//);
    const zh = data.locales?.zh;
    expect(zh, about[0].file).toBeDefined();
    expect(zh.responseValue, about[0].file).toBeDefined();
    expect(zh.responseLabel, about[0].file).toBeDefined();
    expect(zh.sections, about[0].file).toHaveLength(3);
  });
});

describe('填写模板', () => {
  const EXPECTED = [
    'README.md',
    'models.jsonc',
    'categories.jsonc',
    'applications.jsonc',
    'cases.jsonc',
    'downloads.jsonc',
    'about.jsonc',
    'guides.md',
    'faqs.md',
    'vertical.json',
  ];

  it('templates/ 恰好包含 8 个集合模板、行业配置模板与一份 README', () => {
    expect(fs.readdirSync(TEMPLATES).sort()).toEqual(EXPECTED.slice().sort());
  });

  it('模板不被内容集合的 glob 命中（.jsonc 与 md 模板都不在 src/content）', () => {
    expect(fs.globSync('**/*.jsonc', { cwd: CONTENT })).toEqual([]);
    expect(fs.globSync('**/guides.md', { cwd: CONTENT })).toEqual([]);
    expect(fs.globSync('**/faqs.md', { cwd: CONTENT })).toEqual([]);
  });

  it('每个 .jsonc 去掉独占一行的 // 注释后是合法 JSON', () => {
    for (const file of EXPECTED.filter((f) => f.endsWith('.jsonc'))) {
      const raw = fs.readFileSync(path.join(TEMPLATES, file), 'utf8');
      const stripped = raw
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('//'))
        .join('\n');
      expect(() => JSON.parse(stripped), file).not.toThrow();
    }
  });

  it('两个 Markdown 模板带合法 frontmatter', () => {
    for (const file of ['guides.md', 'faqs.md']) {
      const raw = fs.readFileSync(path.join(TEMPLATES, file), 'utf8');
      expect(raw, file).toMatch(/^---\r?\n[\s\S]*?\r?\n---/);
    }
  });
});
