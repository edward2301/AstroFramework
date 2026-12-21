/**
 * app 注册表：多 app 脚手架的事实源。
 *
 * 每个 app 是一个独立部署单元：一个 Cloudflare Pages 项目、一份 wrangler.toml、
 * 一份行业配置、一份内容树、一个域名。一个 app 的一次部署仍只产出一个站点
 * （一个 INDUSTRY + 一套语言 + 一个 origin），SEO/i18n 单源语义不变。
 *
 * 本模块是纯数据 + resolver，不 import 任何具体 app（避免循环依赖）。
 * tooling / 根脚本 / CI 一律经此解析，不得散落 apps/industry 硬编码。
 */

export interface AppDef {
  /** app 短名，如 industry / beauty（按实际注册的 app） */
  id: string;
  /** npm workspace 包名 */
  packageName: string;
  /** 仓库相对路径 */
  dir: string;
  srcDir: string;
  publicDir: string;
  functionsDir: string;
  /** 内容根：每个 app 各自持有 apps/<id>/content（含 config/data/dict/pages） */
  contentDir: string;
  /** 行业激活配置（仓库相对） */
  industryConfig: string;
  /** 该 app 的 wrangler.toml（仓库相对） */
  wranglerConfig: string;
  /** Cloudflare Pages 项目名，全仓唯一 */
  pagesProject: string;
  /** 构建产物目录（仓库相对） */
  distDir: string;
  /** 默认 app（不带 --app 时使用） */
  default?: boolean;
}

export const APPS: readonly AppDef[] = [
  {
    id: 'industry',
    packageName: '@astro-framework/industry',
    dir: 'apps/industry',
    srcDir: 'apps/industry/src',
    publicDir: 'apps/industry/public',
    functionsDir: 'apps/industry/functions',
    contentDir: 'apps/industry/content',
    industryConfig: 'apps/industry/content/config/vertical.json',
    wranglerConfig: 'apps/industry/wrangler.toml',
    pagesProject: 'industry',
    distDir: 'apps/industry/dist',
    default: true,
  },
  {
    id: 'beauty',
    packageName: '@astro-framework/beauty',
    dir: 'apps/beauty',
    srcDir: 'apps/beauty/src',
    publicDir: 'apps/beauty/public',
    functionsDir: 'apps/beauty/functions',
    contentDir: 'apps/beauty/content',
    industryConfig: 'apps/beauty/content/config/vertical.json',
    wranglerConfig: 'apps/beauty/wrangler.toml',
    pagesProject: 'beauty',
    distDir: 'apps/beauty/dist',
  },
] as const;

const DEFAULT_APP: AppDef = APPS.find((a) => a.default) ?? APPS[0];

/** 注册表声明的默认 app id（不受 APP env 影响，供 doc-sync 校对 release default）。 */
export function defaultAppId(): string {
  return DEFAULT_APP.id;
}

/** 全部 app id（CI matrix / --all 用） */
export function appIds(): string[] {
  return APPS.map((a) => a.id);
}

/** 读取 APP  env（Node 环境）；浏览器/无 process 时返回 undefined */
function envAppId(): string | undefined {
  const p = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return p?.env?.APP;
}

/**
 * 解析目标 app。优先显式参数，其次 APP env，最后默认 app。
 * 未知 id 直接抛错，不静默回落——避免把部署发到错误的项目。
 */
export function resolveApp(input?: string): AppDef {
  const id = input ?? envAppId();
  if (!id) return DEFAULT_APP;
  const app = APPS.find((a) => a.id === id);
  if (!app) {
    throw new Error(`[app-registry] 未知 app「${id}」。可用：${appIds().join(', ')}`);
  }
  return app;
}

/**
 * 按目录反查 app（如 `apps/beauty`）。
 *
 * 用于从「我正在构建的 app 目录」推导内容树，而不是读 APP env ——
 * 裸 `astro build` 不设 APP，读 env 会一律回落到默认 app，把别的站的内容当成本站的。
 */
export function resolveAppByDir(dir: string): AppDef {
  const normalized = dir.replace(/\\/g, '/').replace(/\/+$/, '');
  const app = APPS.find((a) => a.dir === normalized);
  if (!app) {
    throw new Error(`[app-registry] 目录「${dir}」不属于任何已登记 app。可用：${APPS.map((a) => a.dir).join(', ')}`);
  }
  return app;
}
