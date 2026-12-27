import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const ASTRO_VERSION = JSON.parse(
  fs.readFileSync(path.join(REPO, 'node_modules/astro/package.json'), 'utf8')
).version as string;

describe('run.mjs CLI 参数透传', () => {
  it('透传 -- 之后的额外参数，并由 run.mjs 消费 --app', () => {
    const out = execFileSync(
      process.execPath,
      ['packages/tooling/run.mjs', 'astro', '--app', 'beauty', '--version'],
      { cwd: REPO, encoding: 'utf8' }
    );
    expect(out).toContain('→ beauty');
    expect(out).toContain(ASTRO_VERSION);
  }, 30000);
});
