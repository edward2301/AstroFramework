import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS, appIds } from '@astro-framework/core/app-registry';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

/**
 * 通用 app 骨架断言：每个已登记 app 都必须具备最小可构建结构。
 * app 清单与配置一致性由 check-doc-sync #8/#10/#11 统一校验，这里只保留独有覆盖。
 */
describe('app 骨架（遍历所有已登记 app）', () => {
  it('appIds 与 APPS 一致且非空', () => {
    expect(appIds().length).toBe(APPS.length);
    expect(appIds().length).toBeGreaterThan(0);
  });

  for (const app of APPS) {
    it(`${app.id}：内容根存在`, () => {
      expect(fs.existsSync(path.join(REPO, app.contentDir))).toBe(true);
    });
  }

  /**
   * 每 app 独立 D1：共用 database_id 会让两个站的询盘写进同一张表，
   * 且 ops/setup-cloudflare.sh 遇到非全零 id 会跳过建库，不会自愈。
   */
  it('各 app 的 D1 database_id（含 preview）互不重复（占位 id 除外）', () => {
    const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
    const ids = APPS.flatMap((app) => {
      const toml = fs.readFileSync(path.join(REPO, app.wranglerConfig), 'utf8');
      const found = [...toml.matchAll(/^\s*database_id\s*=\s*"([^"]*)"/gm)].map((m) => m[1]);
      expect(found.length, `${app.id} 缺少 database_id`).toBeGreaterThan(0);
      return found.map((id, i) => ({ app: `${app.id}#${i}`, id }));
    });
    const real = ids.filter((x) => x.id !== PLACEHOLDER).map((x) => x.id);
    expect(new Set(real).size, `database_id 被多个 app 复用：${real.join(', ')}`).toBe(real.length);
  });
});
