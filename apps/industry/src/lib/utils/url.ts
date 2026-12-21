/**
 * 绝对 URL 生成（纯工具，无 SEO 语义）。
 *
 * 唯一域名来源是 `astro.config.mjs` 的 `site`，Astro 注入 `import.meta.env.SITE`。
 * 放这里而非 lib/seo，让 SEO 输出层（components/seo/）与其依赖解耦——组件只需
 * 一个纯函数，不需要知道 SITE_ORIGIN / 结构化数据等 SEO 内部细节。
 * meta.ts re-export 本模块，保持既有 import 路径兼容。
 */

const RAW_SITE: string | undefined = import.meta.env.SITE;

if (!RAW_SITE) {
  throw new Error(
    '[seo] astro.config.mjs 未配置 site。canonical、og:url 与结构化数据的绝对地址都依赖它。'
  );
}

/** 去掉末尾斜杠，避免拼接出 //#organization 这类双斜杠 @id */
export const SITE_ORIGIN = RAW_SITE.replace(/\/+$/, '');

/** 站内基路径：默认 `/`，可由 astro.config.mjs 的 `base` 提供子路径 */
const SITE_BASE: string = import.meta.env.BASE_URL ?? '/';

/** 绝对 URL 生成。canonical、og:url、结构化数据统一走此处。 */
export function absoluteUrl(path: string): string {
  const base = SITE_BASE.endsWith('/') ? SITE_BASE : `${SITE_BASE}/`;
  const relative = path.replace(/^\/+/, '');
  return new URL(`${base}${relative}`, `${SITE_ORIGIN}/`).toString();
}
