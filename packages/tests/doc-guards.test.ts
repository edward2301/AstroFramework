import { describe, expect, it } from 'vitest';
import {
  commandsFrom,
  findStaleDocPhrases,
  missingDocPaths,
  missingGuideCommands,
} from '../tooling/shared/doc-guards.mjs';
import { DOC_BANNED_TOKENS } from '../tooling/shared/deprecations.ts';

describe('文档对账守卫（doc-guards）', () => {
  it('只从表格行提取 npm run 命令，并支持同格多命令', () => {
    const md = [
      '正文里 npm run build 不算。',
      '| `npm run dev` | 开发 |',
      '| `npm run build:all` / `npm run check:all` | 全 app |',
    ].join('\n');
    expect([...commandsFrom(md)].sort()).toEqual(['build:all', 'check:all', 'dev']);
  });

  it('指南 §2.2 必须覆盖 package.json 全部 scripts', () => {
    expect(missingGuideCommands('| `npm run dev` |', { dev: 'x', lint: 'eslint .' })).toEqual(['lint']);
    expect(missingGuideCommands('| `npm run dev` / `npm run lint` |', { dev: 'x', lint: 'y' })).toEqual([]);
  });

  it('过期短语命中与历史说明豁免', () => {
    expect(findStaleDocPhrases('布局：BaseLayout（唯一骨架）').map((h) => h.line)).toEqual([1]);
    expect(findStaleDocPhrases('原 CI 矩阵已移除（历史说明）')).toEqual([]);
    expect(findStaleDocPhrases('CI 为单 job checks').length).toBe(1);
    expect(findStaleDocPhrases('原单 job 已移除（历史说明）')).toEqual([]);
    expect(findStaleDocPhrases('check:all（文档对账 / 架构 / Lint）').length).toBe(1);
    expect(findStaleDocPhrases('CI 配置见 `.github/workflows/ci.yml`')).toEqual([]);
    expect(findStaleDocPhrases('新增 `.github/workflows/release.yml`').length).toBe(1);
  });

  it('已移除字段与旧导入路径被文档禁用表拦截', () => {
    const hits = (text: string) => DOC_BANNED_TOKENS.filter((rule) => rule.re.test(text));
    expect(hits('检查 models.applications 反向引用').length).toBe(1);
    expect(hits('检查 models.relatedCases 反向引用').length).toBe(1);
    expect(hits("import x from '@astro-framework/content/pages/a.json'").length).toBe(1);
    expect(hits('[文档对账] ... 共享骨架文件缺失').length).toBe(1);
    expect(hits('packages/content/schema.ts 导出 createSchema').length).toBe(0);
  });

  it('文档路径检查：展开 apps/<id>、跳过占位/通配/代码块，并报告缺失路径', () => {
    const exists = new Set(['apps/industry/src/lib/content', 'docs/ok.md']);
    const md = [
      '`apps/<id>/src/lib/content` 存在；`apps/<id>/src/pages/<版式>/` 跳过。',
      '`docs/missing.md` 缺失。',
      '`apps/<id>/content/data/models/<slug>.json` 跳过。',
      '```sh',
      '`docs/in-fence.md` 跳过。',
      '```',
      '`packages/ui` 在 ignore 列表。',
    ].join('\n');
    const missing = missingDocPaths(md, {
      roots: ['apps/', 'docs/', 'packages/'],
      apps: ['industry', 'beauty'],
      exists: (p: string) => exists.has(p),
      ignore: ['packages/ui'],
    });
    expect(missing).toEqual([{ line: 2, token: 'docs/missing.md' }]);
  });
});
