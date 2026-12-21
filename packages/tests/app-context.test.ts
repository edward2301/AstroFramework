/**
 * `--app` 参数解析的唯一实现（shared/app-context.mjs）。
 *
 * 这里锁定三条语义，脚本与 run.mjs 都依赖它们：
 *   1. `--app <id>` 与 `--app=<id>` 等价；
 *   2. 缺值（含后面直接跟另一个开关）必须抛错，不能静默回落到默认 app ——
 *      否则 `npm run check:redirects -- --app` 会去查错站；
 *   3. 优先级：`--app` > APP env > 默认 app。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appFromArgv,
  cliAppContext,
  loadAppModules,
  loadIndustry,
  stripAppArgs,
} from '../tooling/shared/app-context.mjs';

const originalApp = process.env.APP;
afterEach(() => {
  if (originalApp === undefined) delete process.env.APP;
  else process.env.APP = originalApp;
});

describe('appFromArgv', () => {
  it('未指定时返回 undefined，交给 env / 默认 app', () => {
    expect(appFromArgv([])).toBeUndefined();
    expect(appFromArgv(['--strict'])).toBeUndefined();
  });

  it('支持 --app <id> 与 --app=<id>，且位置无关', () => {
    expect(appFromArgv(['--app', 'beauty'])).toBe('beauty');
    expect(appFromArgv(['--app=beauty'])).toBe('beauty');
    expect(appFromArgv(['390', '--app', 'beauty'])).toBe('beauty');
    expect(appFromArgv(['--base', 'https://x.test', '--app', 'beauty'])).toBe('beauty');
  });

  it('缺值直接抛错，不静默回落', () => {
    expect(() => appFromArgv(['--app'])).toThrow(/缺少参数/);
    expect(() => appFromArgv(['--app', '--strict'])).toThrow(/缺少参数/);
    expect(() => appFromArgv(['--app='])).toThrow(/缺少参数/);
  });
});

describe('stripAppArgs', () => {
  it('摘掉 --app 及其取值，保留其它参数', () => {
    expect(stripAppArgs(['--app', 'beauty', '390'])).toEqual(['390']);
    expect(stripAppArgs(['--app=beauty', '390'])).toEqual(['390']);
    expect(stripAppArgs(['390', '--app', 'beauty'])).toEqual(['390']);
    expect(stripAppArgs(['--app', 'beauty', '--', '390'])).toEqual(['390']);
    expect(stripAppArgs(['--', '390'])).toEqual(['390']);
    expect(stripAppArgs(['--strict'])).toEqual(['--strict']);
  });
});

describe('cliAppContext', () => {
  it('--app 优先于 APP env 与默认 app', () => {
    process.env.APP = 'industry';
    expect(cliAppContext(['--app', 'beauty']).app.id).toBe('beauty');
  });

  it('没有 --app 时读 APP env，再缺省用默认 app', () => {
    process.env.APP = 'beauty';
    expect(cliAppContext([]).app.id).toBe('beauty');

    delete process.env.APP;
    expect(cliAppContext([]).app.id).toBe('industry');
  });

  it('参数错误收敛成一行提示并以退出码 2 结束（不打印堆栈）', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`exit:${code}`);
    }) as never);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => cliAppContext(['--app', 'does-not-exist'])).toThrow(/exit:2/);
    expect(String(error.mock.calls[0]?.[0])).toMatch(/未知 app/);

    expect(() => cliAppContext(['--app'])).toThrow(/exit:2/);
    expect(String(error.mock.calls[1]?.[0])).toMatch(/--app 缺少参数/);

    exit.mockRestore();
    error.mockRestore();
  });

  it('返回的路径随 app 变化（dist / 内容树不再是默认 app）', () => {
    const other = cliAppContext(['--app', 'beauty']);
    expect(other.distDir.replace(/\\/g, '/')).toMatch(/apps\/beauty\/dist$/);
    expect(other.contentDir.replace(/\\/g, '/')).toMatch(/apps\/beauty\/content$/);
  });
});

describe('loadIndustry', () => {
  it('缺少 ctx 直接报错，不静默读 APP env', async () => {
    process.env.APP = 'beauty';
    // 故意不传 ctx（签名要求必传，这里绕过类型检查以验证运行期守卫）
    await expect(loadIndustry(undefined as never)).rejects.toThrow(/显式 app 上下文/);
  });

  it('按传入的 ctx 加载该 app 的配置（不是默认 app 的）', async () => {
    const site = await loadIndustry(cliAppContext(['--app', 'industry']));
    const other = await loadIndustry(cliAppContext(['--app', 'beauty']));
    expect(site.INDUSTRY.placeholders[0].file).toContain('apps/industry/');
    expect(other.INDUSTRY.placeholders[0].file).toContain('apps/beauty/');
  });
});

describe('loadAppModules', () => {
  it('缺少 ctx 直接报错，不静默读 APP env', async () => {
    process.env.APP = 'beauty';
    // 同上：绕过类型检查，验证运行期守卫
    await expect(loadAppModules(undefined as never)).rejects.toThrow(/显式 app 上下文/);
  });

  it('按传入的 ctx 加载该 app 的模块集', async () => {
    const other = await loadAppModules(cliAppContext(['--app', 'beauty']));
    expect(other.INDUSTRY.placeholders[0].file).toContain('apps/beauty/');
    expect(typeof other.applyTitleSuffix).toBe('function');
    expect(other.PAGES.home.layout).toBe('home');
  });
});

/**
 * 防回归：tooling 里不允许再出现 `getAppContext()`（不带参数）。
 * 不带参数 = 读 APP env → 默认 app，正是「`--app beauty` 却查了默认 app」的成因。
 * CLI 分支用 cliAppContext()，需要显式 app 的地方传 id。
 */
describe('tooling 不再使用隐式默认 app', () => {
  const REPO = fileURLToPath(new URL('../..', import.meta.url));

  const stripComments = (source: string) =>
    source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');

  const walkMjs = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walkMjs(full);
      return entry.isFile() && entry.name.endsWith('.mjs') ? [full] : [];
    });

  it('packages/tooling 下没有 getAppContext() 空调用', () => {
    const offenders = walkMjs(path.join(REPO, 'packages/tooling'))
      .filter((file) => /getAppContext\(\s*\)/.test(stripComments(fs.readFileSync(file, 'utf8'))))
      .map((file) => path.relative(REPO, file).replace(/\\/g, '/'));
    expect(offenders).toEqual([]);
  });
});
