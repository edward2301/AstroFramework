import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as industryInquiry } from '../../apps/industry/functions/api/inquiry';
import { onRequestPost as beautyInquiry } from '../../apps/beauty/functions/api/inquiry';

describe('询盘入口共享实现', () => {
  it('两个 app 的 Pages Functions 入口均直接复用同一份 handler', () => {
    expect(industryInquiry).toBe(beautyInquiry);
    for (const app of ['industry', 'beauty']) {
      const src = readFileSync(new URL(`../../apps/${app}/functions/api/inquiry.ts`, import.meta.url), 'utf8');
      expect(src).toContain("export { onRequestPost } from '@astro-framework/inquiry/handler';");
    }
  });
});

const valid = {
  model: 'A1',
  qty: '200',
  company: 'ACME',
  name: 'J. Smith',
  email: 'buyer@example.com',
  notes: '请报价',
  locale: 'en',
  source: '/products/a1/',
  ctaId: 'header',
};

interface MockOptions {
  recentCount?: number;
  duplicate?: boolean;
  insertFail?: boolean;
}

/** 最小 D1 mock：记录 SQL 调用，返回可配置的限流/去重结果 */
function mockD1(options: MockOptions = {}) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const db = {
    prepare(sql: string) {
      let values: unknown[] = [];
      const stmt = {
        bind(...v: unknown[]) {
          values = v;
          return stmt;
        },
        async first() {
          // 限流已改为单条 UPSERT … RETURNING count：first() 返回 { count }
          if (sql.includes('RETURNING count')) {
            calls.push({ sql, values });
            return { count: options.recentCount ?? 1 };
          }
          return null;
        },
        async run() {
          calls.push({ sql, values });
          if (options.insertFail) return { success: false };
          // 原子去重语句下，重复提交表现为「语句执行成功但影响行数为 0」
          // 注意：D1 的受影响行数在 meta.changes，顶层没有 changes
          if (options.duplicate) return { success: true, meta: { changes: 0 } };
          return { success: true, meta: { changes: 1, last_row_id: 42 } };
        },
      };
      return stmt;
    },
  };
  return { db, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// 两 app 各自持有 Functions 入口、实现当前同源但独立演进：
// 同一组行为契约对两个入口分别执行，任一 app 单独退化都能被发现。
type InquiryHandler = typeof industryInquiry;

async function postImpl(
  handler: InquiryHandler,
  body: unknown,
  options: MockOptions = {},
  envOverrides: Record<string, string> = {},
  extraHeaders: Record<string, string> = {}
) {
  const { db, calls } = mockD1(options);
  const pending: Promise<unknown>[] = [];
  const context = {
    request: new Request('https://example.test/api/inquiry', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...extraHeaders },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    // 默认带本地 bypass（ENVIRONMENT=development + TURNSTILE_DEV_BYPASS=1）：
    // 非 Turnstile 用例聚焦限流/去重/邮件等行为，不必各自配 secret。
    // 需要断言 fail-closed 或生产绕过语义的用例通过 envOverrides 显式覆盖。
    env: {
      DB: db,
      ENVIRONMENT: 'development',
      TURNSTILE_DEV_BYPASS: '1',
      RATE_LIMIT_HMAC_SECRET: 'test-hmac-secret',
      ...envOverrides,
    },
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
  };
  const response = await handler(context as unknown as Parameters<InquiryHandler>[0]);
  await Promise.all(pending); // 等异步通知完成，便于断言 status 更新
  const data = (await response.json()) as { ok: boolean; errors?: string[]; id?: number };
  return { response, data, calls };
}

describe.each([
  ['industry', industryInquiry],
  ['beauty', beautyInquiry],
] as const)('%s onRequestPost', (app, onRequestPost) => {
  const post = (
    body: unknown,
    options: MockOptions = {},
    envOverrides: Record<string, string> = {},
    extraHeaders: Record<string, string> = {}
  ) => postImpl(onRequestPost, body, options, envOverrides, extraHeaders);

  it('合法询盘写入 D1 并返回成功', async () => {
    const { response, data, calls } = await post(valid);
    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.id).toBe(42);
    const insert = calls.find((c) => c.sql.startsWith('INSERT INTO inquiries'));
    expect(insert).toBeDefined();
    expect(insert!.values).toContain('buyer@example.com');
    expect(insert!.values).toContain('header');
  });

  it('非法 JSON 返回 400', async () => {
    const { response, data } = await post('{not json');
    expect(response.status).toBe(400);
    expect(data.ok).toBe(false);
  });

  it('超大请求体被流式上限拦截 413（未声明 content-length 也有效）', async () => {
    const huge = JSON.stringify({ ...valid, notes: 'x'.repeat(17 * 1024) });
    const { response, data, calls } = await post(huge);
    expect(response.status).toBe(413);
    expect(data.errors?.join()).toContain('过大');
    expect(calls).toHaveLength(0);
  });

  it('伪造较小的 content-length 无法绕过请求体上限', async () => {
    const huge = JSON.stringify({ ...valid, notes: 'x'.repeat(17 * 1024) });
    const { response } = await post(huge, {}, {}, { 'content-length': '1' });
    expect(response.status).toBe(413);
  });

  it('字段校验失败返回 400 且不写库', async () => {
    const { response, calls } = await post({ ...valid, email: 'bad' });
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('非法 ctaId 返回 400 且不写库', async () => {
    const { response, calls } = await post({ ...valid, ctaId: 'Bad CTA' });
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('honeypot 被填写返回 400', async () => {
    const { response } = await post({ ...valid, website: 'http://spam.test' });
    expect(response.status).toBe(400);
  });

  it('触发限流返回 429（窗口内次数已超过阈值）', async () => {
    const { response, data } = await post(valid, { recentCount: 5 });
    expect(response.status).toBe(429);
    expect(data.errors?.join()).toContain('频繁');
  });

  it('缺少 RATE_LIMIT_HMAC_SECRET 时 fail-closed 返回 503，不降级为裸 SHA-256', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { response, calls } = await post(valid, {}, { RATE_LIMIT_HMAC_SECRET: '' });
    expect(response.status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('限流用单条 UPSERT … RETURNING 原子语句，无独立 COUNT(*) 预检查', async () => {
    const { calls } = await post(valid);
    const rateStmt = calls.find((c) => c.sql.includes('INSERT INTO rate_limits'));
    expect(rateStmt).toBeDefined();
    expect(rateStmt!.sql).toContain('ON CONFLICT(email_hash) DO UPDATE');
    expect(rateStmt!.sql).toContain('RETURNING count');
    expect(rateStmt!.sql).not.toContain('COUNT(*)');
    expect(rateStmt!.values[0]).toMatch(/^[0-9a-f]{64}$/); // 规范邮箱的 HMAC-SHA-256 摘要
  });

  it('时间窗内重复提交返回 409', async () => {
    const { response, data } = await post(valid, { duplicate: true });
    expect(response.status).toBe(409);
    expect(data.errors?.join()).toContain('重复');
  });

  it('去重与写入是单条原子 SQL（WHERE NOT EXISTS），无独立预检查 SELECT', async () => {
    const { calls } = await post(valid);
    const insert = calls.find((c) => c.sql.startsWith('INSERT INTO inquiries'));
    expect(insert).toBeDefined();
    // 原子语句内含时间窗判定，杜绝「先查后插」TOCTOU 竞态
    expect(insert!.sql).toContain('WHERE NOT EXISTS');
    expect(insert!.sql).toContain("created_at >= datetime('now'");
    // 不应再有独立的去重 SELECT（限流 COUNT(*) 允许保留）
    const dedupeSelects = calls.filter(
      (c) => c.sql.startsWith('SELECT') && c.sql.includes('dedupe_key')
    );
    expect(dedupeSelects).toHaveLength(0);
  });

  it('配了 secret 但缺 token 时拒绝 400（堵住省略字段绕过人机验证）', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const { response, data: body, calls } = await post(
      { ...valid, cfTurnstileResponse: '' },
      {},
      { TURNSTILE_SECRET: 'test-secret' }
    );
    expect(response.status).toBe(400);
    expect(body.errors?.join()).toContain('人机验证');
    expect(fetchMock).not.toHaveBeenCalled(); // token 为空不调用 siteverify，直接拒绝
    expect(calls).toHaveLength(0); // 不写库
  });

  it('secret 缺失且非开发环境时 503 fail-closed，不写库（生产丢 secret）', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { response, data, calls } = await post(
      { ...valid, cfTurnstileResponse: '' },
      {},
      { ENVIRONMENT: 'production' } // 生产环境：bypass 标志即使为 1 也不得生效
    );
    expect(response.status).toBe(503);
    expect(data.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
    expect(err).toHaveBeenCalledWith(expect.stringContaining('fail-closed'));
  });

  it('生产环境带 bypass=1 仍不能绕过（代码层强约束开发环境）', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: '' },
      {},
      { ENVIRONMENT: 'production', TURNSTILE_DEV_BYPASS: '1' }
    );
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
    expect(err).toHaveBeenCalledWith(expect.stringContaining('fail-closed'));
  });

  it('本地开发环境 + bypass=1 时跳过人机验证，不阻塞询盘', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const { response } = await post(
      { ...valid, cfTurnstileResponse: '' },
      {},
      { ENVIRONMENT: 'development', TURNSTILE_DEV_BYPASS: '1' }
    );
    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bypass=1 不能关闭已配置 secret 的人机验证：缺 token 仍拒绝 400', async () => {
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: '' },
      {},
      { TURNSTILE_SECRET: 'test-secret', TURNSTILE_DEV_BYPASS: '1' }
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('有 token 且 siteverify 失败时返回 400，不写库', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false }) })
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'bad-token' },
      {},
      { TURNSTILE_SECRET: 'test-secret' }
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('有 token 且 siteverify 通过时正常入库', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'good-token' },
      {},
      { TURNSTILE_SECRET: 'test-secret' }
    );
    expect(response.status).toBe(200);
    expect(calls.some((c) => c.sql.startsWith('INSERT INTO inquiries'))).toBe(true);
  });

  it('配置了预期 hostname 但 siteverify 返回不匹配时拒绝 400', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, hostname: 'evil.example' }),
      })
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'tok' },
      {},
      { TURNSTILE_SECRET: 'test-secret', TURNSTILE_EXPECTED_HOSTNAME: `${app}.hsyxonline.top` }
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('hostname 不匹配'));
  });

  it('配置了预期 action 但 siteverify 返回不匹配时拒绝 400', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, action: 'other-action' }),
      })
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'tok' },
      {},
      { TURNSTILE_SECRET: 'test-secret', TURNSTILE_EXPECTED_ACTION: 'astro-inquiry' }
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('action 不匹配'));
  });

  it('生产缺少预期 hostname/action 时 fail-closed 拒绝 400，不写库', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, hostname: `${app}.hsyxonline.top`, action: 'astro-inquiry' }),
      })
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'tok' },
      {},
      { TURNSTILE_SECRET: 'test-secret', ENVIRONMENT: 'production' }
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('生产 hostname/action 均匹配预期时正常入库', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, hostname: `${app}.hsyxonline.top`, action: 'astro-inquiry' }),
      })
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'tok' },
      {},
      {
        TURNSTILE_SECRET: 'test-secret',
        ENVIRONMENT: 'production',
        TURNSTILE_EXPECTED_HOSTNAME: `${app}.hsyxonline.top`,
        TURNSTILE_EXPECTED_ACTION: 'astro-inquiry',
      }
    );
    expect(response.status).toBe(200);
    expect(calls.some((c) => c.sql.startsWith('INSERT INTO inquiries'))).toBe(true);
  });

  it('siteverify 网络/超时失败时 fail-closed 返回 400，不写库', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))
    );
    const { response, calls } = await post(
      { ...valid, cfTurnstileResponse: 'tok' },
      {},
      { TURNSTILE_SECRET: 'test-secret' }
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('D1 写入失败返回 500，不谎报成功', async () => {
    const { response, data } = await post(valid, { insertFail: true });
    expect(response.status).toBe(500);
    expect(data.ok).toBe(false);
  });

  // ── Cloudflare Email Sending ──
  const sendEnv = {
    CF_ACCOUNT_ID: 'acct1',
    CF_EMAIL_TOKEN: 'tok1',
    MAIL_FROM: 'noreply@example.test',
    MAIL_TO: 'sales@example.com',
  };
  const mailResponse = (status: number, body: unknown) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  const failedUpdate = (calls: Array<{ sql: string; values: unknown[] }>) =>
    calls.find((c) => c.sql.includes("notification_status = 'failed'"));

  it('CF 邮件凭证未配置时标记 config_missing，询盘 status 保持 new', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { response, calls } = await post(valid);
    expect(response.status).toBe(200);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('邮件配置缺失：CF_ACCOUNT_ID, CF_EMAIL_TOKEN, MAIL_FROM, MAIL_TO')
    );
    const missing = calls.find((c) => c.sql.includes("notification_status = 'config_missing'"));
    expect(missing!.values).toEqual([42]);
    expect(failedUpdate(calls)).toBeUndefined();
  });

  it('HTTP 200 且 success=true 落 submitted 与 message_id，不标失败', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mailResponse(200, { success: true, result: { message_id: 'msg-1' } }))
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { response, calls } = await post(valid, {}, sendEnv);
    expect(response.status).toBe(200);
    expect(failedUpdate(calls)).toBeUndefined();
    const submitted = calls.find((c) => c.sql.includes("notification_status = 'submitted'"));
    expect(submitted!.values).toEqual(['msg-1', 42]);
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('邮件通知失败'));
  });

  it('请求体含 from/to、Header 带 Bearer token、URL 带 account id', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mailResponse(200, { success: true, result: { message_id: 'msg-1' } }));
    vi.stubGlobal('fetch', fetchMock);
    await post({ ...valid, email: 'Buyer@Example.COM' }, {}, sendEnv);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acct1/email/sending/send'
    );
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok1');
    const body = JSON.parse(init.body as string) as Record<string, string>;
    expect(body.to).toBe('sales@example.com');
    expect(body.from).toBe('noreply@example.test');
    expect(body.subject).toContain('新询盘');
    expect(body.text).toContain('型号: A1');
  });

  it('邮件正文用 emailRaw 原始大小写，入库 email 用规范小写值', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mailResponse(200, { success: true, result: { message_id: 'msg-1' } }));
    vi.stubGlobal('fetch', fetchMock);
    const { calls } = await post({ ...valid, email: 'Buyer@Example.COM' }, {}, sendEnv);
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string
    ) as Record<string, string>;
    expect(body.text).toContain('邮箱: Buyer@Example.COM'); // 原始值用于联系展示
    const insert = calls.find((c) => c.sql.startsWith('INSERT INTO inquiries'));
    expect(insert!.values).toContain('buyer@example.com'); // 规范值入库
    expect(insert!.values).not.toContain('Buyer@Example.COM');
  });

  it('HTTP 200 但 success!=true 标通知失败', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mailResponse(200, { success: false })));
    const { calls } = await post(valid, {}, sendEnv);
    expect(failedUpdate(calls)!.values).toEqual([expect.any(String), 42]);
  });

  it('401 / 10101 不重试，直接标通知失败', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mailResponse(401, { errors: [{ code: 10101 }] }));
    vi.stubGlobal('fetch', fetchMock);
    const { calls } = await post(valid, {}, sendEnv);
    expect(failedUpdate(calls)!.values).toEqual([expect.any(String), 42]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('403 / 10208（recipient_plan_restricted）不重试，直接标通知失败', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mailResponse(403, { errors: [{ code: 10208 }] }));
    vi.stubGlobal('fetch', fetchMock);
    const { calls } = await post(valid, {}, sendEnv);
    expect(failedUpdate(calls)!.values).toEqual([expect.any(String), 42]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('409 / 10206 重试一次后成功，不标失败', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mailResponse(409, { errors: [{ code: 10206 }] }))
      .mockResolvedValueOnce(mailResponse(200, { success: true, result: { message_id: 'msg-2' } }));
    vi.stubGlobal('fetch', fetchMock);
    const { calls } = await post(valid, {}, sendEnv);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(failedUpdate(calls)).toBeUndefined();
  });

  it('429 / 10004 重试一次，仍失败则标通知失败', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mailResponse(429, { errors: [{ code: 10004 }] }));
    vi.stubGlobal('fetch', fetchMock);
    const { calls } = await post(valid, {}, sendEnv);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(failedUpdate(calls)!.values).toEqual([expect.any(String), 42]);
  });

  it('网络失败（timeout）不重试，标通知失败', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    vi.stubGlobal('fetch', fetchMock);
    const { calls } = await post(valid, {}, sendEnv);
    expect(failedUpdate(calls)!.values).toEqual([expect.any(String), 42]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
