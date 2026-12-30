#!/usr/bin/env node
/**
 * 内容批量导入（只支持仓库当前实际使用的 JSON 与 Markdown）。
 *
 * 用法：
 *   npm run content:import -- --app beauty --from ./import/beauty --dry-run
 *   npm run content:import -- --app beauty --from ./import/beauty
 *   npm run content:import -- --app beauty --from ./import/beauty --replace
 *
 * 输入目录结构与 apps/<id>/content/data/ 一致：
 *   models/*.json、categories/*.json、applications/*.json、cases/*.json、downloads/*.json、about/*.json
 *   guides/*.md（及 zh/*.md 等非默认语言目录）、faqs/*.md（及 zh/*.md）
 *
 * 约束：
 *  - 不修改字段、不自动翻译、不生成 SEO 文案；字段与跨条目校验交给 App build/validate。
 *  - 拒绝符号链接、未知集合目录、不支持的扩展名与 `..` 路径段。
 *  - 默认遇到目标同名文件即失败；--replace 才允许覆盖。
 *  - 先把全部输入暂存到临时目录并完成结构校验，再备份将被覆盖的文件后写入；
 *    导入后按顺序执行 validate 与 build，任一失败则删除本次新增文件并恢复备份。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveApp } from '@astro-framework/core/app-registry';
import { LOCALES, DEFAULT_LOCALE } from '@astro-framework/core';
import { appFromArgv } from './shared/app-context.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const JSON_COLLECTIONS = new Set(['models', 'categories', 'applications', 'cases', 'downloads', 'about']);
const MD_COLLECTIONS = new Set(['guides', 'faqs']);
const ALLOWED_COLLECTIONS = new Set([...JSON_COLLECTIONS, ...MD_COLLECTIONS]);
const NON_DEFAULT_LOCALES = new Set(LOCALES.filter((locale) => locale !== DEFAULT_LOCALE));

const USAGE = `用法：node packages/tooling/content-import.mjs --app <id> --from <dir> [options]

必需参数：
  --app <id>       目标 App（也可用 APP env / 默认 app）
  --from <dir>     导入源目录；结构须与 apps/<id>/content/data/ 一致

可选参数：
  --dry-run        只校验输入并打印新增/覆盖清单，不写文件、不跑校验
  --replace        允许覆盖目标同名文件（默认遇到同名文件失败）
  --help           显示本帮助

允许的集合目录：
  JSON（*.json）：${[...JSON_COLLECTIONS].join(', ')}
  Markdown（*.md）：${[...MD_COLLECTIONS].join(', ')}（默认语言放根目录，其它语言放 <lang>/，如 zh/）`;

const toPosix = (p) => p.split(path.sep).join('/');

/** 解析参数（--app 复用 shared/app-context 的语义，但不要求 CLI 才可调用） */
export function parseImportArgs(argv = process.argv.slice(2)) {
  const opts = { dryRun: false, replace: false, help: false };
  const takesValue = new Set(['--app', '--from']);
  const assign = (key, value) => {
    if (key === '--app') opts.app = value;
    if (key === '--from') opts.from = value;
  };
  const allowedFlags = new Set(['--app', '--from', '--dry-run', '--replace', '--help', '-h']);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    if (arg === '--replace') {
      opts.replace = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    if (takesValue.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`${arg} 缺少参数`);
      i += 1;
      assign(arg, value);
      continue;
    }
    if (arg.startsWith('--') && arg.includes('=')) {
      const idx = arg.indexOf('=');
      const key = arg.slice(0, idx);
      const value = arg.slice(idx + 1);
      if (!takesValue.has(key)) throw new Error(`未知参数：${key}`);
      if (!value) throw new Error(`${key} 缺少参数`);
      assign(key, value);
      continue;
    }
    if (!arg.startsWith('-')) {
      throw new Error(`未知位置参数：${arg}（用法见 --help）`);
    }
    if (!allowedFlags.has(arg)) throw new Error(`未知参数：${arg}`);
  }
  return opts;
}

/** 输入路径不得包含 `..` 段，避免越过源目录或目标 App */
function assertNoTraversal(raw, label) {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error(`${label} 不能为空`);
  const segments = raw.split(/[\\/]+/);
  if (segments.includes('..')) throw new Error(`${label} 不允许包含 .. 路径段：${raw}`);
}

function assertPlainName(name, rel) {
  if (!name || name === '.' || name === '..' || name.includes('..') || /[\\/]/.test(name)) {
    throw new Error(`非法文件名（${rel}）`);
  }
}

function validateJsonFile(text, rel) {
  try {
    JSON.parse(text);
  } catch (error) {
    throw new Error(`${rel} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`);
  }
}

function validateMarkdownFile(text, rel) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error(`${rel} 缺少 Markdown frontmatter（需以 --- 起止包裹）`);
  const body = text.slice(match[0].length);
  if (!body.trim()) throw new Error(`${rel} 正文为空`);
}

/**
 * 收集并校验源目录的文件（只读，不改目标）。
 * @returns {{ collection: string, rel: string, content: Buffer }[]} rel 为 content/data 下的 posix 路径
 */
function collectInput(fromDir) {
  assertNoTraversal(fromDir, '--from');
  const absFrom = path.resolve(fromDir);
  if (!fs.existsSync(absFrom)) throw new Error(`导入目录不存在：${fromDir}`);
  const rootStat = fs.lstatSync(absFrom);
  if (rootStat.isSymbolicLink()) throw new Error(`导入目录不能是符号链接：${fromDir}`);
  if (!rootStat.isDirectory()) throw new Error(`--from 必须是目录：${fromDir}`);

  const entries = [];
  for (const top of fs.readdirSync(absFrom, { withFileTypes: true })) {
    const topRel = toPosix(path.join(top.name));
    if (top.isSymbolicLink()) throw new Error(`拒绝符号链接：${topRel}`);
    if (!top.isDirectory()) {
      throw new Error(`导入目录顶层只允许集合目录（发现文件 ${topRel}）`);
    }
    if (!ALLOWED_COLLECTIONS.has(top.name)) {
      throw new Error(`未知集合目录：${top.name}（允许：${[...ALLOWED_COLLECTIONS].join(', ')}）`);
    }
    const collection = top.name;
    const collectionDir = path.join(absFrom, collection);
    const walk = (dir, relDir, allowLocaleDir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
        assertPlainName(entry.name, `${collection}/${rel}`);
        if (entry.isSymbolicLink()) throw new Error(`拒绝符号链接：${collection}/${rel}`);
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!allowLocaleDir) {
            throw new Error(`集合 ${collection} 不支持子目录：${collection}/${rel}`);
          }
          if (!NON_DEFAULT_LOCALES.has(entry.name)) {
            throw new Error(
              `未知语言目录：${collection}/${rel}（允许：${[...NON_DEFAULT_LOCALES].join(', ')}）`
            );
          }
          walk(full, rel, false);
          continue;
        }
        if (!entry.isFile()) throw new Error(`不支持的条目类型：${collection}/${rel}`);
        const ext = path.extname(entry.name).toLowerCase();
        const content = fs.readFileSync(full);
        const text = content.toString('utf8');
        if (MD_COLLECTIONS.has(collection)) {
          if (ext !== '.md') {
            throw new Error(`集合 ${collection} 只接受 .md（发现 ${collection}/${rel}）`);
          }
          validateMarkdownFile(text, `${collection}/${rel}`);
        } else {
          if (ext !== '.json') {
            throw new Error(`集合 ${collection} 只接受 .json（发现 ${collection}/${rel}）`);
          }
          validateJsonFile(text, `${collection}/${rel}`);
        }
        entries.push({ collection, rel: `${collection}/${rel}`, content });
      }
    };
    walk(collectionDir, '', MD_COLLECTIONS.has(collection));
  }
  if (entries.length === 0) throw new Error(`导入目录为空：${fromDir}`);
  return entries.sort((a, b) => a.rel.localeCompare(b.rel));
}

function defaultRunValidate(repoRoot, appId) {
  const result = spawnSync('npm', ['run', 'validate', '--', '--app', appId], {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`validate 失败（退出码 ${result.status}）`);
}

function defaultRunBuild(repoRoot, appId) {
  const result = spawnSync('npm', ['run', 'build', '--', '--app', appId], {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`build 失败（退出码 ${result.status}）`);
}

/**
 * 导入内容。
 *
 * @param {{
 *   repoRoot?: string,
 *   app: string | any,
 *   from: string,
 *   dryRun?: boolean,
 *   replace?: boolean,
 *   runValidate?: (repoRoot: string, appId: string) => void,
 *   runBuild?: (repoRoot: string, appId: string) => void,
 *   log?: (line: string) => void,
 * }} options
 */
export function importContent(options) {
  const repoRoot = options.repoRoot ?? REPO_ROOT;
  const app = typeof options.app === 'string' ? resolveApp(options.app) : options.app;
  if (!app?.id || !app?.contentDir) throw new Error('[content-import] 缺少有效的 app');
  if (!options.from) throw new Error('[content-import] 缺少 --from');
  const dryRun = Boolean(options.dryRun);
  const replace = Boolean(options.replace);
  const log = options.log ?? ((line) => console.log(line));
  const runValidate = options.runValidate ?? defaultRunValidate;
  const runBuild = options.runBuild ?? defaultRunBuild;

  const entries = collectInput(options.from);
  const dataRoot = path.join(repoRoot, app.contentDir, 'data');
  const planned = entries.map((entry) => {
    const target = path.join(dataRoot, ...entry.rel.split('/'));
    let stat = null;
    try {
      stat = fs.lstatSync(target);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (stat?.isSymbolicLink()) throw new Error(`拒绝覆盖符号链接目标：${entry.rel}`);
    if (stat && !stat.isFile()) throw new Error(`目标不是普通文件：${entry.rel}`);
    return { ...entry, target, exists: Boolean(stat) };
  });

  if (planned.some((p) => p.exists && !replace)) {
    const conflicts = planned.filter((p) => p.exists).map((p) => p.rel);
    throw new Error(
      `目标文件已存在（使用 --replace 才允许覆盖）：${conflicts.join(', ')}`
    );
  }

  const added = planned.filter((p) => !p.exists).map((p) => p.rel);
  const overwritten = planned.filter((p) => p.exists).map((p) => p.rel);

  if (dryRun) {
    log(`[content-import] dry-run（App ${app.id}）：将导入 ${planned.length} 个文件（新增 ${added.length}，覆盖 ${overwritten.length}）`);
    for (const rel of added) log(`  + ${rel}`);
    for (const rel of overwritten) log(`  ~ ${rel}`);
    return {
      app: app.id,
      files: planned.map((p) => p.rel),
      added,
      overwritten,
      dryRun: true,
      validate: 'skipped',
      build: 'skipped',
    };
  }

  // 先把全部输入落到临时暂存目录，再统一写入目标
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-import-stage-'));
  const backups = new Map();
  const createdDirs = [];
  const writtenAdded = [];
  const writtenOverwritten = [];

  try {
    for (const item of planned) {
      const staged = path.join(stageDir, ...item.rel.split('/'));
      fs.mkdirSync(path.dirname(staged), { recursive: true });
      fs.writeFileSync(staged, item.content);
      if (fs.readFileSync(staged).compare(item.content) !== 0) {
        throw new Error(`暂存校验失败：${item.rel}`);
      }
    }
    log(`[content-import] App ${app.id}：准备导入 ${planned.length} 个文件（新增 ${added.length}，覆盖 ${overwritten.length}）`);
    for (const rel of added) log(`  + ${rel}`);
    for (const rel of overwritten) log(`  ~ ${rel}`);

    for (const item of planned) {
      const parent = path.dirname(item.target);
      if (!fs.existsSync(parent)) {
        // 记录本次新建的目录链（由浅到深），失败时倒序清理
        const missing = [];
        let cur = parent;
        while (!fs.existsSync(cur)) {
          missing.push(cur);
          cur = path.dirname(cur);
        }
        fs.mkdirSync(parent, { recursive: true });
        createdDirs.push(...missing.reverse());
      }
      if (item.exists) {
        backups.set(item.target, fs.readFileSync(item.target));
        fs.writeFileSync(item.target, item.content);
        writtenOverwritten.push(item.rel);
      } else {
        // 写入前登记，确保写入中途失败（半成品）也能被回滚删除
        writtenAdded.push(item.target);
        fs.writeFileSync(item.target, item.content);
      }
    }

    log('[content-import] 写入完成，执行 validate…');
    runValidate(repoRoot, app.id);
    log('[content-import] validate 通过，执行 build…');
    runBuild(repoRoot, app.id);
    log('[content-import] build 通过');

    log(
      `[content-import] 完成（App ${app.id}）：共 ${planned.length} 个文件，新增 ${added.length}，覆盖 ${overwritten.length}；validate 通过；build 通过`
    );
    return {
      app: app.id,
      files: planned.map((p) => p.rel),
      added,
      overwritten,
      dryRun: false,
      validate: 'passed',
      build: 'passed',
    };
  } catch (error) {
    // 回滚：删除本次新增文件，恢复覆盖前备份，清理新建空目录
    for (const target of writtenAdded) {
      try {
        fs.rmSync(target, { force: true });
      } catch {
        // 继续恢复其余文件
      }
    }
    for (const [target, original] of backups) {
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, original);
      } catch {
        // 继续恢复其余文件
      }
    }
    for (const dir of [...createdDirs].reverse()) {
      try {
        if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
      } catch {
        // 目录非空或被占用时保留
      }
    }
    throw error;
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  try {
    const opts = parseImportArgs();
    if (opts.help) {
      console.log(USAGE);
      process.exit(0);
    }
    if (!opts.from) throw new Error('缺少 --from（用法见 --help）');
    const appId = opts.app ?? appFromArgv(process.argv.slice(2));
    importContent({ app: appId ?? resolveApp().id, from: opts.from, dryRun: opts.dryRun, replace: opts.replace });
  } catch (error) {
    console.error(`[content-import] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
