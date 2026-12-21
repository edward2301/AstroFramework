import { describe, expect, it } from 'vitest';
import {
  EXPECTED_SECRET_NAMES,
  findSecretVarConflicts,
} from '../tooling/shared/secrets-hygiene.mjs';

describe('wrangler Secrets 绑定卫生', () => {
  it('五个运行期敏感键都在期望清单里', () => {
    expect(EXPECTED_SECRET_NAMES).toEqual([
      'TURNSTILE_SECRET',
      'CF_EMAIL_TOKEN',
      'CF_ACCOUNT_ID',
      'MAIL_FROM',
      'MAIL_TO',
    ]);
  });

  it('抓得到 [vars] 里的同名键，并给出行号', () => {
    const toml = [
      '[vars]',
      'FOO = "x"',
      'TURNSTILE_SECRET = ""',
      '',
      '[[d1_databases]]',
      'binding = "DB"',
      'MAIL_TO = "should-not-count"',
    ].join('\n');
    expect(findSecretVarConflicts(toml)).toEqual([{ name: 'TURNSTILE_SECRET', line: 3 }]);
  });

  it('注释里的同名键与段外键不误报', () => {
    const toml = [
      '# TURNSTILE_SECRET = ""',
      'CF_EMAIL_TOKEN = "outside-vars"',
      '[vars]',
      'OTHER = "x"',
      '# MAIL_FROM = ""',
    ].join('\n');
    expect(findSecretVarConflicts(toml)).toEqual([]);
  });
});
