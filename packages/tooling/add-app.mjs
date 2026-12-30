#!/usr/bin/env node
/**
 * 新增独立 App 生成器（方案 A：从参考 App 复制页面代码骨架，用行业模板重建内容）。
 *
 * 用法：
 *   npm run add-app -- --id demo-shop --name "Demo Shop" --template industrial --dry-run
 *   npm run add-app -- --id demo-shop --name "Demo Shop" --template industrial
 *
 * 生成内容：
 *  - apps/<id>/ 根配置来自 base 模板（含全零占位 D1、opencode.json）
 *  - src/** 与 functions/**、公共 _headers/_redirects 来自 --from 参考 App 的代码骨架（替换身份，不复制业务内容）
 *  - content/** 来自行业模板 seed + vertical.json，占位符替换为新 App 身份
 *  - packages/core/src/app-registry.ts 追加 AppDef
 *  - 既有 App 的 opencode.json 追加拒绝编辑新 App 的规则
 *  - package-lock.json 通过 npm install --package-lock-only 同步
 *
 * 默认不覆盖任何已有文件；中途失败回滚本次所有写入（含 registry、lockfile 与既有 opencode.json）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { APPS } from '@astro-framework/core/app-registry';
import { checkAppConfig, parseWranglerToml } from './check-app-config.mjs';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = path.join(TOOL_DIR, 'app-templates');
const BASE_FILES_DIR = path.join(TEMPLATES_DIR, 'base', 'files');
const INDUSTRIES_DIR = path.join(TEMPLATES_DIR, 'industries');
const ID_RE = /^[a-z][a-z0-9-]*$/;
const PLACEHOLDER_RE = /__APP_[A-Z0-9_]+__|__OTHER_APP_RULES__|__SITE_URL__|__PAGES_PROJECT__|__VERSION__|__CONTACT_EMAIL__/;

const USAGE = `用法：node packages/tooling/add-app.mjs --id <id> --name <name> --template <industry> [options]

必需参数：
  --id <id>                 新 App id（小写字母开头，只含小写字母/数字/连字符；不能与已有 App 或目录冲突）
  --name <name>             站点名称（写入 site.json / organization.json 等）
  --template <industry>     行业模板目录名（app-templates/industries/<industry>）

可选参数：
  --from <app>              复制页面代码骨架的参考 App（默认注册表中的默认 App）
  --domain <domain>         站点域名，可省略协议（默认 https://<pages-project>.pages.dev）
  --pages-project <name>    Cloudflare Pages 项目名（默认等于 id）
  --dry-run                 只打印将创建/修改的文件清单与替换结果，不写任何文件
  --help                    显示本帮助`;

/** 读取目录下所有文件（返回相对 posix 路径） */
function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

const toPosix = (p) => p.split(path.sep).join('/');
const relPosix = (root, abs) => toPosix(path.relative(root, abs));

function normalizeSiteUrl(domain, pagesProject) {
  if (!domain) return `https://${pagesProject}.pages.dev`;
  const trimmed = String(domain).trim().replace(/\/+$/, '');
  if (!trimmed) return `https://${pagesProject}.pages.dev`;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.pathname !== '/' || url.search || url.hash) {
      throw new Error(`--domain 只接受域名或 origin，不能带路径/查询串：${domain}`);
    }
    return url.origin;
  } catch (error) {
    throw new Error(`--domain 不是合法域名：${domain}（${error instanceof Error ? error.message : String(error)}）`);
  }
}

function otherAppRules(apps) {
  return apps
    .map(
      (app) =>
        `{ "action": "edit", "resource": "**/apps/${app.id}/**", "effect": "deny" },\n` +
        `    { "action": "edit", "resource": "../${app.id}/**", "effect": "deny" },`
    )
    .join('\n    ');
}

/** 生成新 App 的 opencode.json（拒绝编辑所有既有 App） */
export function buildOpenCodeJson(apps) {
  const template = fs.readFileSync(path.join(BASE_FILES_DIR, 'opencode.json'), 'utf8');
  const text = template.replace('__OTHER_APP_RULES__', otherAppRules(apps));
  JSON.parse(text); // 保证生成的是合法 JSON
  return text;
}

/** 给既有 App 的 opencode.json 追加拒绝编辑新 App 的规则，保持原有排版 */
export function addDenyRulesToExistingOpencode(text, newAppId) {
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed.permissions)) throw new Error('opencode.json 缺少 permissions 数组');
  if (parsed.permissions.some((r) => r.action === 'edit' && (r.resource === `**/apps/${newAppId}/**` || r.resource === `../${newAppId}/**`))) {
    throw new Error(`opencode.json 已包含对 ${newAppId} 的拒绝规则`);
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const anchor = text.indexOf('"**/packages/**"');
  if (anchor === -1) throw new Error('opencode.json 找不到 **/packages/** 规则，无法插入其它 App 拒绝规则');
  const open = text.lastIndexOf('{', anchor);
  if (open === -1) throw new Error('opencode.json 的 **/packages/** 规则缺少对象起始符');
  let depth = 0;
  let inString = false;
  let escaped = false;
  let close = -1;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (close === -1) throw new Error('opencode.json 的 **/packages/** 规则对象未闭合');
  const lineStart = text.lastIndexOf('\n', open) + 1;
  const indent = text.slice(lineStart, open).match(/^\s*/)?.[0] ?? '';
  const rule = (resource) => `${indent}{ "action": "edit", "resource": "${resource}", "effect": "deny" }`;
  const inserted = `${rule(`**/apps/${newAppId}/**`)},${eol}${rule(`../${newAppId}/**`)}`;
  let next = close + 1;
  while (next < text.length && /\s/.test(text[next])) next += 1;
  const hasComma = text[next] === ',';
  const out = hasComma
    ? `${text.slice(0, close + 1)},${eol}${inserted},${text.slice(next + 1)}`
    : `${text.slice(0, close + 1)},${eol}${inserted}${text.slice(close + 1)}`;
  JSON.parse(out);
  return out;
}

function appDefSnippet({ id, pagesProject }) {
  return [
    '  {',
    `    id: '${id}',`,
    `    packageName: '@astro-framework/${id}',`,
    `    dir: 'apps/${id}',`,
    `    srcDir: 'apps/${id}/src',`,
    `    publicDir: 'apps/${id}/public',`,
    `    functionsDir: 'apps/${id}/functions',`,
    `    contentDir: 'apps/${id}/content',`,
    `    industryConfig: 'apps/${id}/content/config/vertical.json',`,
    `    wranglerConfig: 'apps/${id}/wrangler.toml',`,
    `    pagesProject: '${pagesProject}',`,
    `    distDir: 'apps/${id}/dist',`,
    '  },',
  ].join('\n');
}

export function appendAppToRegistry(registryText, appDef) {
  const marker = '\n] as const;';
  const idx = registryText.lastIndexOf(marker);
  if (idx === -1) throw new Error('app-registry.ts 找不到 "\\n] as const;"，无法安全追加登记');
  const before = registryText.slice(0, idx);
  const after = registryText.slice(idx);
  const needsNewline = !before.endsWith('\n');
  return `${before}${needsNewline ? '\n' : ''}${appDefSnippet(appDef)}${after}`;
}

function defaultUpdateLockfile(repoRoot) {
  const result = spawnSync(
    'npm',
    ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
    { cwd: repoRoot, stdio: 'inherit', shell: process.platform === 'win32' }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`npm install --package-lock-only 失败（退出码 ${result.status}）`);
}

/** 找出行业模板目录（按目录发现，无需改生成器） */
export function listIndustryTemplates() {
  if (!fs.existsSync(INDUSTRIES_DIR)) return [];
  return fs
    .readdirSync(INDUSTRIES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(INDUSTRIES_DIR, entry.name, 'industry.json')))
    .map((entry) => entry.name)
    .sort();
}

function validateOptions(options, apps, repoRoot) {
  const { id, name, template, from, pagesProject } = options;
  if (!id || !ID_RE.test(id)) {
    throw new Error(`--id 必须为小写字母开头、只含小写字母/数字/连字符的短名（当前：${id ?? '<缺失>'}）`);
  }
  if (!name || !String(name).trim()) throw new Error('缺少 --name');
  if (/["\\\r\n\u0000-\u001f]/.test(String(name))) {
    throw new Error('--name 不能包含双引号、反斜杠或控制字符（会写入 JSON 配置）');
  }
  if (!template) throw new Error('缺少 --template');
  const templates = listIndustryTemplates();
  if (!templates.includes(template)) {
    throw new Error(`--template「${template}」不存在。可用：${templates.join(', ') || '无'}`);
  }
  const templateInfoPath = path.join(INDUSTRIES_DIR, template, 'industry.json');
  const templateInfo = JSON.parse(fs.readFileSync(templateInfoPath, 'utf8'));
  if (!fs.existsSync(path.join(INDUSTRIES_DIR, template, templateInfo.verticalConfig ?? 'vertical.json'))) {
    throw new Error(`行业模板 ${template} 缺少 ${templateInfo.verticalConfig ?? 'vertical.json'}`);
  }
  if (apps.some((app) => app.id === id)) throw new Error(`id「${id}」已在 app-registry 中登记`);
  if (fs.existsSync(path.join(repoRoot, 'apps', id))) {
    throw new Error(`目标目录 apps/${id} 已存在，拒绝覆盖`);
  }
  const sourceId = from ?? apps.find((app) => app.default)?.id ?? apps[0]?.id;
  const sourceApp = apps.find((app) => app.id === sourceId);
  if (!sourceApp) throw new Error(`--from「${sourceId ?? '<无>'}」不是已登记的 App`);
  if (!fs.existsSync(path.join(repoRoot, sourceApp.dir, 'src'))) {
    throw new Error(`参考 App ${sourceApp.id} 缺少 ${sourceApp.dir}/src`);
  }
  const project = pagesProject ?? id;
  if (apps.some((app) => app.pagesProject === project)) {
    throw new Error(`--pages-project「${project}」已被其它 App 使用`);
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(project)) {
    throw new Error(`--pages-project「${project}」不合法（只允许小写字母、数字与连字符）`);
  }
  return { sourceApp, templateInfo, pagesProject: project };
}

/**
 * 生成新 App。默认在真实仓库执行；测试可传 { repoRoot, apps, updateLockfile }。
 *
 * @param {{
 *   repoRoot?: string,
 *   apps?: readonly any[],
 *   id: string,
 *   name: string,
 *   template: string,
 *   from?: string,
 *   domain?: string,
 *   pagesProject?: string,
 *   dryRun?: boolean,
 *   updateLockfile?: (repoRoot: string) => void,
 *   log?: (line: string) => void,
 * }} options
 * @returns {{ id: string, pagesProject: string, files: string[], modified: string[], dryRun: boolean, app: any }}
 */
export function generateApp(options) {
  const repoRoot = options.repoRoot ?? path.resolve(TOOL_DIR, '../..');
  const apps = options.apps ?? APPS;
  const dryRun = Boolean(options.dryRun);
  const log = options.log ?? ((line) => console.log(line));
  const updateLockfile = options.updateLockfile ?? defaultUpdateLockfile;
  const { sourceApp, templateInfo, pagesProject } = validateOptions(options, apps, repoRoot);
  const { id, name, template, domain } = options;
  const version = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version;
  const siteUrl = normalizeSiteUrl(domain, pagesProject);
  const vars = {
    __APP_ID__: id,
    __APP_NAME__: String(name).trim(),
    __PAGES_PROJECT__: pagesProject,
    __SITE_URL__: siteUrl,
    __VERSION__: String(version),
    __CONTACT_EMAIL__: `sales@${id}.invalid`,
  };
  const appDef = {
    id,
    packageName: `@astro-framework/${id}`,
    dir: `apps/${id}`,
    srcDir: `apps/${id}/src`,
    publicDir: `apps/${id}/public`,
    functionsDir: `apps/${id}/functions`,
    contentDir: `apps/${id}/content`,
    industryConfig: `apps/${id}/content/config/vertical.json`,
    wranglerConfig: `apps/${id}/wrangler.toml`,
    pagesProject,
    distDir: `apps/${id}/dist`,
  };

  /** @type {Map<string, {content: string|Buffer, mode?: number}>} 相对 repoRoot 的新文件 */
  const newFiles = new Map();
  const replacements = new Map();

  const addBuffer = (rel, content) => {
    const abs = path.join(repoRoot, rel);
    if (fs.existsSync(abs)) throw new Error(`目标文件已存在：${rel}，拒绝覆盖`);
    newFiles.set(toPosix(rel), { content });
  };
  const replaceVars = (rel, text) => {
    let count = 0;
    let out = text;
    for (const [key, value] of Object.entries(vars)) {
      const parts = out.split(key);
      if (parts.length > 1) count += parts.length - 1;
      out = parts.join(value);
    }
    replacements.set(rel, count);
    return out;
  };

  // 1) base 模板文件（opencode.json 单独生成）
  for (const abs of walkFiles(BASE_FILES_DIR)) {
    const rel = relPosix(BASE_FILES_DIR, abs);
    const target = `apps/${id}/${rel}`;
    if (rel === 'opencode.json') continue;
    const text = replaceVars(target, fs.readFileSync(abs, 'utf8'));
    addBuffer(target, text);
  }
  addBuffer(`apps/${id}/opencode.json`, buildOpenCodeJson(apps));

  // 2) 行业模板：vertical + seed
  const industryDir = path.join(INDUSTRIES_DIR, template);
  const verticalRel = templateInfo.verticalConfig ?? 'vertical.json';
  const verticalText = replaceVars(
    `apps/${id}/content/config/vertical.json`,
    fs.readFileSync(path.join(industryDir, verticalRel), 'utf8')
  );
  addBuffer(`apps/${id}/content/config/vertical.json`, verticalText);
  for (const abs of walkFiles(path.join(industryDir, 'seed'))) {
    const rel = relPosix(path.join(industryDir, 'seed'), abs);
    const target = `apps/${id}/content/${rel}`;
    const text = replaceVars(target, fs.readFileSync(abs, 'utf8'));
    addBuffer(target, text);
  }

  // 3) 代码骨架：从参考 App 复制 src/**、functions/** 与公共基础文件；只替换占位符，不复制 content/** 业务数据
  const sourceRoot = path.join(repoRoot, sourceApp.dir);
  for (const sub of ['src', 'functions']) {
    for (const abs of walkFiles(path.join(sourceRoot, sub))) {
      const rel = relPosix(sourceRoot, abs);
      const target = `apps/${id}/${rel}`;
      const buf = fs.readFileSync(abs);
      if (/\.(ts|tsx|mts|cts|js|mjs|cjs|astro|json|css|md|txt|html)$/.test(abs)) {
        addBuffer(target, replaceVars(target, buf.toString('utf8')));
      } else {
        addBuffer(target, buf);
      }
    }
  }
  for (const pubRel of ['public/_headers', 'public/_redirects', 'public/favicon.svg', 'public/favicon.ico']) {
    const abs = path.join(sourceRoot, pubRel);
    if (!fs.existsSync(abs)) continue;
    const target = `apps/${id}/${pubRel}`;
    const buf = fs.readFileSync(abs);
    addBuffer(
      target,
      /\.(svg|txt)$/.test(abs) ? replaceVars(target, buf.toString('utf8')) : buf
    );
  }

  // 校验未残留生成占位符
  for (const [rel, file] of newFiles) {
    if (!file.content || Buffer.isBuffer(file.content) && !/\.(ts|tsx|mts|cts|js|mjs|cjs|astro|json|css|md|txt|html|toml)$/.test(rel)) {
      continue;
    }
    const text = Buffer.isBuffer(file.content) ? file.content.toString('utf8') : file.content;
    const leftover = text.match(PLACEHOLDER_RE) ?? text.match(/__APP_[A-Z0-9_]+__/);
    if (leftover) throw new Error(`${rel} 残留未替换占位符：${leftover[0]}`);
  }

  // 4) 需要修改的既有文件
  const existingModifications = [];
  const registryRel = 'packages/core/src/app-registry.ts';
  const registryAbs = path.join(repoRoot, registryRel);
  if (!fs.existsSync(registryAbs)) throw new Error(`缺少 ${registryRel}`);
  existingModifications.push({
    rel: registryRel,
    before: fs.readFileSync(registryAbs, 'utf8'),
    after: appendAppToRegistry(fs.readFileSync(registryAbs, 'utf8'), appDef),
  });
  for (const app of apps) {
    const rel = `${app.dir}/opencode.json`;
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) throw new Error(`既有 App 缺少 ${rel}`);
    existingModifications.push({
      rel,
      before: fs.readFileSync(abs, 'utf8'),
      after: addDenyRulesToExistingOpencode(fs.readFileSync(abs, 'utf8'), id),
    });
  }

  const createdFiles = [...newFiles.keys()].sort();
  const modifiedFiles = existingModifications.map((m) => m.rel);

  const validatePlannedApp = () => {
    const requiredPrefixes = [
      `apps/${id}/package.json`,
      `apps/${id}/astro.config.mjs`,
      `apps/${id}/wrangler.toml`,
      `apps/${id}/opencode.json`,
      `apps/${id}/src/content.config.ts`,
    ];
    for (const rel of requiredPrefixes) {
      if (!newFiles.has(rel)) throw new Error(`生成计划缺少必需文件：${rel}`);
    }
    for (const rel of createdFiles) {
      if (!/\.(json|toml)$/.test(rel)) continue;
      const text = String(newFiles.get(rel).content);
      if (rel.endsWith('.json')) JSON.parse(text);
      else if (rel.endsWith('wrangler.toml')) {
        const { top, d1Bindings } = parseWranglerToml(text);
        if (top.name !== pagesProject) throw new Error(`${rel}: name 与 pagesProject 不一致`);
        if (top.pages_build_output_dir !== 'dist') throw new Error(`${rel}: pages_build_output_dir 必须为 dist`);
        if (d1Bindings.length !== 1 || d1Bindings[0].binding !== 'DB') {
          throw new Error(`${rel}: 必须有且只有一份 DB D1 绑定`);
        }
      }
    }
  };

  // 既有 App 的配置一致性检查（新 App 文件尚未落盘，写后做完整检查）
  const existingIssues = checkAppConfig({ repoRoot, apps });
  if (existingIssues.length) {
    throw new Error(`既有 App 配置检查未通过：\n${existingIssues.join('\n')}`);
  }

  validatePlannedApp();

  if (dryRun) {
    log(`[add-app] dry-run：不会写入任何文件（id=${id}, template=${template}, from=${sourceApp.id}）`);
    log(`[add-app] 将创建 ${createdFiles.length} 个文件：`);
    for (const rel of createdFiles) {
      const count = replacements.get(rel);
      log(`  + ${rel}${count ? `  （占位符替换 ${count} 处）` : ''}`);
    }
    log(`[add-app] 将修改 ${modifiedFiles.length} 个文件：`);
    for (const rel of modifiedFiles) log(`  ~ ${rel}`);
    log(`[add-app] 站点地址：${siteUrl}；D1 占位：00000000-0000-0000-0000-000000000000`);
    return { id, pagesProject, files: createdFiles, modified: modifiedFiles, dryRun: true, app: appDef };
  }

  // 5) 写文件（事务：失败全部回滚）
  const appDirAbs = path.join(repoRoot, 'apps', id);
  const lockRel = 'package-lock.json';
  const lockAbs = path.join(repoRoot, lockRel);
  const backups = new Map();
  for (const mod of existingModifications) backups.set(mod.rel, mod.before);
  const hadLockfile = fs.existsSync(lockAbs);
  if (hadLockfile) backups.set(lockRel, fs.readFileSync(lockAbs, 'utf8'));

  try {
    fs.mkdirSync(appDirAbs, { recursive: true });
    for (const [rel, file] of newFiles) {
      const abs = path.join(repoRoot, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, file.content);
    }
    // 空集合目录方便运营直接放内容（不写占位文件）
    for (const dir of ['models', 'categories', 'applications', 'cases', 'guides', 'faqs', 'downloads']) {
      fs.mkdirSync(path.join(appDirAbs, 'content', 'data', dir), { recursive: true });
    }
    for (const mod of existingModifications) {
      fs.writeFileSync(path.join(repoRoot, mod.rel), mod.after);
    }
    const issues = checkAppConfig({ repoRoot, apps: [...apps, appDef] });
    if (issues.length) throw new Error(`生成结果无法通过 check-app-config：\n${issues.join('\n')}`);
    updateLockfile(repoRoot);
  } catch (error) {
    // 回滚：先恢复既有文件，再删除新 App 目录
    for (const [rel, original] of backups) {
      try {
        fs.writeFileSync(path.join(repoRoot, rel), original);
      } catch {
        // 继续尝试恢复其余文件
      }
    }
    if (!hadLockfile) {
      try {
        fs.rmSync(lockAbs, { force: true });
      } catch {
        // ignore
      }
    }
    try {
      fs.rmSync(appDirAbs, { recursive: true, force: true });
    } catch {
      // ignore
    }
    throw error;
  }

  log(`[add-app] 已生成 apps/${id}（${createdFiles.length} 个文件）`);
  log(`[add-app] 已登记 registry 并更新 ${apps.length} 个既有 App 的 opencode.json，已同步 lockfile`);
  log(`[add-app] 站点地址：${siteUrl}`);
  log('[add-app] 下一步：按 ops/deploy/cloudflare/README.md 创建 Pages 项目、D1（回填 wrangler.toml database_id）与 Secrets；');
  log('[add-app] 然后按 docs/上手指南.md 与 content-* skill 填写真实内容，并运行 npm run check:app-config / check:docs / test:all / build:all');
  return { id, pagesProject, files: createdFiles, modified: modifiedFiles, dryRun: false, app: appDef };
}

export function parseArgs(argv) {
  const opts = { dryRun: false, help: false };
  const takesValue = new Set(['--id', '--name', '--template', '--from', '--domain', '--pages-project']);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    if (arg === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    if (takesValue.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`${arg} 缺少参数`);
      i += 1;
      if (arg === '--id') opts.id = value;
      else if (arg === '--name') opts.name = value;
      else if (arg === '--template') opts.template = value;
      else if (arg === '--from') opts.from = value;
      else if (arg === '--domain') opts.domain = value;
      else if (arg === '--pages-project') opts.pagesProject = value;
      continue;
    }
    if (arg.startsWith('--') && arg.includes('=')) {
      const idx = arg.indexOf('=');
      const key = arg.slice(0, idx);
      const value = arg.slice(idx + 1);
      if (!takesValue.has(key)) throw new Error(`未知参数：${key}`);
      if (!value) throw new Error(`${key} 缺少参数`);
      if (key === '--id') opts.id = value;
      else if (key === '--name') opts.name = value;
      else if (key === '--template') opts.template = value;
      else if (key === '--from') opts.from = value;
      else if (key === '--domain') opts.domain = value;
      else if (key === '--pages-project') opts.pagesProject = value;
      continue;
    }
    throw new Error(`未知参数：${arg}`);
  }
  return opts;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(USAGE);
      process.exit(0);
    }
    generateApp(opts);
  } catch (error) {
    console.error(`[add-app] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
