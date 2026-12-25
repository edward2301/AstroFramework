/**
 * 询盘 API（Cloudflare Pages Functions）。
 *
 * 流程：校验 → D1 持久化 → 邮件通知。数据库写入成功即视为询盘已接收；
 * 通知状态（notification_status）与询盘业务状态（status）分列，失败不影响线索保留，可后续补发。
 *
 * 密钥（Turnstile secret、Cloudflare Email Sending token）只从 Cloudflare Secrets / env 读取，
 * 绝不进入前端代码或仓库。
 */
import { dedupeKeyFor, emailHashFor, validateInquiry } from '@astro-framework/core';

/* ── 最小运行时类型：避免新增 @cloudflare/workers-types 依赖 ── */

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  // D1 的受影响行数在 meta.changes（顶层没有 changes）；列为本接口所需的最小子集
  run(): Promise<{ success: boolean; meta?: { changes?: number; last_row_id?: number } }>;
}

interface D1Binding {
  prepare(query: string): D1Statement;
}

interface Env {
  DB: D1Binding;
  TURNSTILE_SECRET?: string;
  /**
   * 本地开发显式绕过人机验证：仅当 TURNSTILE_SECRET 未配置、且 ENVIRONMENT==='development' 时生效；
   * 生产严禁设置。代码层强约束，不依赖「人记得别设」。
   */
  TURNSTILE_DEV_BYPASS?: string;
  /** 运行环境标识：仅本地 .dev.vars 设 'development'；缺省视为生产（fail-closed） */
  ENVIRONMENT?: string;
  /** Turnstile siteverify 响应的预期 hostname；生产必配，缺失即 fail-closed */
  TURNSTILE_EXPECTED_HOSTNAME?: string;
  /** Turnstile siteverify 响应的预期 action；生产必配，缺失即 fail-closed */
  TURNSTILE_EXPECTED_ACTION?: string;
  /** 限流邮箱摘要 HMAC 密钥；缺失时 fail-closed，不降级为裸 SHA-256 */
  RATE_LIMIT_HMAC_SECRET?: string;
  // Cloudflare Email Sending REST API（Pages Functions 无 send_email binding，只能用 REST）
  CF_ACCOUNT_ID?: string;
  CF_EMAIL_TOKEN?: string;
  MAIL_FROM?: string;
  MAIL_TO?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
  waitUntil(promise: Promise<unknown>): void;
}

/* ── 常量 ── */

/** 请求体硬上限：询盘正文远小于此，流式读取时兜底防止超大请求 */
const MAX_BODY_BYTES = 16 * 1024;

/* 反垃圾窗口：应用层兜底，与 Turnstile 叠加；大规模攻击仍依赖 Cloudflare WAF Rate Limiting */
/** 限流时间窗（秒）：统计同一邮箱在此窗口内的提交次数 */
const RATE_WINDOW_SECONDS = 60;
/** 限流阈值：窗口内同一邮箱最多提交次数，超出返回 429（防同邮箱刷屏） */
const RATE_MAX_PER_WINDOW = 4;
/** 去重时间窗（秒）：此窗口内相同 dedupe_key 的重复提交跳过写入、返回 409 */
const DEDUPE_WINDOW_SECONDS = 300;
/** 外部调用统一超时（毫秒）：siteverify 与邮件 API 共用，避免 waitUntil 悬挂 */
const FETCH_TIMEOUT_MS = 5000;
/** Turnstile 服务端校验端点（siteverify） */
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/* Email Sending 重试策略：仅 409/429 可短暂等待后重试一次，其余错误直接标通知失败 */
/** 可重试的 HTTP 状态码：409 sending_not_ready / 429 throttled */
const EMAIL_RETRY_HTTP = new Set([409, 429]);
/** 可重试的 CF 业务错误码：10206 sending_not_ready / 10004 throttled（与 HTTP 状态互为兜底） */
const EMAIL_RETRY_CODES = new Set([10206, 10004]);
/** 重试前等待时长（毫秒） */
const EMAIL_RETRY_DELAY_MS = 250;
/** 拼装 Email Sending REST 端点；accountId 做 URL 编码防注入 */
const emailSendingUrl = (accountId: string) =>
  `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`;

/** 统一 JSON 响应构造器（含 UTF-8 charset） */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

/* ── 通用工具 ── */

/**
 * 带硬上限的流式读取：即使 content-length 缺失或伪造，也不会先把整个请求体读进内存。
 * 超过上限即取消读取并返回 null（调用方回 413）。
 */
async function readBodyCapped(request: Request, limit: number): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return ''; // 无 body：交给 JSON.parse 回「不是合法 JSON」
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** 外部 fetch 统一带超时；失败区分 timeout / network，便于日志定位 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit
): Promise<{ ok: true; response: Response } | { ok: false; reason: string }> {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    return { ok: true, response };
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network';
    return { ok: false, reason };
  }
}

/* ── 反垃圾 ── */

/** bypass 仅允许本地开发环境：显式 ENVIRONMENT=development + TURNSTILE_DEV_BYPASS=1 同时满足。 */
function isBypassAllowed(env: Env): boolean {
  return env.ENVIRONMENT === 'development' && env.TURNSTILE_DEV_BYPASS === '1';
}

async function verifyTurnstile(
  token: string,
  env: Env,
  secret: string
): Promise<boolean> {
  const outcome = await fetchWithTimeout(SITEVERIFY_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, response: token }),
  });
  if (!outcome.ok) {
    console.warn(`[inquiry] Turnstile siteverify 请求失败（${outcome.reason}）`);
    return false;
  }
  if (!outcome.response.ok) {
    console.warn(`[inquiry] Turnstile siteverify 返回 ${outcome.response.status}`);
    return false;
  }
  try {
    const data = (await outcome.response.json()) as {
      success?: boolean;
      hostname?: string;
      action?: string;
    };
    if (data.success !== true) return false;
    // 生产强制校验 hostname/action：预期值缺失即 fail-closed，避免把 widget 绑到错误站点；
    // 本地开发环境允许不配置预期值，保持联调便利（dev bypass 仍严禁进生产）。
    if (env.ENVIRONMENT !== 'development' && (!env.TURNSTILE_EXPECTED_HOSTNAME || !env.TURNSTILE_EXPECTED_ACTION)) {
      console.error('[inquiry] 生产缺少 TURNSTILE_EXPECTED_HOSTNAME / TURNSTILE_EXPECTED_ACTION，拒绝提交（fail-closed）');
      return false;
    }
    if (env.TURNSTILE_EXPECTED_HOSTNAME && data.hostname !== env.TURNSTILE_EXPECTED_HOSTNAME) {
      console.warn('[inquiry] Turnstile hostname 不匹配预期，拒绝');
      return false;
    }
    if (env.TURNSTILE_EXPECTED_ACTION && data.action !== env.TURNSTILE_EXPECTED_ACTION) {
      console.warn('[inquiry] Turnstile action 不匹配预期，拒绝');
      return false;
    }
    return true;
  } catch {
    console.warn('[inquiry] Turnstile siteverify 响应不是合法 JSON');
    return false;
  }
}

/**
 * 同邮箱在时间窗内超过上限则限流；不记录 IP，避免收集多余个人信息。
 *
 * 计数与窗口判断合为单条 UPSERT … RETURNING：SQLite 每条写语句独占写锁，并发提交被串行化，
 * 消除原「先 SELECT COUNT(*) 再 INSERT」的 TOCTOU 竞态。email 为规范邮箱（trim+lowercase），
 * 其 HMAC-SHA-256 摘要作为计数主键，大小写不同的同邮箱落在同一行。只保留时间窗计数，不做永久限流。
 */
async function exceedsRateLimit(env: Env, emailHash: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (email_hash, window_start, count)
     VALUES (?, datetime('now'), 1)
     ON CONFLICT(email_hash) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start < datetime('now', ?) THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start < datetime('now', ?) THEN datetime('now') ELSE rate_limits.window_start END
     RETURNING count`
  )
    .bind(emailHash, `-${RATE_WINDOW_SECONDS} seconds`, `-${RATE_WINDOW_SECONDS} seconds`)
    .first<{ count: number }>();
  return (row?.count ?? 1) > RATE_MAX_PER_WINDOW;
}

/* ── 邮件通知（失败不丢数据） ── */

interface EmailSendingResult {
  success?: boolean;
  result?: { message_id?: string };
  errors?: { code?: number; message?: string }[];
}

/**
 * 解析 Email Sending 响应。
 * 成功 = HTTP 200 且 body.success===true（200 仅表示受理，不代表最终送达）。
 * 返回 retryable 仅对 409/429 或其 code（10206/10004）为真。
 */
async function parseEmailOutcome(
  response: Response
): Promise<{ ok: true; messageId?: string } | { ok: false; reason: string; retryable: boolean }> {
  if (!response.ok) {
    let code: number | undefined;
    let reason = `HTTP ${response.status}`;
    try {
      const data = (await response.json()) as EmailSendingResult;
      code = data.errors?.[0]?.code;
      if (code !== undefined) reason = `${reason} / code ${code}`;
    } catch {
      // 非 JSON 错误体：保留 HTTP status 作为原因
    }
    const retryable = EMAIL_RETRY_HTTP.has(response.status) || (code !== undefined && EMAIL_RETRY_CODES.has(code));
    return { ok: false, reason, retryable };
  }
  try {
    const data = (await response.json()) as EmailSendingResult;
    if (data.success === true) return { ok: true, messageId: data.result?.message_id };
    return { ok: false, reason: 'Email Sending 返回 success!=true', retryable: false };
  } catch {
    return { ok: false, reason: 'Email Sending 响应不是合法 JSON', retryable: false };
  }
}

const EMAIL_ENV_KEYS = ['CF_ACCOUNT_ID', 'CF_EMAIL_TOKEN', 'MAIL_FROM', 'MAIL_TO'] as const;

async function notifyByEmail(env: Env, id: number, subject: string, lines: string[]): Promise<void> {
  // 凭证任一缺失 → 不发信，标记 config_missing；日志列出缺失的键名（不输出值），便于精准定位
  const missing = EMAIL_ENV_KEYS.filter((key) => !env[key]);
  if (missing.length) {
    console.warn(
      `[inquiry] 邮件配置缺失：${missing.join(', ')}，询盘 ${id} 标记 config_missing（需人工补发）`
    );
    await env.DB.prepare(`UPDATE inquiries SET notification_status = 'config_missing' WHERE id = ?`)
      .bind(id)
      .run();
    return;
  }
  const sendOnce = () =>
    fetchWithTimeout(emailSendingUrl(env.CF_ACCOUNT_ID!), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.CF_EMAIL_TOKEN}`,
      },
      body: JSON.stringify({
        to: env.MAIL_TO,
        from: env.MAIL_FROM,
        subject,
        text: lines.join('\n'),
      }),
    });

  const markFailed = async (reason: string) => {
    // 通知失败只标记通知状态，线索已落库，不可删除或回滚；错误只存类别/简短原因，不含正文
    console.warn(`[inquiry] 邮件通知失败（${reason}）；询盘 ${id} 标记 failed，线索已保留`);
    await env.DB.prepare(
      `UPDATE inquiries SET notification_status = 'failed', notification_error = ? WHERE id = ?`
    )
      .bind(reason, id)
      .run();
  };

  let outcome = await sendOnce();
  if (!outcome.ok) {
    await markFailed(outcome.reason);
    return;
  }
  let parsed = await parseEmailOutcome(outcome.response);
  if (!parsed.ok && parsed.retryable) {
    // 409（域名 onboarding 进行中）/ 429（限流）：短暂等待后重试一次
    await new Promise((resolve) => setTimeout(resolve, EMAIL_RETRY_DELAY_MS));
    outcome = await sendOnce();
    if (!outcome.ok) {
      await markFailed(outcome.reason);
      return;
    }
    parsed = await parseEmailOutcome(outcome.response);
  }

  if (parsed.ok) {
    // 受理成功：保存 provider message_id 与 submitted 状态（受理 ≠ 最终送达）；不写询盘正文
    await env.DB.prepare(
      `UPDATE inquiries SET notification_status = 'submitted', provider_message_id = ? WHERE id = ?`
    )
      .bind(parsed.messageId ?? null, id)
      .run();
    console.log(`[inquiry] 邮件通知已提交，message_id=${parsed.messageId ?? '(未提供)'}（询盘 ${id}）`);
    return;
  }
  await markFailed(parsed.reason);
}

/* ── 入口 ── */

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (declaredLength > MAX_BODY_BYTES) {
    return json({ ok: false, errors: ['请求体过大'] }, 413);
  }

  let raw: unknown;
  try {
    const text = await readBodyCapped(request, MAX_BODY_BYTES);
    if (text === null) {
      return json({ ok: false, errors: ['请求体过大'] }, 413);
    }
    raw = JSON.parse(text);
  } catch {
    return json({ ok: false, errors: ['请求体不是合法 JSON'] }, 400);
  }

  const validated = validateInquiry(raw);
  if (!validated.ok) {
    return json({ ok: false, errors: validated.errors }, 400);
  }
  const data = validated.data;

  // Turnstile（fail-closed）：配了 secret 就必须带有效 token；未配 secret 时默认拒绝提交（503），
  // 仅当「显式开发环境 ENVIRONMENT=development」+「TURNSTILE_DEV_BYPASS=1」同时满足才跳过。
  // 绝不「配了 secret 却因 token 缺失放行」（攻击者省略 cfTurnstileResponse 即可绕过），
  // 也绝不「生产丢 secret 仍静默接受无人验证询盘」。bypass 仅在 secret 缺失时生效，
  // 且代码层强制绑定开发环境——生产即便误设 TURNSTILE_DEV_BYPASS=1 也无法绕过。
  if (env.TURNSTILE_SECRET) {
    if (!data.cfTurnstileResponse) {
      return json({ ok: false, errors: ['人机验证失败，请重试'] }, 400);
    }
    const ok = await verifyTurnstile(data.cfTurnstileResponse, env, env.TURNSTILE_SECRET);
    if (!ok) return json({ ok: false, errors: ['人机验证失败，请重试'] }, 400);
  } else if (isBypassAllowed(env)) {
    console.warn('[inquiry] 本地开发：TURNSTILE_SECRET 未配置且 ENVIRONMENT=development + TURNSTILE_DEV_BYPASS=1，跳过人机验证');
  } else {
    // 生产配置缺失或环境标识不符：拒绝提交而非静默降级，避免无人验证的询盘进入 D1
    console.error('[inquiry] TURNSTILE_SECRET 未配置且未满足开发环境 bypass，拒绝提交（fail-closed）');
    return json({ ok: false, errors: ['服务暂时不可用，请稍后重试'] }, 503);
  }

  if (!env.RATE_LIMIT_HMAC_SECRET) {
    console.error('[inquiry] RATE_LIMIT_HMAC_SECRET 未配置，拒绝提交（fail-closed）');
    return json({ ok: false, errors: ['服务暂时不可用，请稍后重试'] }, 503);
  }

  try {
    // 限流/去重/入库统一用规范邮箱；原始输入（emailRaw）只用于邮件正文展示。
    const emailHash = await emailHashFor(data.email, env.RATE_LIMIT_HMAC_SECRET);
    if (await exceedsRateLimit(env, emailHash)) {
      return json({ ok: false, errors: ['提交过于频繁，请稍后再试'] }, 429);
    }
    const dedupeKey = await dedupeKeyFor(data);

    /*
     * 去重与写入合为一条原子语句：先查后插（SELECT → INSERT）存在 TOCTOU 竞态，
     * 并发双提交可各自查得「无重复」再各插一条。用 INSERT … SELECT … WHERE NOT EXISTS
     * 让 D1 在单条语句内判定并插入——SQLite 每条写语句独占写锁，并发提交被串行化，
     * 第二个会在同一语句里看到第一条已写入而跳过。dedupe_key 上已有普通索引支持该子查询。
     * 注意：这里保留 5 分钟「时间窗」语义（而非给 dedupe_key 加永久 UNIQUE），
     * 合法用户在窗口过后仍可再次提交同一询盘。
     */
    const result = await env.DB.prepare(
      `INSERT INTO inquiries
        (locale, model, qty, conditions, company, contact_name, email, notes, source, cta_id, status, dedupe_key)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?
       WHERE NOT EXISTS (
         SELECT 1 FROM inquiries
         WHERE dedupe_key = ? AND created_at >= datetime('now', ?)
       )`
    )
      .bind(
        data.locale,
        data.model,
        data.qty,
        data.conditions,
        data.company,
        data.name,
        data.email,
        data.notes,
        data.source,
        data.ctaId,
        dedupeKey,
        dedupeKey,
        `-${DEDUPE_WINDOW_SECONDS} seconds`
      )
      .run();

    if (!result.success) throw new Error('D1 写入失败');
    // meta.changes=0：WHERE NOT EXISTS 判定为重复、未插入 → 409（与之前的预检查等价，但无竞态）
    if ((result.meta?.changes ?? 1) === 0) {
      return json({ ok: false, errors: ['该询盘已提交，请勿重复发送'] }, 409);
    }

    const id = result.meta?.last_row_id ?? 0;
    const lines = [
      `型号: ${data.model}`,
      `数量: ${data.qty}`,
      `工况: ${data.conditions || '—'}`,
      `公司: ${data.company || '—'}`,
      `联系人: ${data.name}`,
      `邮箱: ${data.emailRaw}`,
      `语言: ${data.locale}`,
      `来源: ${data.source || '—'}`,
      `CTA: ${data.ctaId || '—'}`,
      `备注: ${data.notes || '—'}`,
    ];

    // 通知异步执行：失败只标记状态，不阻塞响应也不丢线索
    context.waitUntil(
      notifyByEmail(env, id, `新询盘：${data.model} / ${data.name}`, lines)
    );

    return json({ ok: true, id });
  } catch (error) {
    // 服务端错误日志：只记录错误类型与消息，不记录询盘正文等个人信息
    console.error('[inquiry] 处理失败：', error instanceof Error ? error.message : String(error));
    return json({ ok: false, errors: ['服务暂时不可用，请稍后重试'] }, 500);
  }
}
