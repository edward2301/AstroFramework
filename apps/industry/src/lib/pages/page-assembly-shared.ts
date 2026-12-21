/**
 * 详情页装配的共享类型与辅助函数。
 *
 * 由 render.ts（分发器）、catalog-assembly.ts / editorial-assembly.ts（各家族装配）、
 * static.ts（静态页）共用。从此处集中导出，避免 render 与 assembly 之间的循环依赖；
 * render.ts re-export 这些符号，外部（路由/组件）的 import 路径保持不变。
 */
import { existsSync } from 'node:fs';
import type { CollectionEntry } from 'astro:content';
import type { RenderedContent } from '../content/guides';
import { buildMeta } from '../seo/meta';
import {
  articleSchema,
  breadcrumbSchema,
  collectionSchema,
  faqSchema,
  productSchema,
} from '../seo/schema';
import {
  categoryCrumbs,
  modelCrumbs,
  sectionCrumbs,
  type Crumb,
} from '../seo/breadcrumb';
import { crumbLabel, pageDef, type PageId } from '../../data/pages';
import { ROUTES, detailPath } from '../../data/routes';
import { INDUSTRY, DISCONTINUED, type ModelStatus } from '../../data/industry.config';
import { t, type Dict } from '../../i18n/ui';
import type { DimensionId } from '../../data/conditions';
import { entryIdFor, localeOfEntryId, bareSlug, localizePath, type Locale } from '@astro-framework/core';
import { getCategory } from '../content/categories';
import { getModelDetail, getModelsByCategory } from '../content/models';
import { getApplication } from '../content/applications';
import { getCaseDetail } from '../content/cases';
import { getGuideDetail } from '../content/guides';
import { getFaqDetail } from '../content/faqs';
import {
  categoryView,
  modelView,
  applicationView,
  caseView,
  downloadView,
} from '../content/localize';
import { getDetailRelated, getModelBacklinks, type DetailRelated } from '../content/relations';
import { SITE } from '../../data/site';
import type { organizationFor } from '../../data/organization';
import { getPath } from '../utils/getPath';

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

/** 详情页关联数据：把反查到的原始条目本地化成 {label, href} 结构。 */
export type DetailRelatedLinks = {
  applications: { label: string; href: string }[];
  cases: { label: string; href: string }[];
  guides: { label: string; href: string }[];
  downloads: { label: string; href: string }[];
};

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

/**
 * getStaticPaths 传给路由文件、再转交 loadPage 的路由参数。
 * 用 type alias 而非 interface：Astro 的 GetStaticPaths 要求 props 可赋值给 Record<string, any>。
 */
export type PageInput =
  | { kind: 'static'; pageId: PageId; locale: Locale }
  | { kind: 'category'; locale: Locale; categoryId: string }
  | { kind: 'model'; locale: Locale; modelId: string }
  | { kind: 'application'; locale: Locale; entryId: string }
  | { kind: 'caseStudy'; locale: Locale; entryId: string }
  | { kind: 'guide'; locale: Locale; entryId: string }
  | { kind: 'faqDetail'; locale: Locale; entryId: string };

export type CategoryView = ReturnType<typeof categoryView>;
/** content 层原始视图（只透传 specs） */
export type RawModelView = ReturnType<typeof modelView>;
/** 装配层投影后的视图：specs + 由 specs 派生的首屏/规格视图 */
export type ModelView = RawModelView & {
  keyParams: { k: string; v: string }[];
  specGroups: { title: string; rows: { k: string; v: string }[] }[];
};

export type BodyKey =
  | 'home'
  | 'section'
  | 'products'
  | 'category'
  | 'model'
  | 'application'
  | 'caseStudy'
  | 'guide'
  | 'faqDetail'
  | 'quote'
  | 'notFound';

export interface PageCommon {
  locale: Locale;
  /** 语言无关路径，如 /products/sensor-a/ */
  path: string;
  title: string;
  description: string;
  /** 本页主图的产物路径（/_astro/xxx.webp）；缺省时 og:image 用全站默认图 */
  image?: string;
  ogType?: 'product';
  noindex?: boolean;
  /** 语言切换器在当前语言下的落点，仅 404 需要显式指定 */
  switchPath?: string;
  schemas: unknown[];
  body: BodyKey;
}

export type RenderedPage = PageCommon &
  (
    | {
        body: 'home';
        bodyProps: {
          locale: Locale;
          categories: { id: string; name: string; intro: string; image?: string }[];
          conditions: {
            id: DimensionId;
            image: string;
            modelCount: number;
            values: { id: string; count: number }[];
            href: string;
            name: string;
            summary: string;
          }[];
          /** 目录内的型号总数 —— 导语引用它，与首页展示的卡片数是两回事 */
          totalModels: number;
        };
      }
    | {
        body: 'section';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          heading: string;
          body: { intro: string; current: string };
          items: { title: string; meta?: string; href: string; badge?: string; image?: string }[];
          metrics: { value: string; label: string }[];
        };
      }
    | {
        body: 'products';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          categories: {
            id: string;
            name: string;
            intro: string;
            modelCount: number;
            image?: string;
          }[];
          models: {
            id: string;
            categoryId: string;
            categoryName: string;
            code: string;
            name: string;
            status: ModelStatus;
            keyParams: { k: string; v: string }[];
            image?: string;
            conditions: Partial<Record<DimensionId, string>>;
            conditionLabels: string[];
          }[];
          dimensions: {
            id: DimensionId;
            name: string;
            values: { id: string; label: string }[];
          }[];
          statusFilter: boolean;
          keyParamCount: number;
          totalModels: number;
        };
      }
    | {
        body: 'category';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          categoryId: string;
          category: CategoryView;
          models: {
            id: string;
            code: string;
            name: string;
            status: ModelStatus;
            cells: string[];
            image?: string;
            facts: { label: string; value: string; kind?: 'chips' | 'text' }[];
          }[];
          applications: { id: string; name: string; condition: string; models: { id: string; code: string }[] }[];
          discontinuedCount: number;
        };
      }
    | {
        body: 'model';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          model: ModelView;
          image?: string;
          datasheet?: { path: string; available: boolean };
          replacements: {
            id: string;
            categoryId: string;
            code: string;
            name: string;
          }[];
          applications: { id: string; name: string; condition: string }[];
          cases: { id: string; title: string }[];
          siblings: { id: string; categoryId: string; code: string }[];
        };
      }
    | {
        body: 'application';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          application: {
            name: string;
            condition: string;
            criteria: string[];
            cautions: string[];
          };
          models: { id: string; categoryId: string; code: string; name: string }[];
          detailRelated: DetailRelatedLinks;
        };
      }
    | {
        body: 'caseStudy';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          caseStudy: {
            title: string;
            background: string;
            requirements: string[];
            selection: string;
            results: string[];
            date: string;
          };
          models: { id: string; categoryId: string; code: string; name: string }[];
          detailRelated: DetailRelatedLinks;
        };
      }
    | {
        body: 'guide';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          guide: { title: string; tldr: string; updated: string };
          Content: RenderedContent;
          models: { id: string; categoryId: string; code: string; name: string }[];
          detailRelated: DetailRelatedLinks;
        };
      }
    | {
        body: 'faqDetail';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          question: string;
          Content: RenderedContent;
          models: { id: string; categoryId: string; code: string; name: string }[];
          related: { id: string; question: string }[];
          detailRelated: DetailRelatedLinks;
        };
      }
    | {
        body: 'quote';
        bodyProps: {
          locale: Locale;
          crumbs: Crumb[];
          inquiryEndpoint: string;
          responseText: string;
          exampleModelCode?: string;
          org: {
            email: string;
            telephone: string;
            address: ReturnType<typeof organizationFor>['address'];
          };
        };
      }
    | { body: 'notFound'; bodyProps: { locale: Locale } }
  );

// 供 assembly 文件复用的重导出（避免它们各自重复 import SEO/取数模块）
export {
  buildMeta, articleSchema, breadcrumbSchema, collectionSchema, faqSchema, productSchema,
  categoryCrumbs, modelCrumbs, sectionCrumbs, crumbLabel, pageDef, ROUTES, detailPath,
  INDUSTRY, DISCONTINUED, t, SITE, getPath,
  getCategory, getModelDetail, getModelsByCategory, getApplication, getCaseDetail,
  getGuideDetail, getFaqDetail, categoryView, modelView, applicationView, caseView,
  getModelBacklinks, entryIdFor, localeOfEntryId, bareSlug, localizePath, existsSync,
};
export type { Crumb, PageId, ModelStatus, DimensionId, Locale, Dict, RenderedContent, DetailRelated };
