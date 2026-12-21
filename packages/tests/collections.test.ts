import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT_COLLECTIONS, SECTION_COLLECTIONS, MODEL_SEGMENT } from '@astro-framework/core';
import { appIds, resolveApp } from '@astro-framework/core/app-registry';

const REPO = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

describe('框架集合与路由段常量', () => {
  it('8 个集合名唯一且都是 section 的超集', () => {
    expect(new Set(CONTENT_COLLECTIONS).size).toBe(CONTENT_COLLECTIONS.length);
    for (const c of SECTION_COLLECTIONS) expect(CONTENT_COLLECTIONS).toContain(c);
    expect(SECTION_COLLECTIONS).not.toContain('models');
    expect(SECTION_COLLECTIONS).not.toContain('categories');
  });

  it('每个 app 的型号旧路径迁移 segment 与 MODEL_SEGMENT 一致', () => {
    for (const id of appIds()) {
      const configFile = path.join(REPO, resolveApp(id).dir, 'content/config/vertical.json');
      const config = JSON.parse(fs.readFileSync(configFile, 'utf8')) as {
        migrations: Array<{ kind: string; collection?: string; segment?: string }>;
      };
      const modelMigration = config.migrations.find(
        (m) => m.kind === 'flattenChildSegment' && m.collection === 'models'
      );
      if (modelMigration) {
        expect(modelMigration.segment, `${id} migrations`).toBe(MODEL_SEGMENT);
      }
    }
  });
});
