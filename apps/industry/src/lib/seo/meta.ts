import { applyTitleSuffix } from './branding';

/**
 * 标题与描述的组装。
 *
 * 原则：标题与描述由编辑在内容中显式提供，不用模板自动拼接。
 * 自动拼接会让 300 个型号页产出 300 条结构雷同的标题，既无区分度，
 * 也可能因截断产生语义破损。此处只做品牌后缀补全与首尾空白修剪；
 * 内容质量（空值、重复、语言错配、堆砌、占位词）由构建期 validate-content 负责。
 */

export interface MetaResult {
  title: string;
  description: string;
}

/**
 * 补全品牌后缀并修剪首尾空白。
 *
 * 此处不校验标题/描述的数值长度：搜索结果展示宽度是动态的，
 * 单一区间既不是排名因素也不是索引规则，硬编码会机械截断真实参数。
 * 但空值是真正的错误（缺失元标签），直接抛错；其余内容质量由构建期
 * packages/tooling/validate-content.mjs 负责。
 *
 * @param pageLabel 出错时用于定位的页面标识
 */
export function buildMeta(
  rawTitle: string,
  rawDescription: string,
  pageLabel = ''
): MetaResult {
  const problems: string[] = [];
  if (!rawTitle || rawTitle.trim() === '') problems.push('标题为空');
  if (!rawDescription || rawDescription.trim() === '') problems.push('描述为空');
  if (problems.length > 0) {
    throw new Error(`[seo] ${pageLabel ? `${pageLabel}：` : ''}${problems.join('；')}`);
  }

  // 后缀拼接的唯一实现在 branding.ts，校验脚本与此共用
  return {
    title: applyTitleSuffix(rawTitle),
    description: rawDescription.trim(),
  };
}

// 域名与绝对地址是纯工具，实现在 lib/utils/url.ts；此处 re-export 保持既有 import 路径兼容。
// 唯一域名来源仍是 astro.config.mjs 的 `site`（Astro 注入 import.meta.env.SITE）。
export { SITE_ORIGIN, absoluteUrl } from '../utils/url';
