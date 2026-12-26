import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

type Settings = {
  permissions: { deny: string[]; additionalDirectories: string[]; defaultMode: string };
  hooks: { PreToolUse: { matcher: string; hooks: { type: string; command: string }[] }[] };
  skillOverrides: Record<string, string>;
};

function read(rel: string): Settings {
  return JSON.parse(readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
}

const beauty = read('apps/beauty/.claude/settings.json');
const industry = read('apps/industry/.claude/settings.json');

describe('app settings 护栏配置一致性', () => {
  it('两份文件除「对方 app」路径外完全一致', () => {
    const norm = (a: string[]) => a.map((r) => r.replace(/apps\/(beauty|industry)/g, 'apps/<OTHER>'));
    expect(norm(beauty.permissions.deny)).toEqual(norm(industry.permissions.deny));
    expect(beauty.skillOverrides).toEqual(industry.skillOverrides);
    expect(beauty.hooks).toEqual(industry.hooks);
    expect(beauty.permissions.additionalDirectories).toEqual(industry.permissions.additionalDirectories);
  });

  it('deny 全为 Claude Code 规范的 Edit(**) 规则（Edit 覆盖 Write/NotebookEdit，不写已移除的 MultiEdit）', () => {
    for (const s of [beauty, industry]) {
      for (const rule of s.permissions.deny) {
        expect(rule, `失效写法：${rule}`).toMatch(/^Edit\(\*\*\//);
      }
    }
  });

  it('beauty 挡 industry、industry 挡 beauty', () => {
    expect(beauty.permissions.deny.some((r) => r.includes('apps/industry/**'))).toBe(true);
    expect(beauty.permissions.deny.some((r) => r.includes('apps/beauty/**'))).toBe(false);
    expect(industry.permissions.deny.some((r) => r.includes('apps/beauty/**'))).toBe(true);
    expect(industry.permissions.deny.some((r) => r.includes('apps/industry/**'))).toBe(false);
  });

  it('覆盖共享底座与根目录类', () => {
    for (const s of [beauty, industry]) {
      for (const dir of ['packages', '.claude', '.github', 'docs', 'ops', 'templates', '.vscode']) {
        expect(s.permissions.deny.some((r) => r.includes(`**/${dir}/**`)), `缺少 ${dir}`).toBe(true);
      }
    }
  });

  it('skillOverrides 的 7 个键都对应真实存在的 skill', () => {
    const skillsDir = path.join(REPO_ROOT, '.claude/skills');
    const real = new Set(readdirSync(skillsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(path.join(skillsDir, e.name, 'SKILL.md')))
      .map((e) => e.name));
    const keys = Object.keys(beauty.skillOverrides);
    expect(keys).toHaveLength(7);
    for (const k of keys) {
      expect(real.has(k), `skillOverrides 指向不存在的 skill：${k}`).toBe(true);
      expect(beauty.skillOverrides[k]).toBe('off');
    }
  });

  it('hook 注册正确且指向存在的脚本', () => {
    for (const s of [beauty, industry]) {
      const pre = s.hooks.PreToolUse;
      expect(pre).toHaveLength(1);
      expect(pre[0].matcher).toBe('^(Edit|Write|NotebookEdit|Bash|mcp__.*)$');
      expect(pre[0].hooks[0].type).toBe('command');
      expect(pre[0].hooks[0].command).toBe('node "${CLAUDE_PROJECT_DIR}/../../packages/tooling/hooks/guard-scaffold-write.mjs"');
    }
    expect(existsSync(path.join(REPO_ROOT, 'packages/tooling/hooks/guard-scaffold-write.mjs'))).toBe(true);
  });

  it('app 内不存在 docs/ops/templates/.vscode 目录（deny 不误拦自己 app）', () => {
    for (const d of ['apps/beauty', 'apps/industry']) {
      for (const name of ['docs', 'ops', 'templates', '.vscode']) {
        expect(existsSync(path.join(REPO_ROOT, d, name)), `${d}/${name} 存在会使 deny 误拦自己 app`).toBe(false);
      }
    }
  });
});
