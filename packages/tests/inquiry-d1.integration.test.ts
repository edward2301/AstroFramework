import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from '@astro-framework/inquiry/handler';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const MIGRATIONS = [
  '0001_create_inquiries.sql',
  '0002_add_rate_limit.sql',
  '0003_add_notification_status.sql',
];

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

/** 用最小 D1 适配器包装 node:sqlite，让 handler 的 SQL 真正执行。 */
function makeDb() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of MIGRATIONS) {
    sqlite.exec(fs.readFileSync(path.join(REPO, 'ops/migrations', name), 'utf8'));
  }
  const db = {
    prepare(sql: string) {
      const make = (values: SQLInputValue[]) => ({
        async first() {
          const row = sqlite.prepare(sql).get(...values);
          return row ?? null;
        },
        async run() {
          const result = sqlite.prepare(sql).run(...values);
          return {
            success: true,
            meta: {
              changes: Number(result.changes),
              last_row_id: Number(result.lastInsertRowid),
            },
          };
        },
      });
      return {
        bind(...values: SQLInputValue[]) {
          return make(values);
        },
        ...make([]),
      };
    },
  };
  return { sqlite, db };
}

function stubEmail(status = 200) {
  const fetchMock = vi.fn(async () => {
    if (status !== 200) return new Response('{}', { status });
    return new Response(JSON.stringify({ success: true, result: { message_id: 'msg-1' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function submit(db: ReturnType<typeof makeDb>['db'], body: unknown) {
  const pending: Promise<unknown>[] = [];
  const context = {
    request: new Request('https://example.test/api/inquiry', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env: {
      DB: db,
      ENVIRONMENT: 'development',
      TURNSTILE_DEV_BYPASS: '1',
      RATE_LIMIT_HMAC_SECRET: 'test-hmac-secret',
      CF_ACCOUNT_ID: 'acct',
      CF_EMAIL_TOKEN: 'token',
      MAIL_FROM: 'from@example.test',
      MAIL_TO: 'to@example.test',
    },
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
  };
  const response = await onRequestPost(context as never);
  await Promise.all(pending);
  return response;
}

const rows = (sqlite: DatabaseSync, sql: string) => sqlite.prepare(sql).all() as Array<Record<string, unknown>>;

describe('询盘 D1 迁移与 SQL 语义', () => {
  it('真实写入询盘并把通知状态推进到 submitted', async () => {
    stubEmail(200);
    const { sqlite, db } = makeDb();
    const response = await submit(db, valid);
    expect(response.status).toBe(200);

    const [row] = rows(sqlite, 'SELECT email, notification_status, provider_message_id FROM inquiries');
    expect(row.email).toBe('buyer@example.com');
    expect(row.notification_status).toBe('submitted');
    expect(row.provider_message_id).toBe('msg-1');
  });

  it('同窗口重复提交只落一条询盘', async () => {
    stubEmail(200);
    const { sqlite, db } = makeDb();
    expect((await submit(db, valid)).status).toBe(200);
    expect((await submit(db, valid)).status).toBe(409);

    expect(rows(sqlite, 'SELECT count(*) AS n FROM inquiries')[0].n).toBe(1);
  });

  // 说明：node:sqlite 是同步驱动，Promise.all 只是让两条请求在 await 点交错、每条写语句仍串行执行。
  // 本用例验证的是 INSERT … SELECT … WHERE NOT EXISTS 的原子判定语义（第二条语句能看到第一条已写入），
  // 不是多连接写锁竞争；真实 D1 的并发由单条写语句独占写锁的设计保证。
  it('先后提交由原子去重语句收敛为一条（验证原子语句语义）', async () => {
    stubEmail(200);
    const { sqlite, db } = makeDb();
    const responses = await Promise.all([submit(db, valid), submit(db, valid)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(rows(sqlite, 'SELECT count(*) AS n FROM inquiries')[0].n).toBe(1);
  });

  it('同邮箱窗口内第 5 次返回 429，过期窗口后重新计数', async () => {
    stubEmail(200);
    const { sqlite, db } = makeDb();
    for (let i = 0; i < 4; i++) {
      const response = await submit(db, { ...valid, notes: `quote-${i}` });
      expect(response.status, `request ${i + 1}`).toBe(200);
    }
    expect((await submit(db, { ...valid, notes: 'quote-5' })).status).toBe(429);
    expect(rows(sqlite, 'SELECT count FROM rate_limits')[0].count).toBe(5);

    sqlite.exec("UPDATE rate_limits SET window_start = datetime('now', '-2 minutes')");
    expect((await submit(db, { ...valid, notes: 'quote-after-window' })).status).toBe(200);
    expect(rows(sqlite, 'SELECT count FROM rate_limits')[0].count).toBe(1);
  });

  it('邮件失败仍保留询盘并标记通知失败', async () => {
    stubEmail(500);
    const { sqlite, db } = makeDb();
    const response = await submit(db, valid);
    expect(response.status).toBe(200);

    const [row] = rows(sqlite, 'SELECT notification_status, notification_error FROM inquiries');
    expect(row.notification_status).toBe('failed');
    expect(String(row.notification_error)).toContain('HTTP 500');
  });
});
