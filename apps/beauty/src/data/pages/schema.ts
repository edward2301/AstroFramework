/**
 * 页面条目的 zod schema（架构唯一 owner）。
 *
 * 条目本身是纯 JSON（entries/<id>.json）；这里补回 definePage 曾提供的编译期检查，
 * 并在 index.ts 的加载期用 safeParse 响亮失败。
 */
import { z } from 'astro/zod';
import { LOCALES, type Locale } from '@astro-framework/core';
import { deepStrict } from '@astro-framework/core';

/** 由 LOCALES 动态生成「每种语言必填」的对象，避免 z.record 对必填键的语义歧义 */
const localeText = () =>
  z.object(Object.fromEntries(LOCALES.map((l) => [l, z.string()])) as Record<Locale, z.ZodString>);

const localeSeo = () =>
  z.object(
    Object.fromEntries(
      LOCALES.map((l) => [l, z.object({ title: z.string(), description: z.string() })])
    ) as Record<Locale, z.ZodObject<{ title: z.ZodString; description: z.ZodString }>>
  );

const localeRecord = <T extends z.ZodType>(schema: T) =>
  z.object(Object.fromEntries(LOCALES.map((l) => [l, schema])) as Record<Locale, T>);

const base = {
  path: z.string().regex(/^\/(?:.*\/)?$/, 'path 必须以 / 开头，且除根路径外以 / 结尾'),
  seo: localeSeo(),
  nav: z
    .object({
      main: z
        .object({ order: z.number(), label: localeText(), dynamic: z.literal('categories').optional() })
        .optional(),
      footer: z
        .union([
          z.object({
            column: z.enum(['products', 'applications', 'resources', 'company', 'contact']),
            order: z.number(),
            label: localeText(),
          }),
          z.object({
            column: z.enum(['products', 'applications']),
            order: z.number(),
            dynamic: z.enum(['categories', 'applications']),
            fallbackLabel: localeText().optional(),
          }),
        ])
        .optional(),
    })
    .optional(),
  heading: localeText().optional(),
  crumb: localeText().optional(),
  draft: z.boolean().optional(),
  /** 纯文案栏目页：没有集合列表与指标，静态装配时不要求 sections 映射 */
  textOnly: z.boolean().optional(),
};

export const pageSchema = deepStrict(z.discriminatedUnion('layout', [
  z.object({ ...base, layout: z.literal('home') }),
  z.object({ ...base, layout: z.literal('products') }),
  z.object({ ...base, layout: z.literal('quote') }),
  z.object({
    ...base,
    layout: z.literal('section'),
    content: localeRecord(
      z.object({ heading: z.string(), intro: z.string(), current: z.string() })
    ),
  }),
  z.object({ ...base, layout: z.literal('notFound') }),
]));

export type PageDef = z.output<typeof pageSchema>;
export type PageSeo = z.output<ReturnType<typeof localeSeo>>[Locale];
export type SectionCopy = z.output<
  ReturnType<typeof localeRecord<z.ZodObject<{ heading: z.ZodString; intro: z.ZodString; current: z.ZodString }>>>
>[Locale];
