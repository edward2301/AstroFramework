/**
 * 行业配置的 zod schema（架构唯一 owner）。
 *
 * 配置文件是纯 JSON（各 app 内容树的 config/vertical.json）；形状约束在这里声明，
 * z.output 派生出所有下游类型。枚举用「键控对象」表示，加载器从键恢复字面量类型。
 */
import { z } from 'astro/zod';
import { deepStrict } from './deep-strict.ts';
import { SECTION_COLLECTIONS } from './collections.ts';

/** 枚举键控对象：键即枚举值；非空由 refine 保证 */
const enumKeys = z
  .record(z.string(), z.boolean())
  .refine((o) => Object.keys(o).length > 0, '枚举至少一项');

export const factFieldSchema = z.object({
  /**
   * 型号视图（modelView）上的真实字段名。拼写错误由这里的枚举拦住。
   * 只列 modelView 真正返回、且能直接展示为文本/标签的字段——
   * category / applications / relatedCases 是引用对象，不在视图里，写进来只会渲染成空值。
   */
  key: z.enum([
    'certifications', 'code', 'name', 'status',
  ]),
  labelKey: z.string(),
  kind: z.enum(['chips', 'text']).optional(),
});

/**
 * 型号参数单源（Stage C）：稳定参数 ID 的声明。
 *
 * id 是跨首屏/规格/对比表的稳定标识（如 range/accuracy/output）；group 决定规格区分组；
 * label 是少数自由文本参数的显式显示名（C4 特例），缺省时标签从字典 `model.spec.<id>` 取。
 * featured 数由 keyParamCount 决定，不在内容里重复声明。
 */
const specParamSchema = z.object({
  id: z.string(),
  group: z.string(),
  /** 自由文本参数显式显示名（C4）；缺省时从字典 model.spec.<id> 取 */
  label: z.string().optional(),
});

const bucketThresholdSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  bucket: z.string(),
});

const bucketRuleSchema = z.object({
  pattern: z.string(),
  flags: z.string().optional(),
  capture: z.number().int().optional(),
  unit: z.string().optional(),
  bucket: z.string().optional(),
  thresholds: z.array(bucketThresholdSchema).optional(),
});

const conditionDefSchema = z.object({
  id: z.string(),
  keyAliases: z.array(z.string()),
  values: z.array(z.string()),
  image: z.string(),
  rules: z.array(bucketRuleSchema),
  labelKey: z.string(),
});

const sectionMetricSchema = z.object({
  label: z.object({ kind: z.enum(['heading', 'dict']), key: z.string().optional() }),
  value: z.object({
    kind: z.enum(['count', 'unique', 'orgCerts', 'aboutResponse', 'literal']),
    field: z.string().optional(),
    literal: z.string().optional(),
  }),
});

const sectionSourceSchema = z.object({
  collection: z.enum(SECTION_COLLECTIONS),
  filter: z.object({ field: z.string(), equals: z.string() }).optional(),
  fields: z.object({
    title: z.string(),
    meta: z.string().optional(),
    href: z.string().optional(),
    badge: z.string().optional(),
    image: z.string().optional(),
  }),
  href: z.object({ kind: z.enum(['detail', 'file', 'path']), detailPath: z.string().optional() }),
  metrics: z.array(sectionMetricSchema),
});

const redirectRuleSchema = z.discriminatedUnion('kind', [
  // literal：显式给出 from → to
  z.object({
    kind: z.literal('literal'),
    from: z.string(),
    to: z.string(),
  }),
  // flattenChildSegment：从集合条目派生 /<segment>/<parent>/<id>/ → /<segment>/<id>/
  z.object({
    kind: z.literal('flattenChildSegment'),
    collection: z.string(),
    parentField: z.string(),
    segment: z.string(),
  }),
]);

export const industryConfigSchema = deepStrict(z.object({
  id: z.string(),
  schema: z.object({
    model: z.object({
      keyParamCount: z.number().int().positive(),
      factFields: z.array(factFieldSchema),
      /**
       * 参数单源清单：id 是稳定参数标识；group 为分组 id（字典键 model.specGroup.<id>）。
       * 取值放行业配置（本文件只定结构）。
       */
      specs: z.array(specParamSchema).default([]),
      /** 分组展示顺序；字典键 model.specGroup.<id> */
      specGroups: z.array(z.string()).default([]),
    }),
    category: z.object({
      introMin: z.number().int(),
      introMinTranslated: z.number().int(),
      comparison: z.object({ min: z.number().int(), max: z.number().int() }),
    }),
    application: z.object({ recommended: z.object({ min: z.number().int(), max: z.number().int() }) }),
    about: z.object({ sectionsMin: z.number().int() }),
    enums: z
      .object({
        modelStatus: enumKeys,
        discontinuedValue: z.string(),
        faqCluster: enumKeys,
        docType: enumKeys,
      })
      // 停产状态值必须是 modelStatus 的一个键，否则停产替代链路会指向无效状态。
      .superRefine((enums, ctx) => {
        if (!Object.prototype.hasOwnProperty.call(enums.modelStatus, enums.discontinuedValue)) {
          ctx.addIssue({
            code: 'custom',
            message: `discontinuedValue「${enums.discontinuedValue}」不是 modelStatus 的键`,
          });
        }
      }),
    requiredTranslation: z.record(z.string(), z.array(z.string())),
  }),
  conditions: z.object({
    dimensions: z.array(conditionDefSchema),
    overrides: z.record(z.string(), z.record(z.string(), z.string())),
  }),
  sections: z.record(z.string(), sectionSourceSchema),
  seo: z.object({
    keywordOwnership: z.record(
      z.string(),
      z.object({ owns: z.array(z.string()), forbidden: z.array(z.string()) })
    ),
  }),
  migrations: z.array(redirectRuleSchema),
  placeholders: z.array(z.object({ file: z.string(), pattern: z.string() })),
  features: z.object({
    conditions: z.boolean(),
    statusFilter: z.boolean(),
    replacements: z.boolean(),
  }),
}));

export type IndustryConfig = z.output<typeof industryConfigSchema>;
export type FactField = z.output<typeof factFieldSchema>;
export type SpecParam = z.output<typeof specParamSchema>;
export type BucketThreshold = z.output<typeof bucketThresholdSchema>;
export type BucketRule = z.output<typeof bucketRuleSchema>;
export type ConditionDef = z.output<typeof conditionDefSchema>;
export type SectionMetric = z.output<typeof sectionMetricSchema>;
export type SectionSource = z.output<typeof sectionSourceSchema>;
export type RedirectRule = z.output<typeof redirectRuleSchema>;
