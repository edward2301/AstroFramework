/**
 * 详情页装配的共享导出聚合层。
 *
 * 契约类型归属 page-types.ts，共用辅助归属 page-helpers.ts；本文件同时复导出 SEO/取数模块，
 * 使 render.ts（分发器）、catalog-assembly.ts / editorial-assembly.ts（各家族装配）、
 * static.ts（静态页）的外部 import 路径保持不变。
 */
import { existsSync } from 'node:fs';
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
} from '../content/localize';
import { getModelBacklinks, type DetailRelated } from '../content/relations';
import { SITE } from '../../data/site';
import { getPath } from '../utils/getPath';

export * from './page-types';
export * from './page-helpers';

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
