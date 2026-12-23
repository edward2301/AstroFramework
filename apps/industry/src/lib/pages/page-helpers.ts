/**
 * 页面装配共用的辅助函数（modelRef / relatedLinksFor / faqAnswerText / formatFact）。
 * 由 page-assembly-shared.ts 聚合导出，对外 import 路径保持不变。
 */
import type { CollectionEntry } from 'astro:content';
import { modelView, applicationView, caseView, downloadView } from '../content/localize';
import { getDetailRelated, type DetailRelated } from '../content/relations';
import { detailPath } from '../../data/routes';
import { INDUSTRY, DISCONTINUED } from '../../data/industry.config';
import { localeOfEntryId, bareSlug, localizePath, type Locale } from '@astro-framework/core';
import type { Dict } from '../../i18n/ui';
import type { DetailRelatedLinks } from './page-types';

/** 问答正文 → 结构化数据里的纯文本答案。空白归一，不改写字句。 */
export function faqAnswerText(body: string | undefined): string {
  return (body ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .join('\n\n');
}

/** 详情页「相关型号」列表共用的引用映射（应用 / 案例 / 指南 / 问答四处同构）。 */
export function modelRef(entry: CollectionEntry<'models'>, locale: Locale) {
  const mv = modelView(entry, locale);
  return {
    id: entry.id,
    categoryId: entry.data.category.id,
    code: mv.code,
    name: mv.name,
  };
}

export async function relatedLinksFor(modelIds: string[], locale: Locale): Promise<DetailRelatedLinks> {
  const rel: DetailRelated = await getDetailRelated(modelIds);
  const guides = rel.guides.filter((g) => localeOfEntryId(g.id) === locale);
  return {
    applications: rel.applications.map((a) => {
      const v = applicationView(a, locale);
      return { label: v.name, href: localizePath(locale, detailPath.application(a.id)) };
    }),
    cases: rel.cases.map((c) => ({
      label: caseView(c, locale).title,
      href: localizePath(locale, detailPath.caseStudy(c.id)),
    })),
    guides: guides.map((g) => ({
      label: g.data.title,
      href: localizePath(locale, detailPath.guide(bareSlug(g.id))),
    })),
    downloads: rel.downloads.map((d) => ({
      label: downloadView(d, locale).title,
      href: d.data.file,
    })),
  };
}

/**
 * 参数单源投影：实现在 spec-projection.ts（纯函数、可被单测直接 import）。
 * 此处 re-export，保持 catalog-assembly / static 的 import 路径不变。
 */
export { projectSpecs } from './spec-projection';

/** 事实行字段取值：引用类字段不盲取，status 走字典标签。 */
type FactKey = (typeof INDUSTRY.schema.model.factFields)[number]['key'];
export function formatFact(key: FactKey, view: ReturnType<typeof modelView>, dict: Dict): string {
  switch (key) {
    case 'certifications':
      return view.certifications.join(' / ');
    case 'status':
      return view.status === DISCONTINUED ? dict.category.discontinued : dict.products.active;
    case 'code':
    case 'name':
      return view[key] ?? '';
    default:
      return '';
  }
}
