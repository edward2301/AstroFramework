/**
 * 旧路径 301（构建期生成）。
 *
 * 规则来自行业配置 INDUSTRY.migrations，框架只实现有限几种 kind：
 *   · flattenChildSegment：/<segment>/<父段>/<id>/ → /<segment>/<id>/
 *   · literal：显式 from → to
 * 新行业若无历史债务，migrations 为空数组，产物不生成任何规则。
 */
import fs from 'node:fs';
import path from 'node:path';
import { LOCALES, LOCALE_PREFIX, MODEL_SEGMENT } from '@astro-framework/core';

export const MARKER = '# 型号旧路径 301（构建期生成，勿手工维护）';

/**
 * 递归枚举集合目录下所有 .json 文件，返回 { id, full }[]。
 * id 为相对集合目录的路径、去掉扩展名并统一用 `/` 分隔；与 content.config.ts 中
 * glob loader 的递归 .json 匹配一致（型号移入子目录后 id 为 `子目录/型号`）。
 */
function collectJsonFiles(dir) {
  const out = [];
  // 新建 app 的骨架还没有业务集合目录（git 不跟踪空目录）：没有型号就没有 301 规则。
  if (!fs.existsSync(dir)) return out;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        const id = path.relative(dir, full).replace(/\.json$/, '').replace(/\\/g, '/');
        out.push({ id, full });
      }
    }
  };
  walk(dir);
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * 期望规则：[source, target][]，由行业配置 + 内容文件派生。
 * `ctx` 必须是目标 app 的上下文（getAppContext(app)），`industry` 是该 app 的激活配置。
 * 两者都由调用方显式传入：钩子里不能动态 import（runner 已关闭），也不能读 APP env（裸构建没有）。
 */
export function expectedRules(ctx, industry) {
  const contentRoot = path.join(ctx.contentDir, 'data');
  const out = [];
  for (const migration of industry.migrations) {
    if (migration.kind === 'literal') {
      out.push([migration.from, migration.to]);
      continue;
    }
    if (migration.kind === 'flattenChildSegment') {
      // 型号旧路径的段必须与框架常量一致（routes.ts 的型号详情同样挂在 /products/）；
      // 配置写错会导致 301 指向不存在的路径，这里直接失败而不是静默生成错误规则。
      if (migration.collection === 'models' && migration.segment !== MODEL_SEGMENT) {
        throw new Error(
          `[redirects] 型号迁移 segment「${migration.segment}」与框架常量 MODEL_SEGMENT「${MODEL_SEGMENT}」不一致`
        );
      }
      const dir = path.join(contentRoot, migration.collection);
      for (const { id, full } of collectJsonFiles(dir)) {
        const data = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (data.draft === true) continue;
        const parent = data[migration.parentField];
        if (typeof parent !== 'string' || !parent) continue;
        const flat = `/${migration.segment}/${id}/`;
        const old = `/${migration.segment}/${parent}/${id}/`;
        for (const locale of LOCALES) {
          const prefix = LOCALE_PREFIX[locale];
          const from = `${prefix}${old}`;
          const to = `${prefix}${flat}`;
          out.push([from, to], [from.replace(/\/$/, ''), to]);
        }
      }
      continue;
    }
    throw new Error(`[redirects] 未支持的迁移 kind：${migration.kind}`);
  }
  return out;
}

/** 把生成规则追加到 dist/_redirects；同源不同目标直接抛错，避免静默覆盖手工规则 */
export function appendModelRedirects(distDir, ctx, industry) {
  const file = path.join(distDir, '_redirects');
  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';

  const current = new Map();
  for (const line of existing.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [from, to] = trimmed.split(/\s+/);
    if (from && to) current.set(from, to);
  }

  const rules = [];
  for (const [from, to] of expectedRules(ctx, industry)) {
    const known = current.get(from);
    if (known && known !== to) {
      throw new Error(`[redirects] ${from} 已存在但指向 ${known}，与生成规则 ${to} 冲突`);
    }
    if (!known) rules.push(`${from}  ${to}  301`);
  }

  if (rules.length === 0) return 0;

  const separator = existing.endsWith('\n') || existing === '' ? '' : '\n';
  const block = `${separator}${MARKER}\n${rules.join('\n')}\n`;
  fs.appendFileSync(file, block, 'utf8');
  return rules.length;
}
