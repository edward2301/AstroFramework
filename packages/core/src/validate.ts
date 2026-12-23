/**
 * 询盘输入的纯校验模块：Pages Functions API 与单元测试共用。
 *
 * 校验范围：字段白名单、必填、长度上限、邮箱格式、语言、honeypot。
 * Turnstile siteverify 与限流/去重涉及运行时环境，放在 API 层处理。
 */
import { z } from 'zod';
import { LOCALES } from './routing.ts';

/** 各字段长度上限：防止超长输入写入 D1 或撑爆邮件正文 */
export const INQUIRY_LIMITS = {
  model: 80,
  qty: 40,
  conditions: 500,
  company: 120,
  name: 80,
  email: 160,
  notes: 2000,
  source: 200,
  ctaId: 64,
  turnstileToken: 2048,
} as const;

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().default('');

const inquirySchema = z.object({
  model: z.string().trim().min(1).max(INQUIRY_LIMITS.model),
  qty: z.string().trim().min(1).max(INQUIRY_LIMITS.qty),
  conditions: optionalText(INQUIRY_LIMITS.conditions),
  company: optionalText(INQUIRY_LIMITS.company),
  name: z.string().trim().min(1).max(INQUIRY_LIMITS.name),
  email: z.email().max(INQUIRY_LIMITS.email),
  notes: optionalText(INQUIRY_LIMITS.notes),
  /** 来源页面路径，用于漏斗分析；只记路径，不记 IP/设备指纹 */
  source: optionalText(INQUIRY_LIMITS.source),
  /** CTA 归因 id（来自查询串 ?cta=），只记标识，不记会话或个人信息；不参与去重 */
  ctaId: z
    .string()
    .trim()
    .max(INQUIRY_LIMITS.ctaId)
    .refine((v) => v === '' || /^[a-z0-9][a-z0-9_-]*$/.test(v), 'CTA id 只能用小写字母、数字、下划线和连字符')
    .optional()
    .default(''),
  locale: z
    .string()
    .refine((v) => (LOCALES as readonly string[]).includes(v), '语言必须是已登记的语言'),
  /** honeypot：机器人会填这个隐藏字段，真人不会；必须为空 */
  website: z.string().max(0).optional().default(''),
  /** Turnstile 前端令牌；生产环境由 API 层调用 siteverify 校验 */
  cfTurnstileResponse: z.string().max(INQUIRY_LIMITS.turnstileToken).optional().default(''),
});

/** 规范邮箱：去首尾空白并转小写，用于限流/去重/摘要。原始值另存 emailRaw 供联系展示。 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** schema 产出的原始输入 + 派生的规范邮箱。email 为规范值，emailRaw 保留原始输入。 */
type InquiryInput = z.infer<typeof inquirySchema> & { emailRaw: string };

type ValidationResult =
  | { ok: true; data: InquiryInput }
  | { ok: false; errors: string[] };

/** 只接受对象形态，拒绝数组/null/标量，避免原型污染与非预期字段 */
export function validateInquiry(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['请求体必须是 JSON 对象'] };
  }
  const result = inquirySchema.safeParse(input);
  if (result.success) {
    const emailRaw = result.data.email;
    return {
      ok: true,
      data: { ...result.data, email: normalizeEmail(emailRaw), emailRaw },
    };
  }
  return {
    ok: false,
    errors: result.error.issues.map((issue) => {
      const field = issue.path.join('.') || '请求体';
      return `${field}：${issue.message}`;
    }),
  };
}

/** SHA-256 摘要（hex），Workers 与 Node 24 的 WebCrypto 均为异步 API。 */
async function sha256Hex(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** 基于 Secret 的 HMAC-SHA-256（hex）；密钥由每 app 的 RATE_LIMIT_HMAC_SECRET 注入。 */
async function hmacSha256Hex(raw: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** 限流计数表主键：对规范邮箱做带密钥 HMAC-SHA-256，避免明文邮箱与枚举推测。 */
export async function emailHashFor(email: string, secret: string): Promise<string> {
  return hmacSha256Hex(normalizeEmail(email), secret);
}

/**
 * 生成时间窗去重键。只用业务字段，不引入 IP 等个人信息；
 * 服务端再结合 created_at 做「近 N 分钟内是否重复」判断。
 * 包含 qty / conditions / company：同邮箱同型号改了数量或工况应视为新询盘，
 * 不被误判为重复；用 JSON 数组拼接避免字段内容含分隔符时串位。
 *
 * email 已由 validateInquiry 规范化（trim + lowercase），大小写/空格不影响键。
 * 摘要用 SHA-256（仅用于去重，不作认证令牌）：32 位 DJB2 碰撞概率对去重偏高，
 * 升级为抗碰撞摘要。WebCrypto 在 Workers 与 Node 24 均为异步 API，故本函数 async。
 */
export async function dedupeKeyFor(data: InquiryInput): Promise<string> {
  const raw = JSON.stringify([
    data.email,
    data.model,
    data.qty,
    data.conditions,
    data.company,
    data.notes,
  ]);
  return sha256Hex(raw);
}
