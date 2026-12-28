import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

type PermissionRule = { action: string; resource: string; effect: string };
type OpenCodeConfig = { $schema?: string; instructions?: string[]; permissions?: PermissionRule[] };

function read(rel: string): OpenCodeConfig {
  return JSON.parse(readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
}

const root = read('opencode.json');
const beauty = read('apps/beauty/opencode.json');
const industry = read('apps/industry/opencode.json');
const apps = [beauty, industry];
const rules = (s: OpenCodeConfig) => s.permissions ?? [];
const editRules = (s: OpenCodeConfig) => rules(s).filter((r) => r.action === 'edit');
const skillRules = (s: OpenCodeConfig) => rules(s).filter((r) => r.action === 'skill');
const externalRules = (s: OpenCodeConfig) => rules(s).filter((r) => r.action === 'external_directory');

/** OpenCode 权限通配：整串匹配，`*` 匹配任意字符（含 `/`），`?` 匹配单字符。 */
function matchesRule(resource: string, pattern: string): boolean {
  const source = pattern
    .replace(/\\/g, '/')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${source}$`).test(resource.replace(/\\/g, '/'));
}

function editDenied(config: OpenCodeConfig, resource: string): boolean {
  return editRules(config).some((rule) => matchesRule(resource, rule.resource));
}

const ADMIN_SKILLS = [
  'add-app', 'add-industry', 'add-locale', 'framework-arch',
  'deploy-ops', 'doc-sync', 'validate-fix',
];

describe('OpenCode 护栏配置一致性', () => {
  it('根 opencode.json 只加载规则，不放宽泛拒绝（否则根管理员会话被限制）', () => {
    expect(root.$schema).toBe('https://opencode.ai/config.json');
    expect(root.instructions).toEqual(['.opencode/rules/*.md']);
    expect(rules(root)).toEqual([]);
  });

  it('两份 app 配置除「对方 app」路径外完全一致', () => {
    const norm = (s: OpenCodeConfig) =>
      rules(s).map((r) => ({
        ...r,
        resource: r.resource
          .replace(/\*\*\/apps\/(beauty|industry)/g, '**/apps/<OTHER>')
          .replace(/\.\.\/(beauty|industry)/g, '../<OTHER>'),
      }));
    expect(norm(beauty)).toEqual(norm(industry));
  });

  it('所有规则均为合法 OpenCode 权限形态', () => {
    for (const s of apps) {
      expect(Array.isArray(s.permissions)).toBe(true);
      for (const rule of rules(s)) {
        expect(['edit', 'skill', 'external_directory']).toContain(rule.action);
        if (rule.action === 'external_directory') {
          expect(rule.effect).toBe('ask');
        } else {
          expect(rule.effect).toBe('deny');
        }
        expect(typeof rule.resource).toBe('string');
        expect(rule.resource.length).toBeGreaterThan(0);
      }
    }
  });

  it('仓库外目录访问需审批', () => {
    for (const s of apps) {
      expect(externalRules(s)).toEqual([
        { action: 'external_directory', resource: '*', effect: 'ask' },
      ]);
    }
  });

  it('beauty 挡 industry、industry 挡 beauty，且不挡自己 app', () => {
    expect(editRules(beauty).some((r) => r.resource === '**/apps/industry/**')).toBe(true);
    expect(editRules(beauty).some((r) => r.resource === '../industry/**')).toBe(true);
    expect(editRules(beauty).some((r) => r.resource.includes('apps/beauty'))).toBe(false);
    expect(editRules(beauty).some((r) => r.resource.includes('../beauty'))).toBe(false);
    expect(editRules(industry).some((r) => r.resource === '**/apps/beauty/**')).toBe(true);
    expect(editRules(industry).some((r) => r.resource === '../beauty/**')).toBe(true);
    expect(editRules(industry).some((r) => r.resource.includes('apps/industry'))).toBe(false);
    expect(editRules(industry).some((r) => r.resource.includes('../industry'))).toBe(false);
  });

  it('覆盖共享底座、根目录类与自身 OpenCode 配置', () => {
    const dirs = ['packages', '.opencode', '.claude', '.github', 'docs', 'ops', 'templates', '.vscode'];
    const files = ['opencode.json', 'opencode.jsonc', 'AGENTS.md'];
    for (const s of apps) {
      for (const dir of dirs) {
        expect(editRules(s).some((r) => r.resource === `**/${dir}/**`), `缺少目录 ${dir}`).toBe(true);
      }
      for (const file of files) {
        expect(editRules(s).some((r) => r.resource === `**/${file}`), `缺少文件 ${file}`).toBe(true);
      }
    }
  });

  it('edit deny 能命中当前 Location 的相对资源路径', () => {
    const cases = [
      { name: 'beauty', config: beauty, otherApp: '../industry' },
      { name: 'industry', config: industry, otherApp: '../beauty' },
    ];
    for (const { name, config, otherApp } of cases) {
      const denied = [
        'opencode.json',
        'opencode.jsonc',
        'AGENTS.md',
        '.opencode/plugins/x.js',
        '.claude/skills/x/SKILL.md',
        `${otherApp}/src/x.ts`,
        '../../packages/core/x.ts',
        '../../opencode.json',
        '../../.opencode/rules/architecture.md',
        '../../docs/x.md',
      ];
      for (const resource of denied) {
        expect(editDenied(config, resource), `${name} 未拒绝 ${resource}`).toBe(true);
      }
      for (const resource of ['src/index.astro', 'src/styles/tokens.css', 'content/index.json']) {
        expect(editDenied(config, resource), `${name} 误拒绝自己 app 的 ${resource}`).toBe(false);
      }
    }
  });

  it('7 个管理员技能 skill deny 与真实存在的 skill 一致', () => {
    const skillsDir = path.join(REPO_ROOT, '.opencode/skills');
    const real = new Set(readdirSync(skillsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(path.join(skillsDir, e.name, 'SKILL.md')))
      .map((e) => e.name));
    for (const s of apps) {
      const names = skillRules(s).map((r) => r.resource).sort();
      expect(names).toEqual([...ADMIN_SKILLS].sort());
      for (const k of names) {
        expect(real.has(k), `skill deny 指向不存在的 skill：${k}`).toBe(true);
      }
    }
  });

  it('根插件与共享护栏脚本存在且可导入', async () => {
    const pluginPath = path.join(REPO_ROOT, '.opencode/plugins/guard-scaffold-write.js');
    expect(existsSync(pluginPath)).toBe(true);
    expect(existsSync(path.join(REPO_ROOT, 'packages/tooling/shared/guard-scaffold-write.mjs'))).toBe(true);
    const mod = await import(pathToFileURL(pluginPath).href);
    expect(mod.default?.id).toBe('guard-scaffold-write');
    expect(typeof mod.default?.setup).toBe('function');
  });

  it('旧 Claude Code 协作层不再存在', () => {
    expect(existsSync(path.join(REPO_ROOT, '.claude'))).toBe(false);
    expect(existsSync(path.join(REPO_ROOT, 'CLAUDE.md'))).toBe(false);
    expect(existsSync(path.join(REPO_ROOT, 'apps/beauty/.claude'))).toBe(false);
    expect(existsSync(path.join(REPO_ROOT, 'apps/industry/.claude'))).toBe(false);
    expect(existsSync(path.join(REPO_ROOT, 'packages/tooling/hooks/guard-scaffold-write.mjs'))).toBe(false);
  });

  it('app 内不存在 docs/ops/templates/.vscode 目录（deny 不误拦自己 app）', () => {
    for (const d of ['apps/beauty', 'apps/industry']) {
      for (const name of ['docs', 'ops', 'templates', '.vscode']) {
        expect(existsSync(path.join(REPO_ROOT, d, name)), `${d}/${name} 存在会使 deny 误拦自己 app`).toBe(false);
      }
    }
  });
});
