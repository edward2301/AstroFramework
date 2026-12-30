import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { importContent, parseImportArgs } from '../tooling/content-import.mjs';

const tempRoots: string[] = [];
afterEach(() => {
  while (tempRoots.length) fs.rmSync(tempRoots.pop()!, { recursive: true, force: true });
});

function makeTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'content-import-test-'));
  tempRoots.push(root);
  const repoRoot = path.join(root, 'repo');
  const importDir = path.join(root, 'import');
  const contentDir = path.join(repoRoot, 'apps/demo/content');
  fs.mkdirSync(path.join(contentDir, 'data'), { recursive: true });
  fs.mkdirSync(importDir, { recursive: true });
  const app = {
    id: 'demo',
    packageName: '@astro-framework/demo',
    dir: 'apps/demo',
    srcDir: 'apps/demo/src',
    publicDir: 'apps/demo/public',
    functionsDir: 'apps/demo/functions',
    contentDir: 'apps/demo/content',
    industryConfig: 'apps/demo/content/config/vertical.json',
    wranglerConfig: 'apps/demo/wrangler.toml',
    pagesProject: 'demo',
    distDir: 'apps/demo/dist',
  };
  const write = (base: string, rel: string, content: string) => {
    const abs = path.join(base, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
    return abs;
  };
  return {
    root,
    repoRoot,
    importDir,
    contentDir,
    dataDir: path.join(contentDir, 'data'),
    app,
    write,
  };
}

const sample = (t: ReturnType<typeof makeTree>) => {
  t.write(t.importDir, 'models/serum-a1.json', JSON.stringify({ code: 'A1' }));
  t.write(t.importDir, 'guides/choosing.md', '---\ntitle: Choosing\ndescription: desc\n---\n\nBody text.\n');
  t.write(t.importDir, 'guides/zh/choosing.md', '---\ntitle: 选择\ndescription: 描述\n---\n\n正文。\n');
  t.write(t.importDir, 'faqs/safety.md', '---\ntitle: Safety\n---\n\nAnswer.\n');
};

const validatorsOk = { runValidate: () => {}, runBuild: () => {} };

describe('content-import 内容导入', () => {
  it('正常导入 JSON 与 Markdown（含 zh/），并输出准确报告', () => {
    const t = makeTree();
    sample(t);
    const logs: string[] = [];
    const calls: string[] = [];
    const result = importContent({
      repoRoot: t.repoRoot,
      app: t.app,
      from: t.importDir,
      log: (line: string) => logs.push(line),
      runValidate: () => calls.push('validate'),
      runBuild: () => calls.push('build'),
    });
    expect(result).toMatchObject({
      app: 'demo',
      dryRun: false,
      validate: 'passed',
      build: 'passed',
    });
    expect(result.files.sort()).toEqual([
      'faqs/safety.md',
      'guides/choosing.md',
      'guides/zh/choosing.md',
      'models/serum-a1.json',
    ]);
    expect(result.added).toHaveLength(4);
    expect(result.overwritten).toEqual([]);
    expect(calls).toEqual(['validate', 'build']);
    for (const rel of result.files) {
      expect(fs.existsSync(path.join(t.dataDir, rel))).toBe(true);
    }
    expect(logs.join('\n')).toContain('新增 4，覆盖 0');
    expect(logs.join('\n')).toContain('validate 通过');
    expect(logs.join('\n')).toContain('build 通过');
  });

  it('dry-run 只列出清单，不写入也不跑校验/构建', () => {
    const t = makeTree();
    sample(t);
    const calls: string[] = [];
    const logs: string[] = [];
    const result = importContent({
      repoRoot: t.repoRoot,
      app: t.app,
      from: t.importDir,
      dryRun: true,
      log: (line: string) => logs.push(line),
      runValidate: () => calls.push('validate'),
      runBuild: () => calls.push('build'),
    });
    expect(result.dryRun).toBe(true);
    expect(result.added).toHaveLength(4);
    expect(calls).toEqual([]);
    expect(fs.readdirSync(t.dataDir)).toEqual([]);
    expect(logs.join('\n')).toContain('dry-run');
    expect(logs.join('\n')).toContain('+ models/serum-a1.json');
  });

  it('拒绝非法 JSON、无 frontmatter / 空正文的 Markdown', () => {
    const badJson = makeTree();
    badJson.write(badJson.importDir, 'models/bad.json', '{ not json');
    expect(() =>
      importContent({ repoRoot: badJson.repoRoot, app: badJson.app, from: badJson.importDir, ...validatorsOk })
    ).toThrow(/不是合法 JSON/);

    const noFm = makeTree();
    noFm.write(noFm.importDir, 'guides/a.md', '# Just markdown\n');
    expect(() =>
      importContent({ repoRoot: noFm.repoRoot, app: noFm.app, from: noFm.importDir, ...validatorsOk })
    ).toThrow(/缺少 Markdown frontmatter/);

    const emptyBody = makeTree();
    emptyBody.write(emptyBody.importDir, 'faqs/a.md', '---\ntitle: x\n---\n\n   \n');
    expect(() =>
      importContent({ repoRoot: emptyBody.repoRoot, app: emptyBody.app, from: emptyBody.importDir, ...validatorsOk })
    ).toThrow(/正文为空/);

    for (const t of [badJson, noFm, emptyBody]) {
      expect(fs.existsSync(path.join(t.dataDir, 'models/bad.json'))).toBe(false);
      expect(fs.existsSync(path.join(t.dataDir, 'guides/a.md'))).toBe(false);
      expect(fs.existsSync(path.join(t.dataDir, 'faqs/a.md'))).toBe(false);
    }
  });

  it('拒绝未知集合目录、不支持扩展名与符号链接', () => {
    const unknown = makeTree();
    unknown.write(unknown.importDir, 'unknown/a.json', '{}');
    expect(() =>
      importContent({ repoRoot: unknown.repoRoot, app: unknown.app, from: unknown.importDir, ...validatorsOk })
    ).toThrow(/未知集合目录/);

    const badExt = makeTree();
    badExt.write(badExt.importDir, 'models/a.md', '---\ntitle: x\n---\nbody');
    expect(() =>
      importContent({ repoRoot: badExt.repoRoot, app: badExt.app, from: badExt.importDir, ...validatorsOk })
    ).toThrow(/只接受 \.json/);

    const mdExt = makeTree();
    mdExt.write(mdExt.importDir, 'guides/a.json', '{}');
    expect(() =>
      importContent({ repoRoot: mdExt.repoRoot, app: mdExt.app, from: mdExt.importDir, ...validatorsOk })
    ).toThrow(/只接受 \.md/);

    const link = makeTree();
    const realDir = path.join(link.root, 'real');
    link.write(realDir, 'models/a.json', '{}');
    fs.mkdirSync(path.join(link.importDir, 'models'), { recursive: true });
    fs.symlinkSync(path.join(realDir, 'models/a.json'), path.join(link.importDir, 'models/a.json'));
    expect(() =>
      importContent({ repoRoot: link.repoRoot, app: link.app, from: link.importDir, ...validatorsOk })
    ).toThrow(/符号链接/);
  });

  it('拒绝覆盖指向外部的符号链接目标', () => {
    const t = makeTree();
    sample(t);
    const outside = path.join(t.root, 'outside.json');
    fs.writeFileSync(outside, '{"code":"OUTSIDE"}');
    fs.mkdirSync(path.join(t.dataDir, 'models'), { recursive: true });
    fs.symlinkSync(outside, path.join(t.dataDir, 'models/serum-a1.json'));
    expect(() =>
      importContent({ repoRoot: t.repoRoot, app: t.app, from: t.importDir, replace: true, ...validatorsOk })
    ).toThrow(/符号链接/);
    expect(fs.readFileSync(outside, 'utf8')).toBe('{"code":"OUTSIDE"}');
  });

  it('拒绝覆盖悬空符号链接目标', () => {
    const t = makeTree();
    sample(t);
    fs.mkdirSync(path.join(t.dataDir, 'models'), { recursive: true });
    fs.symlinkSync(path.join(t.root, 'does-not-exist.json'), path.join(t.dataDir, 'models/serum-a1.json'));
    expect(() =>
      importContent({ repoRoot: t.repoRoot, app: t.app, from: t.importDir, replace: true, ...validatorsOk })
    ).toThrow(/符号链接/);
  });

  it('拒绝 ../ 路径穿越', () => {
    const t = makeTree();
    sample(t);
    expect(() =>
      importContent({
        repoRoot: t.repoRoot,
        app: t.app,
        from: `${t.importDir}/../import`,
        ...validatorsOk,
      })
    ).toThrow(/不允许包含 \.\./);
  });

  it('同名目标默认失败；--replace 才覆盖', () => {
    const t = makeTree();
    sample(t);
    const existing = t.write(t.dataDir, 'models/serum-a1.json', '{"code":"OLD"}');
    expect(() =>
      importContent({ repoRoot: t.repoRoot, app: t.app, from: t.importDir, ...validatorsOk })
    ).toThrow(/目标文件已存在/);
    expect(fs.readFileSync(existing, 'utf8')).toContain('OLD');

    const result = importContent({
      repoRoot: t.repoRoot,
      app: t.app,
      from: t.importDir,
      replace: true,
      ...validatorsOk,
    });
    expect(result.overwritten).toEqual(['models/serum-a1.json']);
    expect(result.added).toHaveLength(3);
    expect(fs.readFileSync(existing, 'utf8')).toContain('"A1"');
  });

  it('--replace 覆盖后 build 失败时恢复旧文件并删除本次新增文件', () => {
    const t = makeTree();
    sample(t);
    const existing = t.write(t.dataDir, 'models/serum-a1.json', '{"code":"OLD"}');
    expect(() =>
      importContent({
        repoRoot: t.repoRoot,
        app: t.app,
        from: t.importDir,
        replace: true,
        runValidate: () => {},
        runBuild: () => {
          throw new Error('build boom');
        },
      })
    ).toThrow(/build boom/);
    expect(fs.readFileSync(existing, 'utf8')).toBe('{"code":"OLD"}');
    expect(fs.existsSync(path.join(t.dataDir, 'guides/choosing.md'))).toBe(false);
    expect(fs.existsSync(path.join(t.dataDir, 'guides/zh/choosing.md'))).toBe(false);
    expect(fs.existsSync(path.join(t.dataDir, 'faqs/safety.md'))).toBe(false);
  });

  it('validate 失败同样回滚新增与覆盖', () => {
    const t = makeTree();
    sample(t);
    t.write(t.dataDir, 'faqs/safety.md', '---\ntitle: Old\n---\n\nold\n');
    expect(() =>
      importContent({
        repoRoot: t.repoRoot,
        app: t.app,
        from: t.importDir,
        replace: true,
        runValidate: () => {
          throw new Error('validate boom');
        },
        runBuild: () => {},
      })
    ).toThrow(/validate boom/);
    expect(fs.readFileSync(path.join(t.dataDir, 'faqs/safety.md'), 'utf8')).toContain('old');
    expect(fs.existsSync(path.join(t.dataDir, 'models/serum-a1.json'))).toBe(false);
  });

  it('参数解析支持 --app= / --from= 与开关', () => {
    const opts = parseImportArgs(['--app=demo', '--from', 'dir', '--dry-run', '--replace']);
    expect(opts).toEqual({ app: 'demo', from: 'dir', dryRun: true, replace: true, help: false });
    expect(() => parseImportArgs(['--app'])).toThrow(/缺少参数/);
    expect(() => parseImportArgs(['--wat'])).toThrow(/未知参数/);
  });
});
