/**
 * 询盘运行配置契约的 Node 读取入口。
 *
 * 清单本体放在 packages/inquiry/runtime-config.json，handler 的 Env 类型、
 * Pages Secrets 门禁、初始化脚本与只读文档守卫都围绕同一份键集合工作。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const INQUIRY_RUNTIME_CONFIG_PATH = path.resolve(here, '../../inquiry/runtime-config.json');
export const INQUIRY_RUNTIME_CONFIG = JSON.parse(fs.readFileSync(INQUIRY_RUNTIME_CONFIG_PATH, 'utf8'));
export const REQUIRED_INQUIRY_SECRETS = Object.freeze([...INQUIRY_RUNTIME_CONFIG.requiredSecrets]);
export const REQUIRED_INQUIRY_BUILD_VARS = Object.freeze([...INQUIRY_RUNTIME_CONFIG.requiredBuildVars]);
export const TURNSTILE_ACTION = INQUIRY_RUNTIME_CONFIG.turnstileAction;

/**
 * 返回发布构建必需但 env 中缺失（或空白）的构建期变量名。
 * 纯函数，供 build-guard 与契约测试共用。
 * @param {Record<string, string | undefined>} [env]
 * @returns {string[]}
 */
export function missingInquiryBuildVars(env = process.env) {
  return REQUIRED_INQUIRY_BUILD_VARS.filter((name) => !(env[name] ?? '').trim());
}
