import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addDenyRulesToExistingOpencode,
  generateApp,
  listIndustryTemplates,
} from '../tooling/add-app.mjs';
import { buildIndustry } from '@astro-framework/core/industry-loader';
import { checkNewApp } from '../tooling/check-new-app.mjs';

const TOOL_TEMPLATES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../tooling/app-templates'
);

const tempRoots: string[] = [];
afterEach(() => {
  while (tempRoots.length) fs.rmSync(tempRoots.pop()!, { recursive: true, force: true });
});

const industryApp = {
  id: 'industry',
  packageName: '@astro-framework/industry',
  dir: 'apps/industry',
  srcDir: 'apps/industry/src',
  publicDir: 'apps/industry/public',
  functionsDir: 'apps/industry/functions',
  contentDir: 'apps/industry/content',
  industryConfig: 'apps/industry/content/config/vertical.json',
  wranglerConfig: 'apps/industry/wrangler.toml',
  pagesProject: 'industry',
  distDir: 'apps/industry/dist',
  default: true,
};

function snapshot(root: string) {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out[`${path.relative(root, full)}/`] = '<dir>';
        walk(full);
      } else {
        out[path.relative(root, full)] = fs.readFileSync(full).toString('base64');
      }
    }
  };
  walk(root);
  return out;
}

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'add-app-test-'));
  tempRoots.push(root);
  const write = (rel: string, content: string) => {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  };
  write('package.json', JSON.stringify({ name: 'root', private: true, version: '0.1.2', workspaces: ['apps/*', 'packages/*'] }));
  write('package-lock.json', JSON.stringify({ name: 'root', version: '0.1.2', lockfileVersion: 3, packages: {} }));
  write(
    'packages/core/src/app-registry.ts',
    `export interface AppDef { id: string }\nexport const APPS: readonly AppDef[] = [\n  {\n    id: 'industry',\n    packageName: '@astro-framework/industry',\n    dir: 'apps/industry',\n    srcDir: 'apps/industry/src',\n    publicDir: 'apps/industry/public',\n    functionsDir: 'apps/industry/functions',\n    contentDir: 'apps/industry/content',\n    industryConfig: 'apps/industry/content/config/vertical.json',\n    wranglerConfig: 'apps/industry/wrangler.toml',\n    pagesProject: 'industry',\n    distDir: 'apps/industry/dist',\n    default: true,\n  },\n] as const;\n`
  );
  write('apps/industry/package.json', JSON.stringify({ name: '@astro-framework/industry', version: '0.1.2' }));
  write('apps/industry/astro.config.mjs', '// fixture\n');
  write('apps/industry/tsconfig.json', '{}\n');
  write(
    'apps/industry/wrangler.toml',
    'name = "industry"\npages_build_output_dir = "dist"\n\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "industry"\ndatabase_id = "00000000-0000-0000-0000-000000000000"\n'
  );
  write(
    'apps/industry/opencode.json',
    JSON.stringify(
      {
        $schema: 'https://opencode.ai/config.json',
        permissions: [
          { action: 'edit', resource: '**/packages/**', effect: 'deny' },
          { action: 'edit', resource: '.opencode/**', effect: 'deny' },
          { action: 'external_directory', resource: '*', effect: 'ask' },
        ],
      },
      null,
      2
    ) + '\n'
  );
  write('apps/industry/src/content.config.ts', '// apps/__APP_ID__/\nexport const collections = {};\n');
  write('apps/industry/src/lib/example.ts', 'export const x = 1;\n');
  write('apps/industry/functions/api/inquiry.ts', 'export const onRequestPost = () => new Response("ok");\n');
  write('apps/industry/public/_headers', '/*\n  X-Content-Type-Options: nosniff\n');
  write('apps/industry/public/_redirects', '/404.html / 301\n');
  write('apps/industry/public/favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  write('apps/industry/content/config/vertical.json', '{}');
  return { root, write };
}

const baseOptions = {
  id: 'demo-shop',
  name: 'Demo Shop',
  template: 'industrial',
};

describe('add-app 生成器', () => {
  it('可发现 industrial 与 beauty 行业模板', () => {
    expect(listIndustryTemplates()).toEqual(['beauty', 'industrial']);
  });

  it('行业模板目录可解析且 vertical.json 通过行业配置加载器', () => {
    for (const tpl of ['industrial', 'beauty']) {
      const dir = path.join(TOOL_TEMPLATES, 'industries', tpl);
      const info = JSON.parse(fs.readFileSync(path.join(dir, 'industry.json'), 'utf8'));
      expect(info.id).toBe(tpl);
      expect(fs.existsSync(path.join(dir, info.verticalConfig))).toBe(true);
      for (const rel of ['README.md', 'seed/dict/common.json', 'seed/dict/domain.json', 'seed/data/about/about.json']) {
        expect(fs.existsSync(path.join(dir, rel)), `${tpl}/${rel} 缺失`).toBe(true);
      }
      const vertical = fs
        .readFileSync(path.join(dir, info.verticalConfig), 'utf8')
        .split('__APP_ID__')
        .join(`demo-${tpl}`);
      const parsed = buildIndustry(JSON.parse(vertical));
      expect(parsed.id).toBeTruthy();
      expect(parsed.placeholders.every((p: { file: string }) => p.file.startsWith('apps/'))).toBe(true);
    }
  });

  it('dry-run 不修改任何文件，并列出将创建/修改的清单', () => {
    const { root } = makeRepo();
    const before = snapshot(root);
    const logs: string[] = [];
    const result = generateApp({
      repoRoot: root,
      apps: [industryApp],
      ...baseOptions,
      dryRun: true,
      log: (line: string) => logs.push(line),
    });
    expect(result.dryRun).toBe(true);
    expect(result.files).toContain('apps/demo-shop/package.json');
    expect(result.files).toContain('apps/demo-shop/src/content.config.ts');
    expect(result.modified).toContain('packages/core/src/app-registry.ts');
    expect(result.modified).toContain('apps/industry/opencode.json');
    expect(logs.join('\n')).toContain('dry-run');
    expect(snapshot(root)).toEqual(before);
  });

  it('正式生成：身份替换、占位 D1、registry/opencode/lockfile 同步', () => {
    const { root, write } = makeRepo();
    const lockCalls: string[] = [];
    const result = generateApp({
      repoRoot: root,
      apps: [industryApp],
      ...baseOptions,
      log: () => {},
      updateLockfile: (repoRoot: string) => {
        lockCalls.push(repoRoot);
        write('package-lock.json', JSON.stringify({ name: 'root', version: '0.1.2', lockfileVersion: 3, packages: { 'apps/demo-shop': { version: '0.1.2' } } }));
      },
    });
    expect(result.dryRun).toBe(false);
    expect(lockCalls).toEqual([root]);

    const appRoot = path.join(root, 'apps/demo-shop');
    expect(fs.existsSync(path.join(appRoot, 'package.json'))).toBe(true);
    const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
    expect(pkg.name).toBe('@astro-framework/demo-shop');
    expect(pkg.version).toBe('0.1.2');

    const wrangler = fs.readFileSync(path.join(appRoot, 'wrangler.toml'), 'utf8');
    expect(wrangler).toContain('name = "demo-shop"');
    expect(wrangler).toContain('pages_build_output_dir = "dist"');
    expect(wrangler).toContain('database_id = "00000000-0000-0000-0000-000000000000"');
    expect(wrangler).toContain('binding = "DB"');
    expect(wrangler.match(/database_id\s*=\s*"([^"]+)"/)?.[1]).toBe('00000000-0000-0000-0000-000000000000');
    expect(wrangler).toContain('https://demo-shop.pages.dev');

    const site = JSON.parse(fs.readFileSync(path.join(appRoot, 'content/config/site.json'), 'utf8'));
    expect(site.name).toBe('Demo Shop');
    expect(site.noindex).toBe(true);
    const org = JSON.parse(fs.readFileSync(path.join(appRoot, 'content/config/organization.json'), 'utf8'));
    expect(org.name).toContain('Demo Shop');
    expect(org.contactPoint.email).toBe('sales@demo-shop.invalid');

    const contentConfig = fs.readFileSync(path.join(appRoot, 'src/content.config.ts'), 'utf8');
    expect(contentConfig).toContain('apps/demo-shop/');
    expect(contentConfig).not.toContain('__APP_ID__');

    // 新 App 拒绝既有 App，既有 App 拒绝新 App
    const newConfig = JSON.parse(fs.readFileSync(path.join(appRoot, 'opencode.json'), 'utf8'));
    const hasRule = (cfg: any, resource: string) =>
      cfg.permissions.some((r: any) => r.action === 'edit' && r.resource === resource && r.effect === 'deny');
    expect(hasRule(newConfig, '**/apps/industry/**')).toBe(true);
    expect(hasRule(newConfig, '../industry/**')).toBe(true);
    expect(newConfig.permissions.some((r: any) => r.resource.includes('apps/demo-shop'))).toBe(false);
    const oldConfig = JSON.parse(fs.readFileSync(path.join(root, 'apps/industry/opencode.json'), 'utf8'));
    expect(hasRule(oldConfig, '**/apps/demo-shop/**')).toBe(true);
    expect(hasRule(oldConfig, '../demo-shop/**')).toBe(true);

    const registry = fs.readFileSync(path.join(root, 'packages/core/src/app-registry.ts'), 'utf8');
    expect(registry).toContain("id: 'demo-shop'");
    expect(registry).toContain("pagesProject: 'demo-shop'");
    expect(registry.match(/id: 'demo-shop'/g)).toHaveLength(1);

    // 新 App 的全部文本文件不残留生成占位符
    for (const rel of result.files) {
      if (!/\.(json|toml|ts|astro|mjs|css|md|svg|txt)$/.test(rel)) continue;
      const text = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(text, `${rel} 残留占位符`).not.toMatch(/__APP_[A-Z0-9_]+__|__OTHER_APP_RULES__|__CONTACT_EMAIL__|__SITE_URL__|__PAGES_PROJECT__|__VERSION__/);
    }
  });

  it('支持 --domain 与 --pages-project，且不复制参考 App 的 content/data 业务内容', () => {
    const { root, write } = makeRepo();
    write('apps/industry/content/data/models/a1.json', '{"code":"A1"}');
    generateApp({
      repoRoot: root,
      apps: [industryApp],
      ...baseOptions,
      template: 'beauty',
      domain: 'shop.example.org',
      pagesProject: 'demo-prod',
      log: () => {},
      updateLockfile: () => {},
    });
    const appRoot = path.join(root, 'apps/demo-shop');
    expect(fs.existsSync(path.join(appRoot, 'content/data/models/a1.json'))).toBe(false);
    expect(fs.readFileSync(path.join(appRoot, 'wrangler.toml'), 'utf8')).toContain('name = "demo-prod"');
    expect(fs.readFileSync(path.join(appRoot, 'wrangler.toml'), 'utf8')).toContain('SITE_URL = "https://shop.example.org"');
    expect(fs.readFileSync(path.join(appRoot, 'astro.config.mjs'), 'utf8')).toContain('https://shop.example.org');
    expect(fs.readFileSync(path.join(appRoot, 'astro.config.mjs'), 'utf8')).not.toContain('__SITE_URL__');
  });

  it('重复生成失败且不覆盖已有文件', () => {
    const { root } = makeRepo();
    generateApp({ repoRoot: root, apps: [industryApp], ...baseOptions, log: () => {}, updateLockfile: () => {} });
    const pkgBefore = fs.readFileSync(path.join(root, 'apps/demo-shop/package.json'), 'utf8');
    expect(() =>
      generateApp({ repoRoot: root, apps: [industryApp], ...baseOptions, log: () => {}, updateLockfile: () => {} })
    ).toThrow(/已.*登记|已存在/);
    expect(fs.readFileSync(path.join(root, 'apps/demo-shop/package.json'), 'utf8')).toBe(pkgBefore);
  });

  it('生成中途 lockfile 失败时完整回滚 registry、opencode、lockfile 与目标目录', () => {
    const { root } = makeRepo();
    const before = snapshot(root);
    expect(() =>
      generateApp({
        repoRoot: root,
        apps: [industryApp],
        ...baseOptions,
        log: () => {},
        updateLockfile: () => {
          throw new Error('lockfile boom');
        },
      })
    ).toThrow(/lockfile boom/);
    expect(snapshot(root)).toEqual(before);
    expect(fs.existsSync(path.join(root, 'apps/demo-shop'))).toBe(false);
  });

  it('拒绝非法参数与冲突的 pagesProject', () => {
    const { root } = makeRepo();
    expect(() => generateApp({ repoRoot: root, apps: [industryApp], id: 'Bad_ID', name: 'x', template: 'industrial', log: () => {} })).toThrow(/--id/);
    expect(() => generateApp({ repoRoot: root, apps: [industryApp], id: '-demo', name: 'x', template: 'industrial', log: () => {} })).toThrow(/--id/);
    expect(() => generateApp({ repoRoot: root, apps: [industryApp], ...baseOptions, name: 'Bad "Name"', log: () => {} })).toThrow(/--name/);
    expect(() => generateApp({ repoRoot: root, apps: [industryApp], id: 'industry', name: 'x', template: 'industrial', log: () => {} })).toThrow(/已.*登记/);
    expect(() =>
      generateApp({ repoRoot: root, apps: [industryApp], ...baseOptions, pagesProject: 'industry', log: () => {} })
    ).toThrow(/pages-project/);
    expect(() => generateApp({ repoRoot: root, apps: [industryApp], ...baseOptions, template: 'nope', log: () => {} })).toThrow(/不存在/);
  });

  it('check-new-app 在沙盒验收生成器且不污染正式 apps/', () => {
    const logs: string[] = [];
    const result = checkNewApp({ log: (line: string) => logs.push(line) });
    expect(result.ok, result.issues.join('\n')).toBe(true);
    expect(logs.join('\n')).toContain('[check-new-app] 通过');
    const realAppDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../apps/scaffold-check');
    expect(fs.existsSync(realAppDir)).toBe(false);
  });

  it('追加既有 opencode 规则时保持 JSON 合法并拒绝重复追加', () => {
    const text = JSON.stringify(
      { permissions: [{ action: 'edit', resource: '**/packages/**', effect: 'deny' }] },
      null,
      2
    );
    const next = addDenyRulesToExistingOpencode(text, 'demo');
    const parsed = JSON.parse(next);
    expect(parsed.permissions.map((r: any) => r.resource)).toEqual([
      '**/packages/**',
      '**/apps/demo/**',
      '../demo/**',
    ]);
    expect(() => addDenyRulesToExistingOpencode(next, 'demo')).toThrow(/已包含/);
  });
});
