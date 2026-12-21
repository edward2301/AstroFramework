/**
 * 页面条目汇总（唯一登记点）。
 *
 * 新增一个页面 = 在本 app 的 content/pages/ 下新建一个 JSON + 在这里加一行 import 与一项。
 * 这一行是刻意的：它让 Node 侧（packages/tooling/validate-content.mjs）与 Astro 侧
 * 导入同一个模块，校验规则与运行时数据不可能出现两份副本。
 *
 * 不用 import.meta.glob 自动扫目录：该 API 只存在于 Vite，纯 Node 脚本里没有。
 * 所有 JSON 显式静态导入并带 with { type: 'json' }，由 pageSchema.safeParse 把关。
 */
import aboutRaw from '../../../content/pages/about.json' with { type: 'json' };
import applicationsRaw from '../../../content/pages/applications.json' with { type: 'json' };
import caseStudiesRaw from '../../../content/pages/case-studies.json' with { type: 'json' };
import certificationsRaw from '../../../content/pages/certifications.json' with { type: 'json' };
import homeRaw from '../../../content/pages/home.json' with { type: 'json' };
import notFoundRaw from '../../../content/pages/not-found.json' with { type: 'json' };
import privacyRaw from '../../../content/pages/privacy.json' with { type: 'json' };
import productsRaw from '../../../content/pages/products.json' with { type: 'json' };
import quoteRaw from '../../../content/pages/quote.json' with { type: 'json' };
import downloadsRaw from '../../../content/pages/resources-downloads.json' with { type: 'json' };
import faqRaw from '../../../content/pages/resources-faq.json' with { type: 'json' };
import guidesRaw from '../../../content/pages/resources-guides.json' with { type: 'json' };
import { pageSchema, type PageDef, type PageSeo } from './schema.ts';
import type { Locale } from '@astro-framework/core';

const load = (raw: unknown, id: string): PageDef => {
  const result = pageSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`[pages] ${id} 不符合页面契约：${result.error.message}`);
  }
  return result.data;
};

export const PAGES = {
  home: load(homeRaw, 'home'),
  products: load(productsRaw, 'products'),
  about: load(aboutRaw, 'about'),
  quote: load(quoteRaw, 'quote'),
  applications: load(applicationsRaw, 'applications'),
  caseStudies: load(caseStudiesRaw, 'caseStudies'),
  certifications: load(certificationsRaw, 'certifications'),
  guides: load(guidesRaw, 'guides'),
  faq: load(faqRaw, 'faq'),
  downloads: load(downloadsRaw, 'downloads'),
  notFound: load(notFoundRaw, 'notFound'),
  privacy: load(privacyRaw, 'privacy'),
} satisfies Record<string, PageDef>;

export type PageId = keyof typeof PAGES;

/**
 * 已发布页面：draft 条目不建路由、不进导航。
 */
export function publishedPages(): PageDef[] {
  return (Object.values(PAGES) as PageDef[]).filter((def) => !def.draft);
}

/**
 * 已发布页面（带 id），供路由分发器枚举。
 */
export function publishedPageEntries(): { id: PageId; def: PageDef }[] {
  return allPageEntries().filter(({ def }) => !def.draft);
}

/** 全部条目（含 id），不对外导出 */
function allPageEntries(): { id: PageId; def: PageDef }[] {
  return (Object.keys(PAGES) as PageId[]).map((id) => ({ id, def: PAGES[id] as PageDef }));
}

/** 取某页面的条目；id 由类型约束，不会拼错 */
export function pageDef(id: PageId): PageDef {
  return PAGES[id];
}

/** 取某页面某语言的 SEO 文案；类型已保证语言齐全，缺失只可能是运行时篡改 */
export function pageSeo(id: PageId, locale: Locale): PageSeo {
  const seo = PAGES[id].seo[locale];
  if (!seo) {
    throw new Error(`[seo] 页面 ${id} 缺少 ${locale} 语言的标题与描述`);
  }
  return seo;
}

export { crumbLabel } from './contract.ts';
export type { PageDef, PageSeo } from './schema.ts';
export type { FooterColumnKey } from '../navigation.ts';
