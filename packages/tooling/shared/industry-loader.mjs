/**
 * Node 侧同步加载目标 app 的行业配置（不需要 app 的物理 src）。
 * ctx 必传（CLI 用 cliAppContext()，构建钩子用 getAppContext(app)），避免读 APP env 拿错 app。
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildIndustry } from '@astro-framework/core/industry-loader';

export function loadIndustryConfig(ctx) {
  if (!ctx?.contentDir) throw new Error('[app] loadIndustryConfig 需要显式 app 上下文');
  const file = path.join(ctx.contentDir, 'config', 'vertical.json');
  if (!fs.existsSync(file)) throw new Error(`[app] 找不到 ${file}，无法加载行业配置`);
  return buildIndustry(JSON.parse(fs.readFileSync(file, 'utf8')));
}
