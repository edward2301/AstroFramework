/**
 * 内容配置薄壳。
 *
 * 集合定义与 schema 由 `@astro-framework/content/schema` 统一提供（架构归内容包），
 * 这里只注入当前行业的配置值。Astro 要求 content.config.* 位于 srcDir，故保留本文件。
 */
import { reference } from 'astro:content';
import { INDUSTRY } from './data/industry.config.ts';
import { createSchema } from '@astro-framework/content/schema';

// reference 在 app 侧注入：包内只用真实 subpath，避免 astro:content 虚拟模块在 Node 上下文崩溃，
// 同时保留各集合 id 的字面量类型。
const schema = createSchema(INDUSTRY, {
  categories: reference('categories'),
  models: reference('models'),
  applications: reference('applications'),
  cases: reference('cases'),
  faqs: reference('faqs'),
}, {
  // 本 app 的内容根：从 src/ 上一级到 apps/__APP_ID__/，再进 content/。
  // 各 app 各自持有内容树，互不共享。
  contentRoot: new URL('../content/', import.meta.url),
});

export const collections = schema.collections;
export const modelLocales = schema.modelLocales;
export const categoryLocales = schema.categoryLocales;
export const applicationLocales = schema.applicationLocales;
export const caseLocales = schema.caseLocales;
export const aboutLocales = schema.aboutLocales;
export const downloadLocales = schema.downloadLocales;
