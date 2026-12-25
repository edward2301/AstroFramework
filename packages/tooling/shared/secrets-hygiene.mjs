/**
 * Secrets 绑定卫生：变量名与 Secret 共用同一 binding 命名空间。
 * 同名 var 会替换并删除线上 Secret（不是「Secret 覆盖 var」），故敏感键只能作为
 * Cloudflare Pages Secrets + 本地 .dev.vars 管理，禁止写进 wrangler.toml 的 [vars]。
 * 本模块给 doc-sync 守卫、初始化脚本与单测共用，避免多处各写一套解析。
 */

import { REQUIRED_INQUIRY_SECRETS } from './inquiry-config.mjs';

/** 询盘链路依赖的运行期键（按 app 清单一致，不随 app 变化）。 */
export const EXPECTED_SECRET_NAMES = REQUIRED_INQUIRY_SECRETS;

/**
 * 扫描 wrangler.toml 文本中 [vars] 段内的键值行。
 * 只解析单括号 [vars] 段；遇到下一个 [section] 或 [[array]] 即结束；注释行跳过。
 * @returns {{ name: string, raw: string, line: number }[]}
 */
function scanVars(text) {
  const entries = [];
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
    if (!inVars || trimmed.startsWith('#')) return;
    const kv = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (kv) entries.push({ name: kv[1], raw: kv[2], line: i + 1 });
  });
  return entries;
}

/**
 * 找出 wrangler.toml 文本中 [vars] 段里声明的 secret 同名键。
 * @returns {{ name: string, line: number }[]}
 */
export function findSecretVarConflicts(text, names = EXPECTED_SECRET_NAMES) {
  return scanVars(text)
    .filter((entry) => names.includes(entry.name))
    .map(({ name, line }) => ({ name, line }));
}

/**
 * 读取 wrangler.toml 文本中 [vars] 段某个键的字符串值；未声明或值不是双引号字符串时返回 null。
 * @returns {string | null}
 */
export function varsValue(text, name) {
  const entry = scanVars(text).find((e) => e.name === name);
  if (!entry) return null;
  const quoted = entry.raw.match(/^"([^"]*)"\s*(?:#.*)?$/);
  return quoted ? quoted[1] : null;
}
