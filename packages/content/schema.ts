import { defineCollection } from 'astro/content/config';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { LOCALES, CONTENT_COLLECTIONS } from '@astro-framework/core';

/** schema 只依赖行业配置中被 zod 约束使用到的字段，避免反向依赖 app。 */
type IndustryLike = {
  schema: {
    model: { keyParamCount: number };
    category: {
      introMin: number;
      introMinTranslated: number;
      comparison: { min: number; max: number };
    };
    application: { recommended: { min: number; max: number } };
    about: { sectionsMin: number };
    enums: {
      modelStatus: readonly [string, ...string[]];
      faqCluster: readonly [string, ...string[]];
      docType: readonly [string, ...string[]];
    };
  };
};

/**
 * 参数值的可选语言覆盖（specs 单源的翻译层）。
 * value 为源语言值：数值、单位、型号编码、国际通用符号等语言中性内容不必重复填写；
 * 只有自然语言值（如 Serum / Dewy）才需要 locales.<lang>.value。
 * label 仅用于少数自由文本标签的翻译；常规参数标签仍统一从 dict/domain.json 读取。
 *
 * value / label 拒绝空串与纯空格：字段缺失时由投影层回退源语言值，
 * 空串不能当作「隐藏该字段」的开关。
 */
export const specLocaleSchema = z.object({
  value: z.string().refine((v) => v.trim().length > 0, 'spec locale value 不能为空或纯空格').optional(),
  label: z.string().refine((v) => v.trim().length > 0, 'spec locale label 不能为空或纯空格').optional(),
});

export function createSchema<
  const MS extends readonly [string, ...string[]],
  const FC extends readonly [string, ...string[]],
  const DT extends readonly [string, ...string[]],
  RCat extends z.ZodType,
  RMod extends z.ZodType,
  RApp extends z.ZodType,
  RCase extends z.ZodType,
  RFaq extends z.ZodType
>(INDUSTRY: IndustryLike & {
  schema: { enums: { modelStatus: MS; faqCluster: FC; docType: DT } };
}, refs: {
  categories: RCat;
  models: RMod;
  applications: RApp;
  cases: RCase;
  faqs: RFaq;
}, opts?: {
  /** 内容根 URL（含 data/ 子目录）；由各 app 显式传入 apps/<id>/content/，缺省仅作兼容回退。 */
  contentRoot?: URL;
}) {

/** 内容根：所有集合的 glob base 都从这里派生，实现每 app 独立内容树 */
const CONTENT_ROOT = opts?.contentRoot ?? new URL('./', import.meta.url);

/** 行业 schema 参数（数量约束与枚举的唯一事实源） */
const P = INDUSTRY.schema;
/**
 * 译文统一放在 `locales` 里，按语言键索引。
 *
 * 不用「每种语言加一个顶层字段」（zh / es / ja …）：那样每加一种语言都要改 schema、
 * 改视图函数、改校验脚本三处，漏一处不会报错，只会让该语言的页面渲染出默认语言的内容。
 * 用 record + 语言枚举后，新增语言只需在 LOCALES 里登记，其余各处自动生效。
 *
 * 译文内部字段逐个可选：`REQUIRED_TRANSLATION` 列出的必填字段缺一即判错，
 * 补充字段（name、seoTitle 等）可缺省并回落源语言，不报错也不告警。
 * 整块缺译同样由构建脚本判错，不允许静默回落。
 *
 * 各集合的 locales 子 schema 单独导出：`lib/content/localize.ts` 的译文视图
 * 类型由 `z.output<S>` 从这里派生，避免 schema 与视图两份手写副本漂移。
 */

/* ---------- 译文子 schema ---------- */

const modelLocales = z.object({
  name: z.string().optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
});

const categoryLocales = z.object({
  name: z.string().optional(),
  intro: z.string().min(P.category.introMinTranslated).optional(),
  comparisonParams: z.array(z.string()).min(P.category.comparison.min).max(P.category.comparison.max).optional(),
  selectionPoints: z.array(z.string()).optional(),
  purchaseInfo: z
    .object({
      moq: z.string().optional(),
      leadTime: z.string().optional(),
      payment: z.string().optional(),
      certifications: z.array(z.string()).optional(),
    })
    .optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
});

const applicationLocales = z.object({
  name: z.string().optional(),
  condition: z.string().optional(),
  criteria: z.array(z.string()).optional(),
  cautions: z.array(z.string()).optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
});

/** 资料文件的可选本地化标题 */
const downloadLocales = z.object({ title: z.string().min(4).optional() });

const caseLocales = z.object({
  title: z.string().optional(),
  background: z.string().optional(),
  requirements: z.array(z.string()).optional(),
  selection: z.string().optional(),
  results: z.array(z.string()).optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
});

/** about 单段卡片：t/d 可本地化；href 与 image 语言无关，只在顶层（image 可选） */
const aboutSection = z.object({
  t: z.string(),
  d: z.string(),
});

/** 关于页译文：卡片文案 + 响应承诺指标（值语言无关、label 需翻译） */
const aboutLocales = z.object({
  responseValue: z.string().optional(),
  responseLabel: z.string().optional(),
  sections: z.array(aboutSection).min(P.about.sectionsMin).optional(),
});

/** 包一层 partialRecord：键只能是 LOCALES 中登记的语言 */
function localized(schema: z.ZodType) {
  return z.partialRecord(z.enum(LOCALES), schema).optional();
}

/* ---------- 集合定义 ---------- */

/**
 * 型号。
 *
 * specs 是参数单源（featured 数 = keyParamCount 对应首屏速览）。
 * replacement 为单向声明，反查由 lib/content/relations 完成。
 */
const models = defineCollection({
  loader: glob({ base: new URL('./data/models/', CONTENT_ROOT), pattern: '**/*.json' }),
  schema: z.object({
    /** 草稿不进入任何列表、路由或关联解析 */
    draft: z.boolean().default(false),
    code: z.string().min(2),
    name: z.string().min(2),
    category: refs.categories,
    status: z.enum(P.enums.modelStatus as unknown as [MS[number], ...MS[number][]]),
    replacement: z.array(refs.models).default([]),

    /**
     * 参数单源（唯一事实源）：稳定参数 ID + 值 + 分组 + 首屏标记。
     * value 为源语言值（数值/单位/编码等语言中性内容只录一次）；自然语言值
     * （如 Serum / Dewy）在 locales.<lang>.value 里按语言覆盖，缺省回落源值。
     * 标签常规从字典 model.spec.<id> 取；label 是自由文本参数的显式显示名特例（C4），
     * locales.<lang>.label 仅用于确有自由文本标签需要翻译的情况。
     */
    specs: z
      .array(
        z.object({
          id: z.string(),
          group: z.string(),
          value: z.string(),
          featured: z.boolean().default(false),
          label: z.string().optional(),
          locales: localized(specLocaleSchema),
        })
      )
      .min(1),

    certifications: z.array(z.string()).default([]),
    datasheet: z.string().optional(),
    /**
     * 主图：`public/` 下的公开路径，如 `/images/models/a1.webp`（WebP，直接放这一份）。
     *
     * 图片由运营人工维护（构建只做原样复制），
     * 不转换、不缩放、不生成多尺寸。与 `datasheet` 同一套约定，见 docs/开发框架设计.md §7.5。
     */
    image: z.string().optional(),

    /** 各语言译文，键为 LOCALES 中的语言代码；缺该语言则不提供 */
    locales: localized(modelLocales),

    /** 型号页自己的标题与描述，由编辑撰写，不自动拼接 */
    seoTitle: z.string(),
    seoDescription: z.string(),
  }),
});

/**
 * 品类。
 * intro 下限 300 字，把「品类页需有一定厚度」写进 schema，而非靠人工检查。
 */
const categories = defineCollection({
  loader: glob({ base: new URL('./data/categories/', CONTENT_ROOT), pattern: '**/*.json' }),
  schema: z.object({
    draft: z.boolean().default(false),
    name: z.string(),
    intro: z.string().min(P.category.introMin),
    /**
     * 品类封面：`public/` 下的公开路径，如 `/images/categories/category-a.webp`（WebP，直接放这一份）。
     * 与型号 `image` 同一套约定，见 §7.5。
     */
    image: z.string().optional(),
    /** 对比表横向维度，区间由行业配置决定 */
    comparisonParams: z.array(z.string()).min(P.category.comparison.min).max(P.category.comparison.max),
    selectionPoints: z.array(z.string()).default([]),
    purchaseInfo: z.object({
      moq: z.string(),
      leadTime: z.string(),
      payment: z.string(),
      certifications: z.array(z.string()).default([]),
    }),
    /** 译文 intro 下限 150 字——非拉丁语言的 150 字符已相当于英文 300 字符的厚度 */
    locales: localized(categoryLocales),

    order: z.number().default(100),
    seoTitle: z.string(),
    seoDescription: z.string(),
  }),
});

/** 应用方向。推荐型号 2–5 个。 */
const applications = defineCollection({
  loader: glob({ base: new URL('./data/applications/', CONTENT_ROOT), pattern: '**/*.json' }),
  schema: z.object({
    draft: z.boolean().default(false),
    name: z.string(),
    condition: z.string(),
    criteria: z.array(z.string()).min(1),
    recommended: z.array(refs.models).min(P.application.recommended.min).max(P.application.recommended.max),
    cautions: z.array(z.string()).default([]),
    /** 栏目卡片配图：public/ 下 /images/applications/<id>.webp（语言无关） */
    image: z.string().optional(),
    seoTitle: z.string(),
    seoDescription: z.string(),
    locales: localized(applicationLocales),
  }),
});

/** 案例。配置清单必填，来自实际交付记录。 */
const cases = defineCollection({
  loader: glob({ base: new URL('./data/cases/', CONTENT_ROOT), pattern: '**/*.json' }),
  schema: z.object({
    draft: z.boolean().default(false),
    title: z.string(),
    background: z.string(),
    requirements: z.array(z.string()).min(1),
    selection: z.string(),
    config: z.array(refs.models).min(1),
    results: z.array(z.string()).default([]),
    /** 栏目卡片配图：public/ 下 /images/cases/<id>.webp（语言无关） */
    image: z.string().optional(),
    date: z.coerce.date(),
    seoTitle: z.string(),
    seoDescription: z.string(),
    locales: localized(caseLocales),
  }),
});

/**
 * 指南。正文走 Markdown，结构化字段走 frontmatter。
 *
 * 语言按**目录**区分，而不是 frontmatter 里内嵌 locales：
 *   <app>/content/data/guides/fm-100-selection.md      英文（默认语言，无前缀）
 *   <app>/content/data/guides/zh/fm-100-selection.md   中文
 *
 * 原因：正文是页面主体，要和结构化字段一起被谷歌当作独立篇章收录。
 * 内嵌 locales 只能容纳短字段，正文塞进 frontmatter 既不可读也无法
 * 做语法高亮与相对图片引用。语言由目录前缀表达（见 routing.ts 的
 * localeOfEntryId），schema 无 locale 字段。
 *
 * 代价与边界：两种语言各有一份 frontmatter，标题/描述必须各自撰写 ——
 * 这正是 SEO 想要的（同一句话翻两遍的 title 会被判重复）。
 */
const guides = defineCollection({
  loader: glob({ base: new URL('./data/guides/', CONTENT_ROOT), pattern: '**/*.md' }),
  schema: z.object({
    draft: z.boolean().default(false),
    title: z.string(),
    tldr: z.string(),
    updated: z.coerce.date(),
    /** 关联只在默认语言文件里声明一次，其他语言缺省为空、按 slug 回落 */
    relatedModels: z.array(refs.models).default([]),
    relatedApplications: z.array(refs.applications).default([]),
    /** 栏目卡片配图：public/ 下 /images/guides/<slug>.webp（语言无关，只在默认语言文件写） */
    image: z.string().optional(),
    seoTitle: z.string(),
    seoDescription: z.string(),
  }),
});

/** 问答。正文即答案，语言同样按目录区分（faqs/zh/*.md）。 */
const faqs = defineCollection({
  loader: glob({ base: new URL('./data/faqs/', CONTENT_ROOT), pattern: '**/*.md' }),
  schema: z.object({
    draft: z.boolean().default(false),
    question: z.string(),
    cluster: z.enum(P.enums.faqCluster as unknown as [FC[number], ...FC[number][]]),
    relatedModels: z.array(refs.models).default([]),
    relatedFaqs: z.array(refs.faqs).default([]),
    /** 栏目卡片配图：public/ 下 /images/faqs/<slug>.webp（语言无关，只在默认语言文件写） */
    image: z.string().optional(),
    seoTitle: z.string(),
    seoDescription: z.string(),
  }),
});

/**
 * 资料。gated 决定是否需留资获取。
 *
 * 资料文件本身语言中性（图纸、证书、说明书按型号编号全球同一份），
 * 因此不设独立 SEO 字段；只保留可选的 `locales.<lang>.title` 覆盖列表标题，
 * 缺省回落 `title`。字段说明见下方 schema 内注释。
 */
const downloads = defineCollection({
  loader: glob({ base: new URL('./data/downloads/', CONTENT_ROOT), pattern: '**/*.json' }),
  schema: z.object({
    draft: z.boolean().default(false),
    title: z.string(),
    docType: z.enum(P.enums.docType as unknown as [DT[number], ...DT[number][]]),
    version: z.string(),
    updated: z.coerce.date(),
    model: refs.models.optional(),
    gated: z.boolean().default(false),
    /** 栏目卡片配图：public/ 下 /images/downloads/<id>.webp（语言无关） */
    image: z.string().optional(),
    /**
     * 可选的本地化标题。资料文件本身语言中性，但标题里的文档类型
     * （declaration of conformity / 合格声明）对中文读者是障碍，
     * 所以允许按语言覆盖标题；缺省时回落到 title。
     */
    locales: localized(downloadLocales),
    file: z.string(),
  }),
});

/**
 * 关于页卡片内容（单例）：三段 t/d/href + 响应承诺指标。
 *
 * 页面走 section 版式：三段卡片的 href 是语言无关的站内路径，由 /about/ 的
 * sectionContent 分支经 localizePath 本地化；页面定位与当前状态写在 about 条目的 content。
 * 不设 SEO 字段（同 downloads），关于页 SEO 走页面条目。
 */
const about = defineCollection({
  loader: glob({ base: new URL('./data/about/', CONTENT_ROOT), pattern: '**/*.json' }),
  schema: z.object({
    draft: z.boolean().default(false),
    responseValue: z.string(),
    responseLabel: z.string(),
    sections: z
      .array(
        aboutSection.extend({
          /** 目标页面的 id（在 data/pages 注册），路径由装配层派生，不写死在内容里 */
          hrefPage: z.string().min(1),
          /** 卡片顶部配图，语言无关；无图则不渲染 */
          image: z.string().optional(),
        })
      )
      .min(P.about.sectionsMin),
    locales: localized(aboutLocales),
  }),
});

  // 集合集是框架契约：与 core 的 CONTENT_COLLECTIONS 必须一致（新增集合属框架变更）。
  const collections = { models, categories, applications, cases, guides, faqs, downloads, about };
  const names = Object.keys(collections).sort();
  const expected = [...CONTENT_COLLECTIONS].sort();
  if (names.length !== expected.length || names.some((n, i) => n !== expected[i])) {
    throw new Error(`[content-schema] 集合集与 core 的 CONTENT_COLLECTIONS 不一致：${names.join(',')}`);
  }

  return {
    collections,
    modelLocales,
    categoryLocales,
    applicationLocales,
    caseLocales,
    aboutLocales,
    downloadLocales,
  };
}
