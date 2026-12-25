import { describe, expect, it } from 'vitest';
import {
  EXPECTED_SECRET_NAMES,
  findSecretVarConflicts,
  varsValue,
} from '../tooling/shared/secrets-hygiene.mjs';

describe('wrangler Secrets 绑定卫生', () => {
  it('运行时契约里的键都在期望清单里', () => {
    expect(EXPECTED_SECRET_NAMES).toEqual([
      'TURNSTILE_SECRET',
      'RATE_LIMIT_HMAC_SECRET',
      'TURNSTILE_EXPECTED_HOSTNAME',
      'TURNSTILE_EXPECTED_ACTION',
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

describe('wrangler [vars] 取值（varsValue）', () => {
  const toml = [
    'name = "demo"',
    '# [vars]',
    '# SITE_URL = "https://commented.example"',
    '[vars]',
    'SITE_URL = "https://industry.hsyxonline.top"',
    'OTHER = "x" # 行内注释',
    '',
    '[[d1_databases]]',
    'binding = "DB"',
    'SITE_URL = "https://outside.example"',
  ].join('\n');

  it('返回 [vars] 段内的双引号字符串值', () => {
    expect(varsValue(toml, 'SITE_URL')).toBe('https://industry.hsyxonline.top');
    expect(varsValue(toml, 'OTHER')).toBe('x');
  });

  it('段外声明、注释行与未声明的键不误取', () => {
    expect(varsValue(toml, 'MISSING')).toBeNull();
    expect(varsValue('[section]\nSITE_URL = "https://a.example"\n', 'SITE_URL')).toBeNull();
  });
});
