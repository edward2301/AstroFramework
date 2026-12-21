/**
 * 行业配置类型转发（兼容下游 import 路径）。
 *
 * 结构定义在 packages/core/src/config-schema.ts（zod 是唯一 owner），这里只转发类型；
 * 配置文件本身是纯 JSON（各 app 内容树的 config/vertical.json），运营直接编辑。
 */
export type {
  IndustryConfig,
  FactField,
  BucketThreshold,
  BucketRule,
  ConditionDef,
  SectionMetric,
  SectionSource,
  RedirectRule,
} from './config-schema.ts';
