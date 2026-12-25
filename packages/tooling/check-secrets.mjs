#!/usr/bin/env node
/**
 * 生产 Secrets 核验（Release Gate 强制项）。
 *
 * 只读取 Pages 项目的 Secret **名称**，不读取值、不写入任何内容：
 * `wrangler pages secret list` 的输出里值始终是 "Value Encrypted"。
 * 缺任一必需项即以退出码 1 阻断发布；值是否正确（site key 是否配套、hostname/action
 * 是否匹配、邮件配置是否有效）仍由 docs/production-acceptance.md 的真实 E2E 人工核验，本脚本不冒充那一步。
 *
 * 用法：npm run check:secrets [-- --app <id>]
 * 前置：GitHub Actions Secrets 配置 CLOUDFLARE_API_TOKEN（必要时 CLOUDFLARE_ACCOUNT_ID）。
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliAppContext } from './shared/app-context.mjs';
import { REQUIRED_INQUIRY_SECRETS } from './shared/inquiry-config.mjs';

/** 与 handler Env、ops/deploy/cloudflare/inquiry.md、ops/setup-cloudflare.sh 共用同一份运行时清单。 */
export const REQUIRED_SECRETS = REQUIRED_INQUIRY_SECRETS;

/**
 * 生产禁止项：这些键只允许出现在本地 .dev.vars，绝不能进入生产 Pages 项目。
 * TURNSTILE_DEV_BYPASS 若在生产被设为 Secret/变量，配合 ENVIRONMENT 误设即可绕过人机验证；
 * 代码层已强约束（bypass 还需 ENVIRONMENT=development），此处发布闸门再挡一道，fail-closed。
 * 注：wrangler `pages secret list` 只列 Secret 名称；[vars] 里同名键文档约束同样禁止，
 * 但脚本无法枚举 Dashboard vars，故这里能挡 Secret，vars 靠 code 层的 ENVIRONMENT 闸门兜底。
 */
export const FORBIDDEN_IN_PROD = ['TURNSTILE_DEV_BYPASS'];

/** wrangler 输出形如 `  - TURNSTILE_SECRET: Value Encrypted`，只取名称。 */
export function parseSecretNames(output) {
  const names = new Set();
  for (const line of String(output ?? '').split(/\r?\n/)) {
    const match = line.match(/^\s*-\s+([A-Z][A-Z0-9_]*)\s*:/);
    if (match) names.add(match[1]);
  }
  return names;
}

export function main() {
  const ctx = cliAppContext();
  const { id, pagesProject } = ctx.app;

  if (!process.env.CLOUDFLARE_API_TOKEN) {
    console.error('[check:secrets] 缺少 CLOUDFLARE_API_TOKEN：需在 GitHub Actions Secrets 配置后，发布闸门才能核验生产 Secrets');
    process.exit(1);
  }

  const wrangler = path.join(ctx.repoRoot, 'node_modules/wrangler/bin/wrangler.js');
  const result = spawnSync(
    process.execPath,
    [wrangler, 'pages', 'secret', 'list', '--project-name', pagesProject, '--cwd', ctx.appRoot],
    { cwd: ctx.repoRoot, encoding: 'utf8', env: process.env }
  );
  if (result.error || result.status !== 0) {
    console.error(`[check:secrets] 读取 Pages 项目 ${pagesProject} 的 Secrets 失败（退出码 ${result.status ?? 'error'}）`);
    if (result.stderr?.trim()) console.error(result.stderr.trim());
    process.exit(1);
  }

  const names = parseSecretNames(result.stdout);
  const missing = REQUIRED_SECRETS.filter((name) => !names.has(name));
  if (missing.length) {
    console.error(`[check:secrets] ${id} / ${pagesProject} 缺少生产 Secrets：${missing.join(', ')}`);
    console.error('[check:secrets] 按 ops/deploy/cloudflare/inquiry.md 补齐后重跑闸门（缺值本身即阻断发布）');
    process.exit(1);
  }

  const forbidden = FORBIDDEN_IN_PROD.filter((name) => names.has(name));
  if (forbidden.length) {
    console.error(`[check:secrets] ${id} / ${pagesProject} 生产项目含禁止项：${forbidden.join(', ')}`);
    console.error('[check:secrets] 这些键只允许在本地 .dev.vars；请从生产 Pages Secrets 移除后重跑闸门');
    process.exit(1);
  }

  console.log(`[check:secrets] ${id} / ${pagesProject}：${REQUIRED_SECRETS.length} 个必需 Secrets 齐全、无生产禁止项（仅核验名称，不读取值）`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
