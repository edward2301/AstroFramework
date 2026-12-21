/**
 * tooling 的统一 app 路径解析。
 *
 * 所有校验/构建脚本经此拿 app 与仓库路径，不再硬编码 apps/industry。
 * app 事实源是 @astro-framework/core/app-registry。
 *
 * 目标 app 的优先级：`--app <id>` 参数 > APP env（run.mjs / CI 设置）> 默认 app（industry）。
 * 参数解析只在这里实现一次，脚本不要再各写 `process.argv.indexOf('--app')`。
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveApp } from '@astro-framework/core/app-registry';
import { loadIndustryConfig } from './industry-loader.mjs';

/** 仓库根 = packages/tooling/shared/ 上三级 */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * 产物里的 app 归属标记文件名。
 *
 * 由 build-guard 写在各 app 的 dist 根下（`{ "app": "<id>" }`），
 * 供 check:layout 确认 preview 端口上服务的确实是目标 app —— 端口固定，
 * 复用别的 app 的 preview 会量错站点。不是页面资源，不参与 SEO。
 */
export const APP_MARKER = '_app-marker.json';

/** `--app` 的两种写法：`--app beauty` 与 `--app=beauty` */
const APP_FLAG = '--app';
const APP_FLAG_EQ = '--app=';

/**
 * 从参数里取 `--app <id>` / `--app=<id>`。
 *
 * @param {string[]} [argv] 参数段（不含 node 与脚本路径），默认取 process.argv.slice(2)
 * @returns {string | undefined} 未指定时返回 undefined，交由 APP env / 默认 app 兜底
 * @throws {Error} `--app` 后缺值（含后面直接跟另一个开关）时抛错，避免静默回落到默认 app
 */
export function appFromArgv(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === APP_FLAG) {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('[app] --app 缺少参数');
      return value;
    }
    if (arg.startsWith(APP_FLAG_EQ)) {
      const value = arg.slice(APP_FLAG_EQ.length);
      if (!value) throw new Error('[app] --app 缺少参数');
      return value;
    }
  }
  return undefined;
}

/**
 * 去掉 `--app` 及其取值，供脚本继续解析自己的位置参数
 * （如 `check:layout` 的视口宽度）。与 `appFromArgv` 共用同一条开关定义。
 */
export function stripAppArgs(argv = process.argv.slice(2)) {
  const out = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === APP_FLAG) {
      i += 1; // 连取值一起跳过
      continue;
    }
    if (arg.startsWith(APP_FLAG_EQ)) continue;
    if (arg === '--') continue; // npm run ... -- <args> 的分隔符不是位置参数
    out.push(arg);
  }
  return out;
}

/**
 * CLI 入口的 app 上下文：`--app` > APP env > 默认 app。
 * 脚本的 CLI 分支统一用它，不要直接 `getAppContext()`，否则 `--app` 会被静默忽略。
 *
 * 参数错误（缺值 / 未知 app）在这里收敛成一行提示 + 退出码 2：
 * 这类是用户输入错误，打印堆栈只会掩盖真正原因；CI 也能按退出码区分「参数错」与「检查未通过」。
 */
export function cliAppContext(argv = process.argv.slice(2)) {
  try {
    return getAppContext(appFromArgv(argv));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}

/**
 * 解析 app 上下文。
 * @param {string} [input] 显式 app id；缺省读 APP env，再缺省用默认 app
 */
export function getAppContext(input) {
  const app = resolveApp(input);
  return {
    app,
    repoRoot: REPO_ROOT,
    appRoot: path.join(REPO_ROOT, app.dir),
    srcDir: path.join(REPO_ROOT, app.srcDir),
    contentDir: path.join(REPO_ROOT, app.contentDir),
    distDir: path.join(REPO_ROOT, app.distDir),
    publicDir: path.join(REPO_ROOT, app.publicDir),
    functionsDir: path.join(REPO_ROOT, app.functionsDir),
  };
}

/**
 * 动态加载目标 app 的行业激活配置（Node 24 类型擦除，无需构建）。
 * 供 tooling 取代静态 app 源码导入：直接读 app 的 content/config/vertical.json，不依赖物理 src。
 *
 * ctx 必须显式传入，不提供「读 APP env」的默认值：默认值会让 `--app beauty`
 * 时悄悄加载 industry 的配置（拿错行业的文案/占位规则），而且报错点离调用处很远。
 * CLI 用 `cliAppContext()` 解析，构建钩子用 `getAppContext(app)`。
 *
 * @param {ReturnType<typeof getAppContext>} ctx
 */
export async function loadIndustry(ctx) {
  if (!ctx?.appRoot) {
    throw new Error(
      '[app] loadIndustry 需要显式 app 上下文：CLI 用 cliAppContext()，构建钩子用 getAppContext(app)'
    );
  }
  return { INDUSTRY: loadIndustryConfig(ctx) };
}

/**
 * 动态加载目标 app 的模块集（validate-content 等脚本用），来自 app 自己的物理 src。
 *
 * 与 `loadIndustry` 同理：ctx 必传，不读 APP env。默认值会让 `--app beauty`
 * 时加载 industry 的模块（校验的是另一个站的内容与文案规则），而且报错点远离调用处。
 *
 * @param {ReturnType<typeof getAppContext>} ctx
 */
export async function loadAppModules(ctx) {
  if (!ctx?.appRoot) {
    throw new Error(
      '[app] loadAppModules 需要显式 app 上下文：CLI 用 cliAppContext()，构建钩子用 getAppContext(app)'
    );
  }
  const src = path.join(ctx.appRoot, 'src');
  const imp = (rel) => import(/* @vite-ignore */ pathToFileURL(path.join(src, rel)).href);
  const [site, organization, pages, branding, copy] = await Promise.all([
    imp('data/site.ts'),
    imp('data/organization.ts'),
    imp('data/pages/index.ts'),
    imp('lib/seo/branding.ts'),
    imp('lib/seo/copy.ts'),
  ]);
  return {
    SITE: site.SITE,
    ORGANIZATION: organization.ORGANIZATION,
    PAGES: pages.PAGES,
    applyTitleSuffix: branding.applyTitleSuffix,
    findDescriptionIssues: copy.findDescriptionIssues,
    findTitleIssues: copy.findTitleIssues,
    hasPlaceholder: copy.hasPlaceholder,
    INDUSTRY: loadIndustryConfig(ctx),
  };
}
