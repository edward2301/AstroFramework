/**
 * 行业配置唯一激活点。
 *
 * 运行时代码只 import 本文件，不直接 import presets 或注册表。
 * 值来自 content/config/vertical.json（经 schema parse + 字面量恢复）。
 */
import { INDUSTRY } from './config/load.ts';

export { INDUSTRY };

/** 型号在售状态：由加载器恢复的字面量元组派生，换行业时下游无需改类型 */
export type ModelStatus = (typeof INDUSTRY.schema.enums.modelStatus)[number];

/** 停售取值：组件据此判定，不写死 'discontinued' */
export const DISCONTINUED = INDUSTRY.schema.enums.discontinuedValue;
