/**
 * 路由清单：按版式分组，供各自的页面文件取 `getStaticPaths`。
 *
 * 唯一事实源仍是页面条目（`data/pages`）与内容集合——本文件只做「版式/集合 → 路由」的
 * 分类，不手写任何路径。这样拆路由是为了 CSS 按页下发：每个页面文件只 import 自己的 Body，
 * 未进入该页面的组件样式就不会被打进它的 CSS。
 *
 * 默认语言的路由在 `src/pages/`，其余语言在 `src/pages/[lang]/`（同一套版式文件镜像），
 * 参数由 `isDefaultLocale` / `langSegment` / `lastSegment` / `restSegments` 统一换算。
 */
import {
  DEFAULT_LOCALE,
  LOCALE_PREFIX,
  LOCALES,
  bareSlug,
  type Locale,
} from '@astro-framework/core';
import { publishedPageEntries } from '../../data/pages';
import { detailPath } from '../../data/routes';
import type { PageInput } from './render';
import { getAllCategories } from '../content/categories';
import { getAllModels } from '../content/models';
import { getAllApplications } from '../content/applications';
import { getAllCases } from '../content/cases';
import { getAllGuides } from '../content/guides';
import { getAllFaqs } from '../content/faqs';

export interface RouteSpec {
  locale: Locale;
  /** 语言无关路径，如 /products/a1/ */
  path: string;
  props: PageInput;
}

/** 静态页按版式取路由；404 不进路由（由 pages/404.astro 与 pages/[lang]/404.astro 独立产出） */
export function pageRoutes(layout: 'home' | 'products' | 'quote' | 'section'): RouteSpec[] {
  const entries = publishedPageEntries().filter(({ def }) => def.layout === layout);
  return LOCALES.flatMap((locale) =>
    entries.map(({ id, def }) => ({
      locale,
      path: def.path,
      props: { kind: 'static', pageId: id, locale } as PageInput,
    }))
  );
}

/** 品类与型号共用 /products/<id>/ 一段，必须放在同一个路由文件里 */
export async function productDetailRoutes(): Promise<RouteSpec[]> {
  const categories = await getAllCategories();
  // 含停产型号：停产页要保留站内入口，否则只在 sitemap 里存在
  const models = await getAllModels(true);
  return LOCALES.flatMap((locale) => [
    ...categories.map((c) => ({
      locale,
      path: detailPath.category(c.id),
      props: { kind: 'category', categoryId: c.id, locale } as PageInput,
    })),
    ...models.map((m) => ({
      locale,
      path: detailPath.model(m.id),
      props: { kind: 'model', modelId: m.id, locale } as PageInput,
    })),
  ]);
}

export async function applicationRoutes(): Promise<RouteSpec[]> {
  const applications = await getAllApplications();
  return LOCALES.flatMap((locale) =>
    applications.map((a) => ({
      locale,
      path: detailPath.application(a.id),
      props: { kind: 'application', entryId: a.id, locale } as PageInput,
    }))
  );
}

export async function caseRoutes(): Promise<RouteSpec[]> {
  const cases = await getAllCases();
  return LOCALES.flatMap((locale) =>
    cases.map((c) => ({
      locale,
      path: detailPath.caseStudy(c.id),
      props: { kind: 'caseStudy', entryId: c.id, locale } as PageInput,
    }))
  );
}

/** 指南与问答按目录分语言（guides/zh/*.md）：缺译时不生成页面，不造「英文正文 + 中文标题」的假页 */
export async function guideRoutes(): Promise<RouteSpec[]> {
  const routes: RouteSpec[] = [];
  for (const locale of LOCALES) {
    for (const g of await getAllGuides(locale)) {
      const slug = bareSlug(g.id);
      routes.push({
        locale,
        path: detailPath.guide(slug),
        props: { kind: 'guide', entryId: slug, locale } as PageInput,
      });
    }
  }
  return routes;
}

export async function faqRoutes(): Promise<RouteSpec[]> {
  const routes: RouteSpec[] = [];
  for (const locale of LOCALES) {
    for (const f of await getAllFaqs(locale)) {
      const slug = bareSlug(f.id);
      routes.push({
        locale,
        path: detailPath.faq(slug),
        props: { kind: 'faqDetail', entryId: slug, locale } as PageInput,
      });
    }
  }
  return routes;
}

export const isDefaultLocale = (locale: Locale): boolean => locale === DEFAULT_LOCALE;

/** `[lang]` 段的值（去掉前缀斜杠） */
export const langSegment = (locale: Locale): string => LOCALE_PREFIX[locale].replace(/^\//, '');

/** `[id]` 段：路径末段 */
export function lastSegment(path: string): string {
  const parts = path.replace(/^\/+|\/+$/g, '').split('/');
  return parts[parts.length - 1] ?? '';
}

/** `[...section]` 段：去掉首尾斜杠的完整路径（可含多段） */
export const restSegments = (path: string): string => path.replace(/^\/+|\/+$/g, '');
