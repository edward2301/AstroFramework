/**
 * 行业配置加载的纯逻辑（运行时与 Node 脚本共用）。
 *
 * JSON 只承载值；这里做两件事：zod parse（写错在加载期失败），
 * 以及枚举键控对象 → 字面量元组（让 ModelStatus / z.enum 继续拿到窄类型）。
 */
import { industryConfigSchema } from './config-schema.ts';

type EnumObject = Record<string, unknown>;

const enumTuple = <T extends EnumObject>(object: T) =>
  Object.keys(object) as [keyof T & string, ...(keyof T & string)[]];

/** 由已解析的 vertical.json 构造运行时 INDUSTRY；不读文件、不依赖 app 目录。 */
export function buildIndustry(raw: unknown) {
  const parsed = industryConfigSchema.parse(raw);
  const source = raw as {
    schema: {
      enums: {
        modelStatus: EnumObject;
        faqCluster: EnumObject;
        docType: EnumObject;
      };
    };
  };
  return {
    ...parsed,
    schema: {
      ...parsed.schema,
      enums: {
        modelStatus: enumTuple(source.schema.enums.modelStatus),
        faqCluster: enumTuple(source.schema.enums.faqCluster),
        docType: enumTuple(source.schema.enums.docType),
        discontinuedValue: parsed.schema.enums.discontinuedValue as
          keyof typeof source.schema.enums.modelStatus & string,
      },
    },
  };
}
