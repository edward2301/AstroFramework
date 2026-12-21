/**
 * sitemap 的 `lastmod` 取值。
 *
 * 为什么不是「构建时间」或「内容字段」：
 *
 *   · 用构建时间，122 条 loc 会得到同一个值。同一个时间戳等于没有信息，
 *     搜索引擎会判定该字段不可信并整体忽略。
 *   · 内容层没有统一日期字段：只有 guides / downloads 的 `updated` 与 cases 的
 *     `date`，而 models、categories、applications、faqs 以及全部静态页都没有。
 *     靠内容字段只能覆盖 16 条，剩下的要么编一个日期（假信号），要么留空。
 *
 * 因此取「产出该页的那份源文件最后一次提交时间」：逐页不同、真实存在，
 * 内容被替换后提交即自动更新，不需要任何人手工维护第二份日期。
 *
 * 边界与取舍：
 *   · 只认已提交的内容。工作区里改过但没提交的文件，lastmod 仍是上次提交时间 ——
 *     lastmod 表达的是「这个版本何时对外可见」，与未提交的草稿无关。
 *   · 取不到（不是 git 工作区、git 不可用、页面找不到对应源文件）时返回 null，
 *     由调用方直接省略该字段，**不用构建时间兜底**，避免制造假的更新时间。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { LOCALES, DEFAULT_LOCALE, parsePath, type Locale } from '@astro-framework/core';
import { resolveAppByDir } from '@astro-framework/core/app-registry';
import { detailPath } from '../../data/routes.ts';

/** 源文件仓库内相对路径 → ISO 提交时间（只保留每文件最新一条） */
type GitDates = Map<string, string>;

/** `${locale}:${语言无关路径}` → 源文件仓库内相对路径 */
type PageSources = Map<string, string>;

function listFiles(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full));
    else files.push(full);
  }
  return files;
}

/** 集合条目 id：内容根目录下的相对路径去掉扩展名（与 glob loader 的 id 规则一致） */
function entryId(root: string, base: string, file: string): string {
  return relative(join(root, base), file)
    .replace(/\\/g, '/')
    .replace(/\.(json|md)$/, '');
}

/**
 * 一次 `git log` 取全部文件的提交时间。
 *
 * 逐文件调用 `git log -1` 要起几十个进程（Windows 上尤其慢），这里用单次遍历：
 * `git log` 默认从新到旧，某路径首次出现的那条就是它最新的提交时间。
 */
function gitDates(root: string): GitDates {
  const dates: GitDates = new Map();

  // 重命名尚未提交时（如 git mv 后、commit 前），git log 里只有旧路径。
  // 从暂存的 rename 建立 新路径 → 旧路径 映射，让新路径也能拿到旧提交时间。
  const renamedFrom = new Map<string, string>();
  try {
    const staged = execFileSync('git', ['diff', '--cached', '--name-status', '-M'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    for (const line of staged.split('\n')) {
      const parts = line.trim().split('\t');
      if (!parts[0]?.startsWith('R') || !parts[1] || !parts[2]) continue;
      renamedFrom.set(parts[2].replace(/\\/g, '/'), parts[1].replace(/\\/g, '/'));
    }
  } catch { /* 无暂存区时忽略 */ }

  let output: string;
  try {
    output = execFileSync('git', ['log', '--pretty=format:%x01%cI', '--name-only'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 128 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    /* 不是 git 工作区或 git 不可用：空表 → 全部省略 lastmod */
    return dates;
  }

  let current = '';
  for (const rawLine of output.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('\u0001')) {
      current = line.slice(1).trim();
      continue;
    }

    if (!current) continue;
    const file = line.replace(/\\/g, '/');
    if (!dates.has(file)) dates.set(file, current);
    // 同一提交里把新路径也登记一次（只在尚未提交、需要映射时生效）
    for (const [target, source] of renamedFrom) {
      if (source === file && !dates.has(target)) dates.set(target, current);
    }
  }

  return dates;
}

/**
 * 建立「URL → 源文件」映射。
 *
 * 单文件双语的集合（译文内嵌在 `locales` 里）中英两版指向同一份文件；
 * 指南与问答按目录分语言（`guides/zh/*.md`），中英各一份，各自登记。
 */
function pageSources(root: string): PageSources {
  const sources: PageSources = new Map();
  // git log 输出的路径相对仓库根（与本函数运行的 cwd 无关），
  // 因此映射也必须相对仓库根，否则与 gitDates 的键对不上，lastmod 全部落空。
  const REPO_ROOT = join(root, '..', '..');
  // 内容根按「正在构建的 app 目录」反查，不读 APP env：裸 astro build 不设 APP，
  // 读 env 会让 other 的 lastmod 指向 site 的源文件。
  const APP = resolveAppByDir(relative(REPO_ROOT, root).replace(/\\/g, '/'));
  const CONTENT_ROOT = join(REPO_ROOT, APP.contentDir, 'data');
  const CONTENT_PAGES = join(REPO_ROOT, APP.contentDir, 'pages');
  const toRepoPath = (absolute: string) => relative(REPO_ROOT, absolute).replace(/\\/g, '/');

  const register = (path: string, file: string, locales: readonly Locale[]) => {
    for (const locale of locales) {
      const key = `${locale}:${path}`;
      if (!sources.has(key)) sources.set(key, toRepoPath(file));
    }
  };

  /* 译文内嵌：一个条目文件同时产出中英两版 */
  const allLocales = [...LOCALES];

  const categories = join(CONTENT_ROOT, 'categories');
  for (const file of listFiles(categories)) {
    if (!file.endsWith('.json')) continue;
    register(detailPath.category(entryId(CONTENT_ROOT, 'categories', file)), file, allLocales);
  }

  /* 型号页 URL 已扁平：/products/<型号>/，不再需要读条目里的 category */
  const models = join(CONTENT_ROOT, 'models');
  for (const file of listFiles(models)) {
    if (!file.endsWith('.json')) continue;
    register(detailPath.model(entryId(CONTENT_ROOT, 'models', file)), file, allLocales);
  }

  const applications = join(CONTENT_ROOT, 'applications');
  for (const file of listFiles(applications)) {
    if (!file.endsWith('.json')) continue;
    register(
      detailPath.application(entryId(CONTENT_ROOT, 'applications', file)),
      file,
      allLocales
    );
  }

  const cases = join(CONTENT_ROOT, 'cases');
  for (const file of listFiles(cases)) {
    if (!file.endsWith('.json')) continue;
    register(detailPath.caseStudy(entryId(CONTENT_ROOT, 'cases', file)), file, allLocales);
  }

  /* 按目录分语言的两个集合：id 形如 `install-checklist` 或 `zh/install-checklist` */
  const perLocale = [
    { dir: 'guides', toPath: detailPath.guide },
    { dir: 'faqs', toPath: detailPath.faq },
  ] as const;

  for (const { dir, toPath } of perLocale) {
    for (const file of listFiles(join(CONTENT_ROOT, dir))) {
      if (!file.endsWith('.md')) continue;
      const id = entryId(CONTENT_ROOT, dir, file);
      const [maybeLocale, ...rest] = id.split('/');
      const locale = (LOCALES as readonly string[]).includes(maybeLocale) ? maybeLocale : null;
      const slug = locale ? rest.join('/') : id;
      if (locale) register(toPath(slug), file, [locale as Locale]);
      else register(toPath(slug), file, [DEFAULT_LOCALE]);
    }
  }

  /* 静态页：路径写在条目 JSON 的 `path` 字段里，一个文件对应一个页面（中英共用） */
  const entries = CONTENT_PAGES;
  for (const file of listFiles(entries)) {
    if (!file.endsWith('.json')) continue;
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    const path =
      data && typeof data === 'object' && 'path' in data && typeof data.path === 'string'
        ? data.path
        : null;
    if (!path) continue;
    register(path, file, allLocales);
  }

  return sources;
}

/**
 * 生成 URL → lastmod 的解析函数。配置阶段调用一次，`serialize` 里逐条调用。
 *
 * 返回提交时间的 UTC ISO 串：sitemap 集成会用 `new Date()` 再序列化一次，
 * 直接给带时区的原值可以保留真实提交时刻，而不是被压成某个整点。
 */
export function createLastmod(root: string): (url: string) => string | null {
  const dates = gitDates(root);
  const sources = pageSources(root);

  return function lastmodFor(url: string): string | null {
    let pathname: string;
    try {
      pathname = new URL(url).pathname;
    } catch {
      return null;
    }

    const { locale, path } = parsePath(pathname);
    const file = sources.get(`${locale}:${path}`);
    if (!file) return null;

    const committed = dates.get(file);
    if (!committed) return null;

    const stamp = new Date(committed);
    return Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
  };
}
