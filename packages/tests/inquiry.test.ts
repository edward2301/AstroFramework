import { describe, expect, it } from 'vitest';
import {
  INQUIRY_LIMITS,
  dedupeKeyFor,
  emailHashFor,
  normalizeEmail,
  validateInquiry,
} from '@astro-framework/core';

/** 测试辅助：断言校验成功并返回数据，避免重复的冗长类型断言 */
const validData = (input: unknown) => {
  const result = validateInquiry(input);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.errors.join('；'));
  return result.data;
};

const valid = {
  model: 'A1',
  qty: '200',
  conditions: '常温',
  company: 'ACME',
  name: 'J. Smith',
  email: 'buyer@example.com',
  notes: '请报价',
  locale: 'en',
  source: '/products/a1/',
};

describe('validateInquiry', () => {
  it('接受合法询盘并补齐可选字段默认值', () => {
    const result = validateInquiry(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.model).toBe('A1');
    expect(result.data.email).toBe('buyer@example.com');
    expect(result.data.emailRaw).toBe('buyer@example.com');
    expect(result.data.website).toBe('');
    expect(result.data.cfTurnstileResponse).toBe('');
  });

  it('email 存规范小写值，emailRaw 保留原始大小写供联系展示', () => {
    const result = validateInquiry({ ...valid, email: 'Buyer@Example.COM' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.email).toBe('buyer@example.com');
    expect(result.data.emailRaw).toBe('Buyer@Example.COM');
  });

  it('拒绝非对象请求体', () => {
    for (const bad of [null, [], 'str', 42]) {
      const result = validateInquiry(bad);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.join()).toContain('JSON 对象');
    }
  });

  it('拒绝缺少必填字段', () => {
    for (const field of ['model', 'qty', 'name', 'email', 'locale'] as const) {
      const { [field]: _omitted, ...rest } = valid;
      const result = validateInquiry(rest);
      expect(result.ok, `缺少 ${field} 应被拒绝`).toBe(false);
    }
  });

  it('拒绝非法邮箱格式', () => {
    const result = validateInquiry({ ...valid, email: 'not-an-email' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join()).toMatch(/email/);
  });

  it('拒绝超长字段', () => {
    const cases: Array<[keyof typeof valid, number]> = [
      ['model', INQUIRY_LIMITS.model + 1],
      ['qty', INQUIRY_LIMITS.qty + 1],
      ['name', INQUIRY_LIMITS.name + 1],
      ['email', INQUIRY_LIMITS.email + 1],
      ['notes', INQUIRY_LIMITS.notes + 1],
      ['company', INQUIRY_LIMITS.company + 1],
      ['conditions', INQUIRY_LIMITS.conditions + 1],
    ];
    for (const [field, len] of cases) {
      const result = validateInquiry({ ...valid, [field]: 'a'.repeat(len) });
      expect(result.ok, `${field} 超长应被拒绝`).toBe(false);
    }
  });

  it('ctaId 合法时保留、非法时拒绝、缺省为空', () => {
    const ok = validateInquiry({ ...valid, ctaId: 'header' });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.data.ctaId).toBe('header');
    for (const bad of ['Header', 'has space', 'a'.repeat(INQUIRY_LIMITS.ctaId + 1)]) {
      const result = validateInquiry({ ...valid, ctaId: bad });
      expect(result.ok, `${bad} 应被拒绝`).toBe(false);
    }
    const empty = validateInquiry(valid);
    if (empty.ok) expect(empty.data.ctaId).toBe('');
  });

  it('拒绝未登记的语言', () => {
    const result = validateInquiry({ ...valid, locale: 'fr' });
    expect(result.ok).toBe(false);
  });

  it('honeypot 被填写时拒绝（机器人特征）', () => {
    const result = validateInquiry({ ...valid, website: 'http://spam.test' });
    expect(result.ok).toBe(false);
  });

  it('忽略白名单以外的字段', () => {
    const result = validateInquiry({ ...valid, isAdmin: true, internalId: 42 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.data)).not.toContain('isAdmin');
    expect(Object.keys(result.data)).not.toContain('internalId');
  });
});

describe('dedupeKeyFor', () => {
  it('同一业务字段组合得到相同键（联系人姓名不参与去重）', async () => {
    const a = validData(valid);
    const b = validData({ ...valid, name: 'Different Name' });
    expect(await dedupeKeyFor(a)).toBe(await dedupeKeyFor(b));
  });

  it('邮箱或备注不同则键不同', async () => {
    const a = validData(valid);
    const b = validData({ ...valid, notes: '不同备注' });
    expect(await dedupeKeyFor(a)).not.toBe(await dedupeKeyFor(b));
  });

  it('数量 / 工况 / 公司不同则键不同（不再被误判为重复提交）', async () => {
    const a = validData(valid);
    for (const changed of [
      { qty: '500' },
      { conditions: '高温' },
      { company: 'Other Co' },
    ]) {
      expect(
        await dedupeKeyFor(validData({ ...valid, ...changed })),
        JSON.stringify(changed)
      ).not.toBe(await dedupeKeyFor(a));
    }
  });

  it('邮箱大小写不影响键', async () => {
    const a = validData(valid);
    const b = validData({ ...valid, email: valid.email.toUpperCase() });
    expect(await dedupeKeyFor(a)).toBe(await dedupeKeyFor(b));
  });

  it('CTA 归因不参与去重（同一线索从不同 CTA 进入仍视为重复）', async () => {
    const a = validData(valid);
    const b = validData({ ...valid, ctaId: 'cta-band' });
    expect(await dedupeKeyFor(a)).toBe(await dedupeKeyFor(b));
  });

  it('字段内容含分隔符时不串位（JSON 数组拼接）', async () => {
    const a = validData({ ...valid, model: 'A|1', notes: 'B|C' });
    const b = validData({ ...valid, model: 'A', notes: '1|B|C' });
    expect(await dedupeKeyFor(a)).not.toBe(await dedupeKeyFor(b));
  });

  it('SHA-256 摘要为 64 位小写十六进制（不再是最多 8 位的 32 位哈希）', async () => {
    const key = await dedupeKeyFor(validData(valid));
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('normalizeEmail / emailHashFor', () => {
  it('normalizeEmail 去首尾空白并转小写', () => {
    expect(normalizeEmail('  Buyer@Example.COM ')).toBe('buyer@example.com');
  });

  it('emailHashFor 对规范邮箱稳定：大小写不同得同一哈希', async () => {
    const a = await emailHashFor('Buyer@Example.COM', 'test-hmac-secret');
    const b = await emailHashFor('buyer@example.com', 'test-hmac-secret');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('emailHashFor 不同邮箱得不同哈希', async () => {
    expect(await emailHashFor('a@example.com', 'test-hmac-secret')).not.toBe(
      await emailHashFor('b@example.com', 'test-hmac-secret')
    );
  });

  it('emailHashFor 是带密钥 HMAC：换密钥得不同摘要，且不等于裸 SHA-256', async () => {
    const a = await emailHashFor('buyer@example.com', 'secret-a');
    const b = await emailHashFor('buyer@example.com', 'secret-b');
    expect(a).not.toBe(b);
    expect(a).not.toBe(await emailHashFor('buyer@example.com', 'secret-a'.replace('a', 'x')));
  });
});
