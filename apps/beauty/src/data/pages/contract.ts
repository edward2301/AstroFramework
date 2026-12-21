/**
 * 页面契约（公共层）。
 *
 * 本文件只放类型与不变量，**不允许出现任何页面文案**。
 * 页面文案一律写在 `content/pages/<页面>.json` 里 —— 一个页面一个文件，互不相干。
 *
 * 三层约定：
 *   · contract.ts（本文件）  定义"什么算一个页面"
 *   · content/pages/*.json  一个页面 = 一个文件，只写该页的数据
 *   · index.ts               唯一汇总点，只增不改
 *
 * 新增页面不需要动 render.ts / 路由分发器 / navigation.ts：
 * 路由由 index.ts 汇总后自动枚举，导航由条目里的 nav 字段自动派生。
 */
import type { Locale } from '@astro-framework/core';
import type { PageDef } from './schema.ts';

export type { PageDef };

/**
 * 返回该页面的面包屑当前项文案。
 *
 * 三级：显式 crumb → 页面标题（heading，栏目页为 content.heading）→ SEO 标题。
 * 询价页需要显式 crumb：它在主导航里叫「联系」，面包屑叫「获取报价」。
 */
export function crumbLabel(def: PageDef, locale: Locale): string {
  if (def.crumb) return def.crumb[locale];
  if (def.heading) return def.heading[locale];
  return def.layout === 'section' ? def.content[locale].heading : def.seo[locale].title;
}
