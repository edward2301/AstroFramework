#!/usr/bin/env node
/**
 * App 配置一致性检查（配置约定与唯一性，不比较业务内容）。
 *
 * 对注册表中的每个 app 检查：
 *  1. id 唯一、小写字母开头且只含小写字母、数字、连字符
 *  2. packageName 唯一，且与 apps/<id>/package.json 的 name 一致
 *  3. 路径字段存在且归属本 app；distDir 只校验路径约定（构建产物不要求预先存在）
 *  4. pagesProject 全仓唯一，且与 wrangler.toml 的 name 一致
 *  5. wrangler.toml 的 pages_build_output_dir 为 dist，且只有一份 DB D1 绑定
 *  6. astro.config.mjs、src/content.config.ts、opencode.json 存在
 *  7. 有且仅有一个默认 app，且默认 app 仍是 industry
 *
 * 退出码 1 = 有问题；0 = 全部通过。可与单测共用 checkAppConfig()（传入自定义 apps/root）。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from '@astro-framework/core/app-registry';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ID_RE = /^[a-z][a-z0-9-]*$/;

/** 读取 package.json 的 name（解析失败返回错误说明） */
function readPackageName(repoRoot, appId, issues) {
  const file = `apps/${appId}/package.json`;
  const abs = path.join(repoRoot, file);
  if (!existsSync(abs)) {
    issues.push(`[${appId}] ${file}: 文件不存在`);
    return undefined;
  }
  try {
    const pkg = JSON.parse(readFileSync(abs, 'utf8'));
    if (typeof pkg.name !== 'string' || !pkg.name.trim()) {
      issues.push(`[${appId}] ${file}: 缺少 name`);
      return undefined;
    }
    return pkg.name;
  } catch (error) {
    issues.push(`[${appId}] ${file}: JSON 解析失败（${error instanceof Error ? error.message : String(error)}）`);
    return undefined;
  }
}

/** 去掉 TOML 行尾注释（不处理字符串内的 #，本仓配置值不含 #） */
function stripTomlComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * 解析 wrangler.toml 中检查所需的少量字段
 * @param {string} text
 * @returns {{ top: Record<string, string>, d1Bindings: Record<string, string>[] }}
 */
export function parseWranglerToml(text) {
  const top = {};
  const d1Bindings = [];
  let table = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = stripTomlComment(raw).trim();
    if (!line) continue;
    const tableMatch = line.match(/^\[+\s*([^\]]+?)\s*\]+\s*$/);
    if (tableMatch) {
      table = tableMatch[1].trim();
      if (table === 'd1_databases') d1Bindings.push({});
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.+?)\s*$/);
    if (!kv) continue;
    const [, key, rawValue] = kv;
    let value = rawValue;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (table === 'd1_databases') {
      const current = d1Bindings[d1Bindings.length - 1];
      if (current) current[key] = value;
    } else if (!table) {
      top[key] = value;
    }
  }
  return { top, d1Bindings };
}

function checkApp(repoRoot, app, issues, seen) {
  const id = String(app.id ?? '');
  const tag = `[${id || '<empty>'}]`;
  if (!ID_RE.test(id)) issues.push(`${tag}: id 只允许小写字母、数字、连字符`);

  // 2) packageName 唯一 + 与 apps/<id>/package.json 一致
  if (!app.packageName) {
    issues.push(`${tag}: packageName 为空`);
  } else {
    if (seen.packageNames.has(app.packageName)) {
      issues.push(
        `${tag} apps/${id}/package.json: packageName「${app.packageName}」与 [${seen.packageNames.get(app.packageName)}] 重复`
      );
    } else {
      seen.packageNames.set(app.packageName, id);
    }
    const pkgName = readPackageName(repoRoot, id, issues);
    if (pkgName && pkgName !== app.packageName) {
      issues.push(
        `${tag} apps/${id}/package.json: name「${pkgName}」与 registry packageName「${app.packageName}」不一致`
      );
    }
  }

  // 3) 路径归属与存在性
  const expectedDir = `apps/${id}`;
  if (app.dir !== expectedDir) {
    issues.push(`${tag}: dir「${app.dir}」必须等于「${expectedDir}」`);
  }
  const underApp = (value) => typeof value === 'string' && value.startsWith(`${expectedDir}/`);
  const mustExist = (key) => {
    const rel = app[key];
    if (!underApp(rel)) {
      issues.push(`${tag}: ${key}「${rel}」必须位于 ${expectedDir}/ 下`);
      return;
    }
    if (!existsSync(path.join(repoRoot, rel))) {
      issues.push(`${tag} ${rel}: 路径不存在（AppDef.${key}）`);
    }
  };
  for (const key of ['srcDir', 'publicDir', 'functionsDir', 'contentDir', 'industryConfig', 'wranglerConfig']) {
    mustExist(key);
  }
  if (app.distDir !== `${expectedDir}/dist`) {
    issues.push(`${tag}: distDir「${app.distDir}」必须等于「${expectedDir}/dist」`);
  }
  for (const rel of [`${expectedDir}/astro.config.mjs`, `${expectedDir}/src/content.config.ts`, `${expectedDir}/opencode.json`]) {
    if (!existsSync(path.join(repoRoot, rel))) {
      issues.push(`${tag} ${rel}: 文件不存在`);
    }
  }
  // 路径若是目录字段，确保确实是目录
  for (const key of ['srcDir', 'publicDir', 'functionsDir', 'contentDir']) {
    const rel = app[key];
    const abs = path.join(repoRoot, rel);
    if (underApp(rel) && existsSync(abs) && !statSync(abs).isDirectory()) {
      issues.push(`${tag} ${rel}: 应为目录（AppDef.${key}）`);
    }
  }

  // 4) pagesProject 唯一 + 与 wrangler name 一致
  if (!app.pagesProject) {
    issues.push(`${tag}: pagesProject 为空`);
  } else if (seen.pagesProjects.has(app.pagesProject)) {
    issues.push(
      `${tag} apps/${id}/wrangler.toml: pagesProject「${app.pagesProject}」与 [${seen.pagesProjects.get(app.pagesProject)}] 重复`
    );
  } else {
    seen.pagesProjects.set(app.pagesProject, id);
  }

  // 5) wrangler.toml 字段与 D1
  const wranglerRel = app.wranglerConfig;
  if (underApp(wranglerRel)) {
    const abs = path.join(repoRoot, wranglerRel);
    if (existsSync(abs)) {
      const { top, d1Bindings } = parseWranglerToml(readFileSync(abs, 'utf8'));
      if (app.pagesProject && top.name !== app.pagesProject) {
        issues.push(
          `${tag} ${wranglerRel}: name「${top.name ?? '<缺失>'}」与 registry pagesProject「${app.pagesProject}」不一致`
        );
      }
      if (top.pages_build_output_dir !== 'dist') {
        issues.push(
          `${tag} ${wranglerRel}: pages_build_output_dir 必须为 \"dist\"（当前「${top.pages_build_output_dir ?? '<缺失>'}」）`
        );
      }
      const bindingNames = d1Bindings.map((b) => b.binding).filter(Boolean);
      if (bindingNames.length !== 1) {
        issues.push(
          `${tag} ${wranglerRel}: 必须有且只有一份 D1 绑定（当前 ${bindingNames.length} 份：${bindingNames.join(', ') || '无'}）`
        );
      } else if (bindingNames[0] !== 'DB') {
        issues.push(`${tag} ${wranglerRel}: D1 binding 必须为 \"DB\"（当前「${bindingNames[0]}」）`);
      }
    }
  }

  // 7) default
  if (app.default) seen.defaults.push(id);
}

/**
 * 检查注册表与文件系统的一致性。
 * @param {{ repoRoot?: string, apps?: readonly any[] }} [options]
 * @returns {string[]} 问题列表；空数组表示通过
 */
export function checkAppConfig({ repoRoot = REPO_ROOT, apps = APPS } = {}) {
  const issues = [];
  const seen = {
    ids: new Map(),
    packageNames: new Map(),
    pagesProjects: new Map(),
    defaults: [],
  };
  for (const app of apps) {
    const id = String(app.id ?? '');
    if (seen.ids.has(id)) {
      issues.push(
        `[${id || '<empty>'}] packages/core/src/app-registry.ts（apps/${id}/package.json）: id 与 [${seen.ids.get(id)}] 重复`
      );
    } else {
      seen.ids.set(id, id);
    }
  }
  for (const app of apps) checkApp(repoRoot, app, issues, seen);

  if (seen.defaults.length > 1) {
    issues.push(
      `[registry] packages/core/src/app-registry.ts: 只能有一个 default: true（当前：${seen.defaults.join(', ')}）`
    );
  } else if (seen.defaults.length === 1 && seen.defaults[0] !== 'industry') {
    issues.push(
      `[registry] packages/core/src/app-registry.ts（apps/${seen.defaults[0]}/package.json）: 默认 app 必须继续是 industry（当前：${seen.defaults[0]}）`
    );
  } else if (seen.defaults.length === 0) {
    issues.push('[registry] packages/core/src/app-registry.ts: 缺少 default: true 的默认 app（应为 industry）');
  }
  return issues;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const issues = checkAppConfig();
  if (issues.length) {
    for (const issue of issues) console.error(`✗ ${issue}`);
    console.error(`\n[check:app-config] 发现 ${issues.length} 个问题`);
    process.exit(1);
  }
  console.log(`[check:app-config] 通过（${APPS.length} 个 app）`);
}
