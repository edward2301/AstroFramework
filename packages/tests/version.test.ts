import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkVersion } from '../tooling/check-version.mjs';

const tempRoots: string[] = [];
afterEach(() => {
  while (tempRoots.length) fs.rmSync(tempRoots.pop()!, { recursive: true, force: true });
});

function makeRepo(version = '1.2.3') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-version-'));
  tempRoots.push(root);
  const write = (rel: string, content: string) => {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  };
  const pkg = (name: string, v = version) => JSON.stringify({ name, version: v }, null, 2);
  write('package.json', pkg('root'));
  write('apps/demo/package.json', pkg('@astro-framework/demo'));
  write('packages/core/package.json', pkg('@astro-framework/core'));
  write(
    'package-lock.json',
    JSON.stringify({
      name: 'root',
      version,
      lockfileVersion: 3,
      packages: {
        '': { name: 'root', version },
        'apps/demo': { name: '@astro-framework/demo', version },
        'packages/core': { name: '@astro-framework/core', version },
      },
    })
  );
  write('CHANGELOG.md', `# Changelog\n\n## [${version}] - 2026-12-30\n\n- init\n`);
  return { root, write };
}

describe('check-version 统一版本检查', () => {
  it('当前仓库通过', () => {
    expect(checkVersion()).toEqual([]);
  });

  it('合法夹具通过', () => {
    const { root } = makeRepo();
    expect(checkVersion({ repoRoot: root })).toEqual([]);
  });

  it('workspace 版本不一致时报出具体文件', () => {
    const { root, write } = makeRepo('1.2.3');
    write('apps/demo/package.json', JSON.stringify({ name: '@astro-framework/demo', version: '1.2.2' }));
    const issues = checkVersion({ repoRoot: root });
    expect(issues.some((i) => i.includes('apps/demo/package.json') && i.includes('1.2.2'))).toBe(true);
  });

  it('lockfile 根或 workspace 版本不一致时失败', () => {
    const { root, write } = makeRepo('1.2.3');
    write(
      'package-lock.json',
      JSON.stringify({
        version: '1.2.3',
        lockfileVersion: 3,
        packages: {
          '': { version: '1.2.0' },
          'apps/demo': { version: '1.2.1' },
        },
      })
    );
    const issues = checkVersion({ repoRoot: root });
    expect(issues.some((i) => i.includes('package-lock.json') && i.includes('packages[""]'))).toBe(true);
    expect(issues.some((i) => i.includes('apps/demo') && i.includes('1.2.1'))).toBe(true);
    expect(issues.some((i) => i.includes('缺少 workspace 条目') && i.includes('packages/core'))).toBe(true);
  });

  it('根版本必须是合法 semver，且 CHANGELOG 要有当前版本标题与文件存在', () => {
    const bad = makeRepo('v1.2');
    expect(checkVersion({ repoRoot: bad.root }).some((i) => i.includes('不是合法 semver'))).toBe(true);

    const noLog = makeRepo('1.2.3');
    fs.rmSync(path.join(noLog.root, 'CHANGELOG.md'));
    expect(checkVersion({ repoRoot: noLog.root }).some((i) => i.includes('CHANGELOG.md') && i.includes('不存在'))).toBe(true);

    const wrongHeading = makeRepo('1.2.3');
    wrongHeading.write('CHANGELOG.md', '# Changelog\n\n## [1.0.0]\n');
    expect(checkVersion({ repoRoot: wrongHeading.root }).some((i) => i.includes('缺少当前版本标题'))).toBe(true);
  });
});
