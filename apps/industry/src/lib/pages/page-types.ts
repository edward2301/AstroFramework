/**
 * 页面装配的契约类型（PageInput / PageCommon / RenderedPage / BodyKey 等）。
 * 由 page-assembly-shared.ts 聚合导出，对外 import 路径保持不变。
 */
import type { RenderedContent } from '../content/guides';
import type { categoryView, modelView } from '../content/localize';
import type { Crumb } from '../seo/breadcrumb';
import type { PageId } from '../../data/pages';
import type { ModelStatus } from '../../data/industry.config';
import type { DimensionId } from '../../data/conditions';
import type { Locale } from '@astro-framework/core';
import type { organizationFor } from '../../data/organization';

/** 详情页关联数据：把反查到的原始条目本地化成 {label, href} 结构。 */
export type DetailRelatedLinks = {
  applications: { label: string; href: string }[];
  cases: { label: string; href: string }[];
  guides: { label: string; href: string }[];
  downloads: { label: string; href: string }[];
};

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
