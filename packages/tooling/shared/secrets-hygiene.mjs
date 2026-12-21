/**
 * Secrets 绑定卫生：变量名与 Secret 共用同一 binding 命名空间。
 * 同名 var 会替换并删除线上 Secret（不是「Secret 覆盖 var」），故敏感键只能作为
 * Cloudflare Pages Secrets + 本地 .dev.vars 管理，禁止写进 wrangler.toml 的 [vars]。
 * 本模块给 doc-sync 守卫与单测共用，避免两处各写一套解析。
 */

/** 询盘链路依赖的运行期敏感键（按 app 清单一致，不随 app 变化）。 */
export const EXPECTED_SECRET_NAMES = [
  'TURNSTILE_SECRET',
  'CF_EMAIL_TOKEN',
  'CF_ACCOUNT_ID',
  'MAIL_FROM',
  'MAIL_TO',
];

/**
 * 找出 wrangler.toml 文本中 [vars] 段里声明的 secret 同名键。
 * 只解析单括号 [vars] 段；遇到下一个 [section] 或 [[array]] 即结束。
 * @returns {{ name: string, line: number }[]}
 */
export function findSecretVarConflicts(text, names = EXPECTED_SECRET_NAMES) {
  const conflicts = [];
  let inVars = false;
  text.split(/\r?\n/).forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('[[')) {
      inVars = false;
      return;
    }
    const section = trimmed.match(/^\[([^\[\]]+)\]/);
    if (section) {
      inVars = section[1] === 'vars';
      return;
    }
    if (!inVars) return;
    const kv = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (kv && names.includes(kv[1])) conflicts.push({ name: kv[1], line: i + 1 });
  });
  return conflicts;
}
