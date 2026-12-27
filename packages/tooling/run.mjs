/**
 * 多 app 脚本分发器。
 *
 * 用法：
 *   node packages/tooling/run.mjs <script> [--app <id> | --all] [-- <script args>]
 *
 * 作用：设置 APP=<id> 后执行脚本。分两类：
 *  - 每 app 脚本（dev/check/build/preview/deploy/astro）：在该 app 的 workspace 下执行。
 *  - 全局脚本（validate / check-* / test）：在仓库根执行，由本文件注入 APP env 让 tooling 解析目标 app；
 *    这些脚本本身也接受 `--app <id>`（解析统一在 shared/app-context.mjs 的 appFromArgv / cliAppContext）。
 *
 * `--app` / `--all` 与 `--` 分隔符由本文件消费，其余参数原样透传给目标脚本
 * （如 `npm run astro -- --version`、`npm run dev -- --port 4322`）。
 *
 * 不带 --app 时依次取 APP env、再落默认 app（industry）；--all 遍历全部 app。
 * 这是 app 维度的唯一 CLI 入口；脚本内不要散落 `npm run -w @astro-framework/industry`。
 */
import { spawnSync } from 'node:child_process';
import { resolveApp, appIds } from '@astro-framework/core/app-registry';
import { appFromArgv } from './shared/app-context.mjs';

const [, , script, ...rest] = process.argv;
if (!script) {
  console.error('[run] 用法：node packages/tooling/run.mjs <script> [--app <id> | --all]');
  process.exit(2);
}

/** 这些脚本定义在 app 的 package.json，需切到对应 workspace 执行 */
const PER_APP_SCRIPTS = new Set(['dev', 'check', 'build', 'preview', 'deploy', 'astro']);

const all = rest.includes('--all');

/** 去掉 run.mjs 自己消费的参数，其余透传给目标脚本（保持原有顺序） */
function scriptArgs(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--all' || arg === '--') continue;
    if (arg === '--app') {
      i += 1; // 连取值一起跳过
      continue;
    }
    if (arg.startsWith('--app=')) continue;
    out.push(arg);
  }
  return out;
}
const extra = scriptArgs(rest);
// --app 的解析只在 shared/app-context.mjs 里实现一次，这里复用，避免两套参数规则
let appArg;
try {
  appArg = appFromArgv(rest);
} catch (error) {
  // appFromArgv 的提示已带 [app] 前缀，这里不再叠加
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}

let targets;
try {
  targets = all
    ? appIds().map((id) => resolveApp(id))
    : [resolveApp(appArg)];
} catch (error) {
  console.error(`[run] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}

let failed = false;
for (const app of targets) {
  const env = { ...process.env, APP: app.id };
  const perApp = PER_APP_SCRIPTS.has(script);
  const forwarded = extra.length > 0 ? ['--', ...extra] : [];
  const args = perApp
    ? ['run', script, '--workspace', app.packageName, ...forwarded]
    : ['run', script, ...forwarded]; // 全局脚本在根执行，tooling 经 APP env 解析目标 app
  console.log(`[run] ${script} → ${app.id}${perApp ? ` (${app.packageName})` : ' (root)'}`);
  const result = spawnSync('npm', args, {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  });
  if (result.error) {
    console.error(`[run] ${app.id} 启动失败：${result.error.message}`);
    failed = true;
  } else if (result.status !== 0) {
    console.error(`[run] ${app.id} 的 ${script} 退出码 ${result.status}`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
