import { describe, expect, it, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APPS, resolveApp, resolveAppByDir, appIds } from '@astro-framework/core/app-registry';
import { checkAppConfig, parseWranglerToml } from '../tooling/check-app-config.mjs';

/** 在临时目录造一个最小可检查的 app 骨架，返回 { repoRoot, app } */
function makeFixture(id = 'industry') {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'app-config-'));
  const app = {
    id,
    packageName: `@astro-framework/${id}`,
    dir: `apps/${id}`,
    srcDir: `apps/${id}/src`,
    publicDir: `apps/${id}/public`,
    functionsDir: `apps/${id}/functions`,
    contentDir: `apps/${id}/content`,
    industryConfig: `apps/${id}/content/config/vertical.json`,
    wranglerConfig: `apps/${id}/wrangler.toml`,
    pagesProject: id,
    distDir: `apps/${id}/dist`,
    ...(id === 'industry' ? { default: true } : {}),
  };
  const write = (rel: string, content = '') => {
    const abs = path.join(repoRoot, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  };
  write(`apps/${id}/package.json`, JSON.stringify({ name: app.packageName }));
  write(`apps/${id}/astro.config.mjs`);
  write(`apps/${id}/src/content.config.ts`);
  write(`apps/${id}/opencode.json`, '{}');
  write(`apps/${id}/content/config/vertical.json`, '{}');
  for (const dir of [app.srcDir, app.publicDir, app.functionsDir, app.contentDir]) {
    fs.mkdirSync(path.join(repoRoot, dir), { recursive: true });
  }
  write(
    `apps/${id}/wrangler.toml`,
    `name = "${app.pagesProject}"\npages_build_output_dir = "dist"\n\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "${id}"\ndatabase_id = "00000000-0000-0000-0000-000000000000"\n`
  );
  return { repoRoot, app, write };
}

describe('app-registry', () => {
  const originalApp = process.env.APP;
  afterEach(() => {
    if (originalApp === undefined) delete process.env.APP;
    else process.env.APP = originalApp;
  });

  it('至少登记默认 app，且默认 app 存在', () => {
    expect(APPS.length).toBeGreaterThan(0);
    expect(APPS.some((a) => a.default)).toBe(true);
    expect(appIds()).toContain('industry');
  });

  it('每 app 的 pagesProject / distDir / wranglerConfig 全仓唯一', () => {
    const uniq = (key: 'pagesProject' | 'distDir' | 'wranglerConfig') => {
      const vals = APPS.map((a) => a[key]);
      expect(new Set(vals).size).toBe(vals.length);
    };
    uniq('pagesProject');
    uniq('distDir');
    uniq('wranglerConfig');
  });

  it('AppDef 关键路径字段非空且以 apps/ 或 packages/ 开头', () => {
    for (const a of APPS) {
      for (const key of ['dir', 'srcDir', 'publicDir', 'functionsDir', 'contentDir', 'distDir'] as const) {
        expect(a[key]).toMatch(/^(apps|packages)\//);
      }
      expect(a.packageName).toMatch(/^@astro-framework\//);
      expect(a.wranglerConfig.endsWith('wrangler.toml')).toBe(true);
    }
  });

  it('解析：显式 id > APP env > 默认 app', () => {
    delete process.env.APP;
    expect(resolveApp().id).toBe('industry');
    expect(resolveApp('industry').id).toBe('industry');
    process.env.APP = 'industry';
    expect(resolveApp().id).toBe('industry');
    expect(resolveApp('industry').id).toBe('industry'); // 显式优先
  });

  it('未知 app id 抛错，不静默回落', () => {
    expect(() => resolveApp('does-not-exist')).toThrow(/未知 app/);
  });

  it('按目录反查 app：忽略尾斜杠与 Windows 分隔符，未知目录抛错', () => {
    for (const app of APPS) {
      expect(resolveAppByDir(app.dir).id).toBe(app.id);
      expect(resolveAppByDir(`${app.dir}/`).id).toBe(app.id);
      expect(resolveAppByDir(app.dir.replace(/\//g, '\\')).id).toBe(app.id);
    }
    expect(() => resolveAppByDir('apps/does-not-exist')).toThrow(/不属于任何已登记 app/);
    // 不读 APP env：env 与目录不一致时以目录为准
    process.env.APP = 'beauty';
    expect(resolveAppByDir('apps/industry').id).toBe('industry');
  });
});

describe('check-app-config 配置一致性检查', () => {
  const expectIssue = (issues: string[], re: RegExp) => {
    expect(issues.some((issue) => re.test(issue)), `问题列表应匹配 ${re}：${issues.join('\n')}`).toBe(true);
  };

  it('当前仓库注册表通过检查（dist 不存在也不误报）', () => {
    expect(checkAppConfig()).toEqual([]);
  });

  it('合法夹具通过，且 distDir 不要求预先存在', () => {
    const { repoRoot, app } = makeFixture();
    expect(checkAppConfig({ repoRoot, apps: [app] })).toEqual([]);
  });

  it('重复 id 报错，带 App ID 与路径', () => {
    const { repoRoot, app } = makeFixture();
    const issues = checkAppConfig({ repoRoot, apps: [app, { ...app, packageName: '@astro-framework/other' }] });
    expectIssue(issues, /\[industry\].*app-registry\.ts.*id.*重复/);
  });

  it('重复 pagesProject 报错，带 App ID 与 wrangler 路径', () => {
    const { repoRoot, app, write } = makeFixture();
    const other = makeFixture('demo');
    const demo = { ...other.app, pagesProject: 'industry' };
    write('apps/demo/wrangler.toml', `name = "industry"\npages_build_output_dir = "dist"\n\n[[d1_databases]]\nbinding = "DB"\n`);
    fs.cpSync(path.join(other.repoRoot, 'apps/demo'), path.join(repoRoot, 'apps/demo'), { recursive: true });
    fs.copyFileSync(path.join(other.repoRoot, 'apps/demo/wrangler.toml'), path.join(repoRoot, 'apps/demo/wrangler.toml'));
    const issues = checkAppConfig({ repoRoot, apps: [app, demo] });
    expectIssue(issues, /\[demo\].*wrangler\.toml.*pagesProject.*重复/);
  });

  it('非法 id（如连字符开头）报错', () => {
    const { repoRoot, app } = makeFixture('industry');
    const bad = { ...app, id: '-bad', dir: 'apps/-bad' };
    fs.cpSync(path.join(repoRoot, 'apps/industry'), path.join(repoRoot, 'apps/-bad'), { recursive: true });
    const issues = checkAppConfig({ repoRoot, apps: [app, bad] });
    expectIssue(issues, /\[-bad\].*id/);
  });

  it('缺失目录报错，带 App ID 与路径', () => {
    const { repoRoot, app } = makeFixture();
    fs.rmSync(path.join(repoRoot, 'apps/industry/content'), { recursive: true, force: true });
    const issues = checkAppConfig({ repoRoot, apps: [app] });
    expectIssue(issues, /\[industry\] apps\/industry\/content: 路径不存在/);
  });

  it('workspace name 不一致报错', () => {
    const { repoRoot, app, write } = makeFixture();
    write('apps/industry/package.json', JSON.stringify({ name: '@astro-framework/wrong' }));
    const issues = checkAppConfig({ repoRoot, apps: [app] });
    expectIssue(issues, /\[industry\] apps\/industry\/package\.json: name「@astro-framework\/wrong」/);
  });

  it('wrangler 项目名不一致报错', () => {
    const { repoRoot, app, write } = makeFixture();
    write(
      'apps/industry/wrangler.toml',
      `name = "other-project"\npages_build_output_dir = "dist"\n\n[[d1_databases]]\nbinding = "DB"\n`
    );
    const issues = checkAppConfig({ repoRoot, apps: [app] });
    expectIssue(issues, /\[industry\] apps\/industry\/wrangler\.toml: name「other-project」与 registry pagesProject/);
  });

  it('多个 default 报错，且默认 app 必须是 industry', () => {
    const { repoRoot, app } = makeFixture();
    const other = makeFixture('demo');
    fs.cpSync(path.join(other.repoRoot, 'apps/demo'), path.join(repoRoot, 'apps/demo'), { recursive: true });
    const demo = { ...other.app, default: true };
    const issues = checkAppConfig({ repoRoot, apps: [app, demo] });
    expectIssue(issues, /只能有一个 default/);
  });

  it('D1 绑定必须唯一且为 DB', () => {
    const { repoRoot, app, write } = makeFixture();
    write(
      'apps/industry/wrangler.toml',
      `name = "industry"\npages_build_output_dir = "dist"\n\n[[d1_databases]]\nbinding = "OTHER"\n`
    );
    const issues = checkAppConfig({ repoRoot, apps: [app] });
    expectIssue(issues, /D1 binding 必须为 "DB"/);
  });

  it('解析 wrangler.toml 时忽略注释与引号内 #', () => {
    const parsed = parseWranglerToml(
      `# name = "commented"\nname = "demo" # trailing\npages_build_output_dir = "dist"\n[[d1_databases]]\nbinding = "DB"\n`
    );
    expect(parsed.top.name).toBe('demo');
    expect(parsed.top.pages_build_output_dir).toBe('dist');
    expect(parsed.d1Bindings).toEqual([{ binding: 'DB' }]);
  });
});
