/**
 * 行业配置加载适配点（运行时与 Node 脚本共用一份）。
 * 纯逻辑在 @astro-framework/core/industry-loader；这里只注入本 app 的配置 JSON。
 */
import raw from '../../../content/config/vertical.json' with { type: 'json' };
import { buildIndustry } from '@astro-framework/core/industry-loader';

export const INDUSTRY = buildIndustry(raw);
