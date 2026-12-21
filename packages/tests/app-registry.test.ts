import { describe, expect, it, afterEach } from 'vitest';
import { APPS, resolveApp, resolveAppByDir, appIds } from '@astro-framework/core/app-registry';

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
