import { describe, expect, it } from 'vitest';
import {
  findMatrixAppLine,
  findReleaseAppOptionsLine,
  findDefaultAppLine,
  appendIdToArrayLine,
} from '../tooling/shared/doc-sync-checks.mjs';

describe('workflow 行解析（scoped，不依赖全文件第一个匹配）', () => {
  it('只在 matrix 区块找 app 数组', () => {
    const lines = [
      'jobs:', '  other:', '    app: [wrong]', '  checks:',
      '    strategy:', '      matrix:', '        app: [industry, beauty]',
    ];
    expect(findMatrixAppLine(lines)).toEqual({ idx: 6, ids: ['industry', 'beauty'] });
    expect(findMatrixAppLine(['jobs:', '  checks:', '    app:', '      - paper'])).toBeNull();
  });

  it('只在 workflow_dispatch.inputs.app 找 options 与 default', () => {
    const lines = [
      'on:', '  workflow_dispatch:', '    inputs:',
      '      other:', '        type: choice', '        options: [a, b]', '        default: a',
      '      app:', '        type: choice', '        options: [industry, beauty]', '        default: industry',
      '      site_url:', '        default: example.com',
    ];
    expect(findReleaseAppOptionsLine(lines)).toEqual({ idx: 9, ids: ['industry', 'beauty'] });
    expect(findDefaultAppLine(lines)).toEqual({ idx: 10, value: 'industry' });
  });

  it('单行数组追加 id 并拒绝重复', () => {
    const line = '        app: [industry, beauty]';
    expect(appendIdToArrayLine(line, ['industry', 'beauty'], 'shop'))
      .toBe('        app: [industry, beauty, shop]');
    expect(() => appendIdToArrayLine(line, ['industry', 'beauty'], 'industry')).toThrow(/已包含/);
  });
});
