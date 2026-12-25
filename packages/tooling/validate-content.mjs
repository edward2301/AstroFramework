#!/usr/bin/env node
/**
 * 内容体检。由 `packages/tooling/build-guard.mjs` 在每次 `astro build` 开始时调用，
 * 也可单独执行 `npm run validate`。发现错误即退出码 1，中断构建。
 *
 * schema 能保证字段类型与取值范围，但保证不了这些：
 *   1. 标题与描述的长度，以及标题在全站（含页面级文案）的唯一性
 *   2. 引用指向的条目是否真的存在（含 guides / faqs 的 reference）
 *   3. 型号编码与文件名是否一致（编码同时出现在字段、文件名、URL 三处）
 *   4. 品类对比表的列，是否每个型号的参数里都有对应键
 *
 * 四条都依赖跨条目的关系，无法写进单个集合的 zod schema，因此单独成脚本。
 *
 * 标题后缀、页面级文案与 slug/字符计数规则全部从 src 下的 TS 模块
 * 直接导入（Node 24 支持类型擦除），避免规则漂移。
 */
import fs from 'node:fs';
import path from 'node:path';
import { cliAppContext, loadAppModules } from './shared/app-context.mjs';
import { toSlug } from '@astro-framework/core';
import { LOCALES, DEFAULT_LOCALE, LOCALE_LABELS, bareSlug, localeOfEntryId } from '@astro-framework/core';

const CTX = cliAppContext();
const {
  SITE, ORGANIZATION, PAGES, applyTitleSuffix,
  findDescriptionIssues, findTitleIssues, hasPlaceholder, INDUSTRY,
} = await loadAppModules(CTX);
const ROOT = CTX.appRoot + path.sep;
const CONTENT_DIR = path.join(CTX.contentDir, 'data');
const PUBLIC_DIR = CTX.publicDir;
// 诊断文案里的内容路径用 app 自己的内容根，避免迁移后指向不存在的 packages/content。
const CONTENT_LABEL = CTX.contentDir.replace(/\\/g, '/');
const CONFIG_LABEL = `${CONTENT_LABEL}/config/vertical.json`;
const PAGES_LABEL = `${CONTENT_LABEL}/pages`;

/* ---------- 工具 ---------- */

const errors = [];
const warnings = [];

/**
 * 发布闸门：三处内容软校验（占位词、维度别名未命中、关键词分工）共用。
 * 默认只告警，REQUIRE_REAL_CONTENT=1 的发布模式升级为错误。
 */
const strictContent = process.env.REQUIRE_REAL_CONTENT === '1';

const fail = (file, msg) => errors.push({ file, msg });
const warn = (file, msg) => warnings.push({ file, msg });
/** 软校验的统一出口：默认告警，严格模式升级为错误 */
const softFail = (file, msg) => (strictContent ? fail(file, msg) : warn(file, msg));

/** 品牌后缀拼接：唯一实现在 lib/seo/branding.ts，与运行时 buildMeta 共用 */
const withSuffix = applyTitleSuffix;

/** 取 YAML frontmatter 正文；没有则返回 null */
function frontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match ? match[1] : null;
}

/** frontmatter 之后的 Markdown 正文，用于「有文件无内容」的检查 */
function bodyOf(raw) {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').trim();
}

function pickScalar(block, key) {
  const match = block.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
  if (!match) return undefined;
  let value = match[1].trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value;
}

/** 支持 `key: [a, b]` 与 `key:\n  - a\n  - b` 两种写法 */
function pickList(block, key) {
  const inline = block.match(new RegExp(`^${key}:\\s*\\[(.*?)\\]\\s*$`, 'm'));
  if (inline) {
    return inline[1]
      .split(',')
      .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }

  const lines = block.split(/\r?\n/);
  const start = lines.findIndex((line) => new RegExp(`^${key}:\\s*$`).test(line));
  if (start === -1) return [];

  const items = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (/^\S/.test(line)) break;
    const item = line.match(/^\s*-\s*(.+?)\s*$/);
    if (item) items.push(item[1].replace(/^['"]|['"]$/g, ''));
  }
  return items;
}

function readJsonCollection(name) {
  const dir = path.join(CONTENT_DIR, name);
  if (!fs.existsSync(dir)) return [];

  /**
   * 递归扫描，与 content.config.ts 的递归 glob 保持一致：
   * 只扫顶层会让子目录条目被 Astro 收录进站点、却逃过本脚本的全部校验。
   * 注意 readdirSync recursive 在 Windows 下返回反斜杠路径，需统一为 posix，
   * 且 Astro 对递归 glob 的条目 id 是「不含扩展名的相对路径」，这里保持同构。
   */
  return fs
    .readdirSync(dir, { recursive: true })
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const rel = `${CONTENT_LABEL}/data/${name}/${f.replace(/\\/g, '/')}`;
      // f 相对集合目录，Astro 的条目 id 即「不含扩展名的相对路径」，保持同构
      const id = f.replace(/\\/g, '/').replace(/\.json$/, '');
      try {
        return {
          id,
          file: rel,
          data: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')),
        };
      } catch (e) {
        fail(rel, `JSON 解析失败：${e.message}`);
        return null;
      }
    })
    .filter(Boolean);
}

function readMarkdownCollection(name) {
  const dir = path.join(CONTENT_DIR, name);
  if (!fs.existsSync(dir)) return [];
  // 递归扫描，与 JSON 集合同理：Markdown 集合的递归 glob 覆盖子目录，校验不能只看顶层
  return fs
    .readdirSync(dir, { recursive: true })
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const rel = `${CONTENT_LABEL}/data/${name}/${f.replace(/\\/g, '/')}`;
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      const block = frontmatter(raw);
      if (!block) {
        fail(rel, '缺少 frontmatter');
        return null;
      }
      return {
        id: f.replace(/\\/g, '/').replace(/\.md$/, ''),
        // 语言由目录前缀表达（guides/zh/foo.md → zh），与路由和 schema 同一条规则
        locale: localeOfEntryId(f.replace(/\\/g, '/').replace(/\.md$/, '')),
        slug: bareSlug(f.replace(/\\/g, '/').replace(/\.md$/, '')),
        file: rel,
        data: {
          draft: pickScalar(block, 'draft') === 'true',
          image: pickScalar(block, 'image'),
          title: pickScalar(block, 'title'),
          question: pickScalar(block, 'question'),
          updated: pickScalar(block, 'updated'),
          seoTitle: pickScalar(block, 'seoTitle'),
          seoDescription: pickScalar(block, 'seoDescription'),
          relatedModels: pickList(block, 'relatedModels'),
          relatedApplications: pickList(block, 'relatedApplications'),
          relatedFaqs: pickList(block, 'relatedFaqs'),
          /** frontmatter 之后的正文，用于「建了文件但正文是空的」这类检查 */
          body: bodyOf(raw),
        },
      };
    })
    .filter(Boolean);
}

/* ---------- 载入 ---------- */

const categories = readJsonCollection('categories');
const models = readJsonCollection('models');
const applications = readJsonCollection('applications');
const cases = readJsonCollection('cases');
const downloads = readJsonCollection('downloads');
const about = readJsonCollection('about');
const guides = readMarkdownCollection('guides');
const faqs = readMarkdownCollection('faqs');

/** 引用校验只认已发布条目：已发布页面不得链接到草稿 */
const published = (list) => list.filter((entry) => !entry.data.draft);
const publishedCategories = published(categories);
const publishedModels = published(models);
const publishedApplications = published(applications);
const publishedCases = published(cases);
const publishedAbout = published(about);
const publishedGuides = published(guides);
const publishedFaqs = published(faqs);

const index = {
  categories: new Set(publishedCategories.map((c) => c.id)),
  models: new Set(publishedModels.map((m) => m.id)),
  applications: new Set(publishedApplications.map((a) => a.id)),
  cases: new Set(publishedCases.map((c) => c.id)),
  // guides / faqs 按语言分文件，id 带语言前缀；引用既可以写带前缀的 id，
  // 也可以写语言无关的 slug（推荐后者，中文文件不必关心自己在哪个目录）
  guides: new Set(publishedGuides.flatMap((g) => [g.id, g.slug])),
  faqs: new Set(publishedFaqs.flatMap((f) => [f.id, f.slug])),
};

/**
 * 含草稿的全量索引，仅用于诊断分类：把「公开条目引用草稿」与「失效引用」区分开。
 * index（仅已发布）仍是引用合法性的判定基准；allIndex 只回答「这个 id 是否存在（哪怕是草稿）」。
 */
const allIndex = {
  models: new Set(models.map((m) => m.id)),
  applications: new Set(applications.map((a) => a.id)),
  cases: new Set(cases.map((c) => c.id)),
  faqs: new Set(faqs.flatMap((f) => [f.id, f.slug])),
};

/**
 * 关系引用诊断：引用到草稿 → 软告警；引用到根本不存在的条目 → 软告警（失效引用）。
 * 两者默认告警，REQUIRE_REAL_CONTENT=1 升级为错误（B4：先告警，不直接阻断）。
 */
const checkRelationRef = (file, label, id, publishedSet, allSet) => {
  if (publishedSet.has(id)) return;
  if (allSet.has(id)) {
    softFail(file, `公开条目引用草稿 ${label}「${id}」（草稿不应出现在已发布页面）`);
  } else {
    softFail(file, `${label} 引用「${id}」不存在（失效引用）`);
  }
};

/** 品类与型号共享 /products/ 下一段 URL，id 必须不相交 */
const categoryRouteIds = new Set(publishedCategories.map((c) => c.id.split('/').pop()));

/* ---------- 1. 标题与描述（内容集合 + 页面级文案） ---------- */

const seenTitles = new Map();

function checkSeo(entry, label) {
  const { data, file } = entry;

  if (typeof data.seoTitle !== 'string' || data.seoTitle.trim() === '') {
    fail(file, `缺少 seoTitle${label ? `（${label}）` : ''}`);
  } else {
    const title = withSuffix(data.seoTitle);
    const prev = seenTitles.get(title);
    if (prev) fail(file, `标题与 ${prev} 重复：${title}`);
    else seenTitles.set(title, file);

    checkSeoQuality(file, data.seoTitle, data.seoDescription, label, data.title ?? data.name);
  }

  if (typeof data.seoDescription !== 'string' || data.seoDescription.trim() === '') {
    fail(file, `缺少 seoDescription${label ? `（${label}）` : ''}`);
  }
}

/**
 * SEO 内容质量判据：源语言与译文共用，避免译文只量宽度、漏掉模板填充/截断。
 * 占位词默认只告警（demo 目录），REQUIRE_REAL_CONTENT=1 时升级为错误。
 */
function checkSeoQuality(file, title, description, label = '', sourceTitle = undefined) {
  const prefix = label ? `${label}` : '';
  for (const issue of findTitleIssues(title, sourceTitle)) fail(file, prefix ? `${prefix}${issue}` : issue);
  if (typeof description === 'string' && description.trim() !== '') {
    for (const issue of findDescriptionIssues(description)) fail(file, prefix ? `${prefix}${issue}` : issue);
  }
  for (const [kind, value] of [['标题', title], ['描述', description]]) {
    if (typeof value !== 'string' || !hasPlaceholder(value)) continue;
    softFail(file, `${prefix}${kind}含占位词（内容待替换）`);
  }
}

for (const entry of [
  ...publishedCategories,
  ...publishedModels,
  ...publishedApplications,
  ...publishedCases,
  ...publishedGuides,
  ...publishedFaqs,
]) {
  checkSeo(entry);
}

// 页面条目与内容集合共用同一份唯一性表；页面标题重复同样会阻断构建。
// 条目按「页面 → 语言」组织，两种语言的标题都要查，否则中文标题超长不会被发现。
// 顺带校验路径唯一性：两条条目指向同一个 URL 时，产物会互相覆盖。
const seenPagePaths = new Map();

/**
 * 内容条目派生出的路由（与 lib/pages/routes.ts 的 detailPath 同源）。
 * 静态页面条目若占用同一路径，产物会互相覆盖——这类冲突过去无人校验。
 */
// 前缀取自页面条目（与 routes.ts 同源），避免 import routes.ts 触发其目录 import
const routePrefix = (id) => (PAGES[id]?.path ?? '/').replace(/\/+$/, '');
const derivedRoutes = new Set([
  ...[...index.models].map((id) => `${routePrefix('products')}/${id}`),
  ...[...index.categories].map((id) => `${routePrefix('products')}/${id}`),
  ...[...index.applications].map((id) => `${routePrefix('applications')}/${id}`),
  ...[...index.cases].map((id) => `${routePrefix('caseStudies')}/${id}`),
  ...[...index.guides].map((id) => `${routePrefix('guides')}/${bareSlug(id)}`),
  ...[...index.faqs].map((id) => `${routePrefix('faq')}/${bareSlug(id)}`),
].map((p) => p.replace(/\/+$/, '') || '/'));
/** 主导航内 order → 条目，用于发现顺序冲突 */
const mainOrders = new Map();
/** 页脚各分区内 order → 条目 */
const footerOrders = new Map();

for (const [id, def] of Object.entries(PAGES)) {
  // 带上 path：条目 id 与文件名不同构，按 id 搜不到文件，按 path 能直接定位到条目
  const file = `${PAGES_LABEL} → ${id}（${def.path}）`;

  /**
   * 路径现在是条目里的数据：写错不会被路由层发现，只会产出一个打不开的地址。
   *
   * 「只许小写」这一条同时堵住了大小写重复：Astro 按路径逐目录产出，
   * 大小写不敏感的文件系统（Windows / macOS）会把 /About/ 与 /about/ 落到同一目录
   * 而互相覆盖，Linux 上却是两个页面 —— 不允许大写就从源头消灭这种平台差异。
   */
  if (!/^\/$|^\/[a-z0-9-]+(\/[a-z0-9-]+)*\/$/.test(def.path)) {
    fail(
      file,
      `路径 ${def.path} 格式不合法：须以 / 开头与结尾，段内只允许小写字母、数字与连字符`
    );
  }

  const normalized = def.path.replace(/\/+$/, '') || '/';
  const prevPath = seenPagePaths.get(normalized);
  if (prevPath) {
    fail(file, `路径 ${def.path} 与 ${prevPath} 重复（去除尾斜杠后相同），产物会互相覆盖`);
  } else {
    seenPagePaths.set(normalized, file);
  }

  if (derivedRoutes.has(normalized)) {
    fail(file, `路径 ${def.path} 与内容条目派生路由冲突，产物会互相覆盖`);
  }

  // 导航顺序必须在同一区内唯一：重复时顺序取决于条目声明顺序，改 import 就变。
  if (def.nav?.main) {
    const prev = mainOrders.get(def.nav.main.order);
    if (prev) {
      fail(file, `主导航 order ${def.nav.main.order} 与 ${prev} 重复，顺序将取决于声明顺序`);
    } else {
      mainOrders.set(def.nav.main.order, id);
    }
  }

  if (def.nav?.footer) {
    const column = def.nav.footer.column;
    if (!footerOrders.has(column)) footerOrders.set(column, new Map());
    const bucket = footerOrders.get(column);
    const prev = bucket.get(def.nav.footer.order);
    if (prev) {
      fail(
        file,
        `页脚「${column}」栏 order ${def.nav.footer.order} 与 ${prev} 重复，顺序将取决于声明顺序`
      );
    } else {
      bucket.set(def.nav.footer.order, id);
    }
  }

  for (const [locale, seo] of Object.entries(def.seo)) {
    checkSeo(
      {
        file: `${file}[${locale}]`,
        data: { seoTitle: seo.title, seoDescription: seo.description },
      },
      `页面级 ${locale}`
    );
  }
}

/**
 * 译文元标签校验。
 *
 * 遍历条目上的**所有**语言，而不是写死中文：新增语言后自动纳入校验，
 * 不会出现「新语言的 seoTitle 超长却没人管」。
 * 缺译不算错（允许分批翻译），但一旦填了就必须与源语言同标准。
 */
function checkLocalizedSeo(entry) {
  const locales = entry.data.locales ?? {};

  for (const [locale, tr] of Object.entries(locales)) {
    if (!tr) continue;
    const label = LOCALE_LABELS[locale] ?? locale;

    if (tr.seoTitle) {
      const title = withSuffix(tr.seoTitle);
      const prev = seenTitles.get(title);
      if (prev) fail(entry.file, `${label}标题与 ${prev} 重复：${title}`);
      else seenTitles.set(title, `${entry.file}（${label}）`);
    }

    // 译文与源语言同标准：内容判据（填充/截断/占位词）不能只查源语言
    if (tr.seoTitle || tr.seoDescription) {
      checkSeoQuality(entry.file, tr.seoTitle ?? '', tr.seoDescription ?? '', label, tr.title ?? entry.data.title);
    }
  }
}

for (const entry of [
  ...publishedCategories,
  ...publishedModels,
  ...publishedApplications,
  ...publishedCases,
  ...publishedGuides,
  ...publishedFaqs,
]) {
  checkLocalizedSeo(entry);
}

/**
 * 译文完整度。
 *
 * 这里是**错误**而不是告警：一旦允许「缺译也发布」，该语言页面就会整片显示源语言内容 ——
 * 构建通过、链接正确、页面全英文。这种状态比构建失败糟得多，
 * 因为它只会在上线后被客户看到。
 *
 * 若确实要「先出英文、后补译文」，正确做法是暂时不发布该语言的这个页面，
 * 而不是带着源语言内容上线。
 */
// 必填译文字段来自行业配置；guides / faqs 按目录分文件，缺译由 checkMarkdownPairs 校验。
const REQUIRED_TRANSLATION = INDUSTRY.schema.requiredTranslation;

function checkTranslation(entry, collection) {
  const required = REQUIRED_TRANSLATION[collection];
  if (!required) return;

  const locales = entry.data.locales ?? {};

  for (const locale of LOCALES) {
    if (locale === DEFAULT_LOCALE) continue;
    const label = LOCALE_LABELS[locale] ?? locale;
    const tr = locales[locale];

    if (!tr) {
      fail(
        entry.file,
        `缺少${label}译文：该语言页面会整片显示源语言内容。` +
          `请补 locales.${locale}，或先不要发布该语言的这个页面`
      );
      continue;
    }

    const isEmpty = (v) => v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
    const missing = required.filter((key) => isEmpty(tr[key]));
    if (missing.length > 0) {
      fail(entry.file, `${label}译文缺少字段 ${missing.join(', ')}：该语言页面会出现源语言内容`);
    }
  }
}

/**
 * 已载入、可做译文校验的集合（guides / faqs 按目录分文件，由 checkMarkdownPairs 负责）。
 *
 * 遍历配置声明的集合，而不是写死这张表的键：配置里把 categories 写成 categorie，
 * 旧写法会被 checkTranslation 里的 `if (!required) return` 静默跳过，
 * 整站少一个集合的译文校验却构建通过。未知集合一律显性报错。
 */
const translatableCollections = {
  categories: publishedCategories,
  models: publishedModels,
  applications: publishedApplications,
  cases: publishedCases,
  about: publishedAbout,
};

for (const collection of Object.keys(REQUIRED_TRANSLATION)) {
  const list = translatableCollections[collection];
  if (!list) {
    fail(
      CONFIG_LABEL,
      `requiredTranslation 声明了未知集合「${collection}」：没有对应的已载入集合，译文校验会被静默跳过`
    );
    continue;
  }
  for (const entry of list) checkTranslation(entry, collection);
}

/* about 三段卡片的 hrefPage 必须是已发布页面的 id（路径由装配层从条目派生） */
const publishedPageIds = new Set(
  Object.entries(PAGES).filter(([, def]) => !def.draft).map(([id]) => id)
);
for (const entry of publishedAbout) {
  entry.data.sections.forEach((s, i) => {
    if (!publishedPageIds.has(s.hrefPage)) {
      fail(entry.file, `sections[${i}].hrefPage "${s.hrefPage}" 不是已发布页面的 id（见 ${PAGES_LABEL}/index.ts）`);
    }
  });

  // 卡片段按下标合并：段数与源语言不一致时，译文后面的段会整体错位（少数几段则回落原文）。
  // 视图层保留回落语义，这里只把错位风险摆出来。
  for (const [locale, tr] of Object.entries(entry.data.locales ?? {})) {
    if (!tr.sections) continue;
    if (tr.sections.length !== entry.data.sections.length) {
      softFail(
        entry.file,
        `${locale} 的卡片段数（${tr.sections.length}）与源语言（${entry.data.sections.length}）不一致，按下标合并可能错位`
      );
    }
  }
}

/* ---------- 1.2 Markdown 集合的语言配对 ---------- */

/**
 * guides / faqs 按目录分语言（zh/*.md），「缺译」指缺该语言的文件。
 * 这里按 slug 配对检查三件事：
 *
 * 1. **每个 slug 在每个语言下都有文件** —— 缺一个，该语言就少一个可索引页面，
 *    而且缺的那一版通常是搜索量更小的语言，补起来最容易被无限推迟；
 * 2. **同一 slug 在同一语言下只能有一个文件** —— 英文写 foo.md、又写 en/foo.md
 *    会产出两条同 URL 的路由，Astro 报错信息很难看懂，在这里先拦；
 * 3. **正文不能为空** —— 建了文件却只填 frontmatter，页面会是一个有标题无内容的空壳。
 */
function checkMarkdownPairs(list, collection) {
  const bySlug = new Map();

  for (const entry of list) {
    if (!bySlug.has(entry.slug)) bySlug.set(entry.slug, new Map());
    const bucket = bySlug.get(entry.slug);
    const prev = bucket.get(entry.locale);
    if (prev) {
      fail(
        entry.file,
        `slug「${entry.slug}」在 ${entry.locale} 下出现两个文件（另一个是 ${prev.file}）。` +
          `默认语言不要加目录前缀，其他语言才用 ${entry.locale}/ 前缀`
      );
      continue;
    }
    bucket.set(entry.locale, entry);

    if (!entry.data.body) {
      fail(entry.file, '正文为空：frontmatter 之后必须有 Markdown 内容');
    }
  }

  for (const [slug, bucket] of bySlug) {
    for (const locale of LOCALES) {
      if (bucket.has(locale)) continue;
      const source = bucket.get(DEFAULT_LOCALE) ?? [...bucket.values()][0];
      const expected =
        locale === DEFAULT_LOCALE
          ? `${CONTENT_LABEL}/data/${collection}/${slug}.md`
          : `${CONTENT_LABEL}/data/${collection}/${locale}/${slug}.md`;
      fail(
        source.file,
        `缺少${LOCALE_LABELS[locale] ?? locale}版本，应新建 ${expected}。` +
          `缺译文时该语言页面不会生成（不会拿源语言正文凑页面）`
      );
    }
  }
}

for (const [collection, list] of Object.entries({
  guides: publishedGuides,
  faqs: publishedFaqs,
})) {
  checkMarkdownPairs(list, collection);
}

// downloads 没有独立 SEO 字段，它只出现在资料列表页

/* ---------- 2. 型号编码与文件名一致 ---------- */

for (const m of publishedModels) {
  const expected = toSlug(m.data.code ?? '');
  // 条目 id 可能含子目录前缀（与 Astro 递归 glob 的 id 同构），文件名比对取 basename
  const basename = m.id.split('/').pop();
  if (expected !== basename) {
    fail(m.file, `型号编码 ${m.data.code} 对应的 slug 为 ${expected}，与文件名 ${m.id} 不一致`);
  }
  if (!/^[a-z0-9-]+$/.test(basename)) {
    fail(m.file, `型号 id ${basename} 不是合法 slug（只允许小写字母、数字与连字符）`);
  }
  if (categoryRouteIds.has(basename)) {
    fail(m.file, `型号 id ${basename} 与品类 id 冲突：两者同为 /products/${basename}/`);
  }
  if (!index.categories.has(m.data.category)) {
    fail(m.file, `category 引用 ${m.data.category} 不存在`);
  }
  for (const r of m.data.replacement ?? []) {
    checkRelationRef(m.file, 'replacement', r, index.models, allIndex.models);
    if (r === m.id) fail(m.file, 'replacement 指向自身');
    // 替代关系 A→B→A 会让「停产替代」陷入循环，用户点到最后回到起点
    const target = publishedModels.find((x) => x.id === r);
    if (target?.data.replacement?.includes(m.id)) {
      fail(m.file, `replacement 与 ${r} 互相替代（A→B→A 循环）`);
    }
  }
  // applications / relatedCases 字段已移除：应用与案例关系只在 applications.recommended /
  // cases.config 单向维护，型号页经 relations.ts 反查，不再需要这里的正向引用校验。
  if (m.data.datasheet && !fs.existsSync(path.join(PUBLIC_DIR, m.data.datasheet))) {
    softFail(m.file, `datasheet ${m.data.datasheet} 在 public/ 下不存在，页面将不输出下载链接`);
  }
}

/*
 * 参数单源校验（Stage C）：specs 是唯一事实源——
 * - id 唯一、featured 数 == keyParamCount、id 与 group 都在行业配置清单内；
 * - 每个 id 在 en/zh 字典 model.spec 有标签（自由文本 label 特例除外），分组有标题。
 */
const specConfig = INDUSTRY.schema.model.specs ?? [];
const specGroupConfig = INDUSTRY.schema.model.specGroups ?? [];
const specIdSet = new Set(specConfig.map((s) => s.id));
const specGroupSet = new Set(specGroupConfig);
// 配置自身先闭环：id / group 不重复、每条参数声明的 group 已登记。
// specGroupById 是 id → group 精确映射的唯一来源；内容里 id 正确但放错组也要阻断。
const seenSpecIds = new Set();
for (const s of specConfig) {
  if (seenSpecIds.has(s.id)) fail(CONFIG_LABEL, `行业配置 schema.model.specs 的 id 重复：${s.id}`);
  seenSpecIds.add(s.id);
  if (!specGroupSet.has(s.group)) {
    fail(CONFIG_LABEL, `行业配置参数 ${s.id} 的 group「${s.group}」未在 schema.model.specGroups 中登记`);
  }
}
if (specGroupConfig.length !== specGroupSet.size) fail(CONFIG_LABEL, '行业配置 schema.model.specGroups 存在重复项');
const specGroupById = new Map(specConfig.map((s) => [s.id, s.group]));
let specDomainDict = null;
const dictPath = path.join(CTX.contentDir, 'dict', 'domain.json');
if (fs.existsSync(dictPath)) specDomainDict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));

for (const m of publishedModels) {
  const specs = m.data.specs;
  if (!specs?.length) continue;
  const ids = new Set();
  for (const s of specs) {
    if (ids.has(s.id)) fail(m.file, `specs id 重复：${s.id}`);
    ids.add(s.id);
    // 精确映射：只查「id 与 group 各自在清单内」不足以发现参数被放错规格组。
    const expectedGroup = specGroupById.get(s.id);
    if (expectedGroup === undefined) {
      fail(m.file, `未知 specs id：${s.id}`);
    } else if (s.group !== expectedGroup) {
      fail(m.file, `参数 ${s.id} 的 group 应为 ${expectedGroup}，实际为 ${s.group}`);
    }
    if (s.label) continue; // C4 自由文本特例：显式 label，不查字典
    for (const locale of LOCALES) {
      if (!specDomainDict?.[locale]?.model?.spec?.[s.id]) {
        softFail(m.file, `specs id「${s.id}」在 ${CONTENT_LABEL}/dict/domain.json 的 ${locale}.model.spec 缺少标签`);
      }
    }
  }
  const featured = specs.filter((s) => s.featured).length;
  if (featured !== INDUSTRY.schema.model.keyParamCount) {
    fail(m.file, `specs featured 数 ${featured} != keyParamCount ${INDUSTRY.schema.model.keyParamCount}`);
  }
}
for (const gid of specGroupConfig) {
  for (const locale of LOCALES) {
    if (!specDomainDict?.[locale]?.model?.specGroup?.[gid]) {
      softFail(CONFIG_LABEL, `specGroup「${gid}」在 ${CONTENT_LABEL}/dict/domain.json 的 ${locale}.model.specGroup 缺少标题`);
    }
  }
}

/*
 * 图片盘点：所有 image 引用必须在 public/ 下存在；孤儿图只告警。
 * 路径就近写在内容条目与行业配置里，不建第二份 manifest（会漂移）。
 */
const imageRefs = new Map();
const refImage = (source, image) => {
  // 接受所有 public/ 下的绝对路径：内容图、OG 图、logo 都要盘点
  if (typeof image !== 'string' || !image.startsWith('/')) return;
  const list = imageRefs.get(image) ?? [];
  list.push(source);
  imageRefs.set(image, list);
};

for (const [label, entries] of Object.entries({
  models: publishedModels,
  categories: publishedCategories,
  applications: publishedApplications,
  cases: publishedCases,
  downloads: published(downloads),
  guides: publishedGuides,
  faqs: publishedFaqs,
})) {
  for (const entry of entries) refImage(`${label}/${entry.id}`, entry.data.image);
}
for (const entry of publishedAbout) {
  (entry.data.sections ?? []).forEach((s, i) => refImage(`about/sections[${i}]`, s.image));
  for (const tr of Object.values(entry.data.locales ?? {})) {
    (tr.sections ?? []).forEach((s, i) => refImage(`about.locales/sections[${i}]`, s.image));
  }
}
for (const dim of INDUSTRY.conditions.dimensions) refImage(`conditions/${dim.id}`, dim.image);
refImage('site.json', SITE.ogImage);
refImage('organization.json', ORGANIZATION.logo);

for (const [image, sources] of imageRefs) {
  if (!fs.existsSync(path.join(PUBLIC_DIR, image))) {
    softFail(sources.join(', '), `图片 ${image} 在 public/ 下不存在（页面会输出破图）`);
  }
}

const walkImages = (dir, acc = []) => {
  if (!fs.existsSync(dir)) return acc;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) walkImages(full, acc);
    else acc.push('/' + path.relative(PUBLIC_DIR, full).replace(/\\/g, '/'));
  }
  return acc;
};
for (const image of walkImages(path.join(PUBLIC_DIR, 'images'))) {
  if (!imageRefs.has(image)) warn(image, '孤儿图片：没有任何内容条目引用');
}

/*
 * 未用资料文件：public/ 下的 PDF 若未被任何型号的 datasheet 或资料的 file 引用，
 * 视为孤儿资源（运营上传后忘了挂到条目）。只告警，不阻断。
 */
const fileRefs = new Set();
for (const m of publishedModels) if (m.data.datasheet) fileRefs.add(m.data.datasheet);
for (const d of published(downloads)) if (d.data.file) fileRefs.add(d.data.file);
const walkPdf = (dir, acc = []) => {
  if (!fs.existsSync(dir)) return acc;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) walkPdf(full, acc);
    else if (item.name.toLowerCase().endsWith('.pdf')) {
      acc.push('/' + path.relative(PUBLIC_DIR, full).replace(/\\/g, '/'));
    }
  }
  return acc;
};
for (const pdf of walkPdf(PUBLIC_DIR)) {
  if (!fileRefs.has(pdf)) warn(pdf, '未用资料：public/ 下的 PDF 未被任何型号 datasheet 或资料 file 引用');
}

/*
 * 更新时间报告：指南正文有 updated 字段，供 sitemap lastmod 与「最近更新」使用。
 * 缺 updated 的条目 lastmod 会退化为 git 提交时间，与内容编辑日脱节，故告警。
 */
for (const g of publishedGuides) {
  if (!g.data.updated) {
    warn(g.file, `指南 ${g.id} 缺少 updated 字段（lastmod 将退化为 git 提交时间）`);
  }
}

/* ---------- 3. 其它集合的引用完整性 ---------- */

for (const a of publishedApplications) {
  for (const r of a.data.recommended ?? []) {
    checkRelationRef(a.file, 'recommended', r, index.models, allIndex.models);
  }
}

for (const c of publishedCases) {
  for (const r of c.data.config ?? []) {
    checkRelationRef(c.file, 'config', r, index.models, allIndex.models);
  }
}

for (const d of published(downloads)) {
  if (d.data.model) checkRelationRef(d.file, 'model', d.data.model, index.models, allIndex.models);
  if (d.data.file && !fs.existsSync(path.join(PUBLIC_DIR, d.data.file))) {
    softFail(d.file, `file ${d.data.file} 在 public/ 下不存在`);
  }
}

// Markdown 集合的 reference 同样必须校验
for (const g of publishedGuides) {
  for (const r of g.data.relatedModels ?? []) {
    checkRelationRef(g.file, 'relatedModels', r, index.models, allIndex.models);
  }
  for (const r of g.data.relatedApplications ?? []) {
    checkRelationRef(g.file, 'relatedApplications', r, index.applications, allIndex.applications);
  }
}

for (const f of publishedFaqs) {
  for (const r of f.data.relatedModels ?? []) {
    checkRelationRef(f.file, 'relatedModels', r, index.models, allIndex.models);
  }
  for (const r of f.data.relatedFaqs ?? []) {
    checkRelationRef(f.file, 'relatedFaqs', r, index.faqs, allIndex.faqs);
    if (bareSlug(r) === f.slug) fail(f.file, 'relatedFaqs 指向自身');
  }
}

/*
 * 孤儿内容报告（B4 先告警）：只针对「应用方向」——它是唯一有真实关系入链渠道的实体
 * （guides.relatedApplications），且靠内容图谱串联。未被任何指南引用的应用方向先告警，
 * 由编辑确认补内链 / 设草稿 / 删除；不直接构建失败。
 *
 * 其余集合不纳入，避免误报：
 * - models：品类页 / 应用 / 案例已是主入口，且被 recommended / config 大量引用；
 * - cases：schema 无任何字段指向案例，永远无入链，属结构事实而非内容缺陷；
 * - guides / faqs：独立成篇的知识内容，靠资源列表页发现；zh 版本是同一内容单元的语言版本，
 *   若按关系入链判定会整片误报。
 */
const inbound = new Set();
const markInbound = (ids, set) => {
  for (const id of ids ?? []) if (set.has(id)) inbound.add(id);
};
for (const m of publishedModels) markInbound(m.data.replacement, index.models);
for (const a of publishedApplications) markInbound(a.data.recommended, index.models);
for (const c of publishedCases) markInbound(c.data.config, index.models);
for (const d of published(downloads)) markInbound([d.data.model], index.models);
for (const g of publishedGuides) {
  markInbound(g.data.relatedModels, index.models);
  markInbound(g.data.relatedApplications, index.applications);
}
for (const f of publishedFaqs) {
  markInbound(f.data.relatedModels, index.models);
  markInbound(f.data.relatedFaqs, index.faqs);
}
for (const entry of publishedApplications) {
  if (!inbound.has(entry.id)) {
    warn(entry.file, `孤儿内容：applications/${entry.id} 没有被任何指南的 relatedApplications 引用（请确认是否需要补内链 / 设草稿 / 删除）`);
  }
}

/* ---------- 4. 品类对比表的列必须被每个型号覆盖 ---------- */

for (const cat of publishedCategories) {
  const columns = cat.data.comparisonParams ?? [];
  // 对比列必须是行业配置已登记的参数 ID，不能只靠某个型号 specs 里"看起来有"。
  for (const column of columns) {
    if (!specIdSet.has(column)) {
      fail(cat.file, `对比表列 ${column} 未在行业配置 schema.model.specs 中登记（品类：${cat.id}）`);
    }
  }
  const inCategory = publishedModels.filter((m) => m.data.category === cat.id);

  if (inCategory.length === 0) {
    warn(cat.file, '该品类下没有任何型号，品类页的对比表会是空的');
    continue;
  }

  // comparisonParams 是稳定参数 ID（语言中性），按 specs.id 检查。
  for (const m of inCategory) {
    const ids = new Set(m.data.specs.map((s) => s.id));
    const missing = columns.filter((c) => !ids.has(c));
    if (missing.length > 0) {
      fail(m.file, `对比表列 ${missing.join(', ')} 在 specs 中缺少对应参数 id（品类：${cat.id}）`);
    }
  }
}

/* ---------- 5. 集合为空时的提示 ---------- */

for (const [name, list] of Object.entries({
  applications: publishedApplications,
  cases: publishedCases,
  guides: publishedGuides,
  faqs: publishedFaqs,
  downloads: published(downloads),
})) {
  if (list.length === 0) {
    warn(`${CONTENT_LABEL}/data/${name}`, '没有已发布内容。Astro 构建时会提示该集合不存在，属预期状态');
  }
}

/* ---------- 6. 图片：裸 <img> 的必填属性 ---------- */

/**
 * 图片标准见 docs/开发框架设计.md §7.5：
 *   · 图片是运营资产，放 `public/images/…`，构建只做原样复制；
 *   · 裸 `<img>` 必须带 width/height/alt/loading —— 不做构建期处理，就更依赖这几个属性。
 * 路径存在性已在上面「图片存在性」一节判错，这里不重复检查。
 */
/** 递归收集 src 下的 .astro 文件 */
function astroFiles(dir, acc = []) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) astroFiles(full, acc);
    else if (item.name.endsWith('.astro')) acc.push(full);
  }
  return acc;
}

/**
 * 把注释替换为等长空白，再做扫描。
 *
 * 否则「注释里提到 <img>」会被当成真的标签（第一版就误报了）。
 * 等长替换是为了让报错行号仍然准确。行注释只处理独占一行的 `//`，
 * 避免把 `https://` 这类字符串误伤。
 */
function maskComments(source) {
  const blank = (text) => text.replace(/[^\n]/g, ' ');
  return source
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/^[ \t]*\/\/[^\n]*/gm, blank);
}

for (const full of astroFiles(path.join(ROOT, 'src'))) {
  const rel = path.relative(ROOT, full).replace(/\\/g, '/');
  const source = maskComments(fs.readFileSync(full, 'utf8'));

  for (const match of source.matchAll(/<img\b[^>]*>/g)) {
    const tag = match[0];
    const line = source.slice(0, match.index).split('\n').length;
    const missing = ['width', 'height', 'alt', 'loading'].filter(
      (attr) => !new RegExp(`\\b${attr}\\s*=`).test(tag)
    );
    if (missing.length > 0) {
      fail(
        `${rel}:${line}`,
        `<img> 缺少 ${missing.join(', ')}（规范见 docs/开发框架设计.md §7.5）`
      );
    }
    const altMatch = tag.match(/\balt\s*=\s*["']([^"']*)["']/);
    if (altMatch && altMatch[1].trim() === '' && !/\baria-hidden\s*=/.test(tag)) {
      fail(`${rel}:${line}`, '<img> 的 alt 为空；装饰图请显式加 aria-hidden="true"');
    }
  }
}

/* ---------- 维度参数盘点（软告警） ---------- */
// 维度按 dim.id 匹配 specs.id（keyAliases 只是兜底）；维度 id 若不在任何型号 specs 中，
// 该维度会静默失活，故默认告警，REQUIRE_REAL_CONTENT=1 升级为错误（与关键词分工共用 softFail）。
const modelSpecIds = new Set(
  publishedModels.flatMap((m) => (m.data.specs ?? []).map((s) => s.id))
);
for (const dim of INDUSTRY.conditions.dimensions) {
  if (!modelSpecIds.has(dim.id)) {
    softFail(CONFIG_LABEL, `维度 ${dim.id} 的 id 未出现在任何型号 specs 中（维度会静默失活）`);
  }
}

/* ---------- 页面可见 h1：中文主标题不带品牌/英文前缀（软校验） ---------- */
// 中文 h1 受 max-width:16ch 约束，衬线字体下英文/品牌前缀会把中文挤断
// （「Beauty 产 / 品选型」）。品牌名走 hero 的独立眉标 SITE.name，不进 h1。
// 各 app 的 HomeBody 已固化该结构；这里做字面兜底，防止内容里又把前缀写回来。
// 默认告警，REQUIRE_REAL_CONTENT=1 升级为错误（与 SEO 文本校验一致）。
{
  const dictPath = path.join(CTX.contentDir, 'dict', 'domain.json');
  if (fs.existsSync(dictPath)) {
    const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));
    for (const locale of LOCALES) {
      if (locale === DEFAULT_LOCALE) continue; // 默认语言（英文）本就是拉丁字母开头
      const h1 = dict[locale]?.home?.h1;
      if (typeof h1 === 'string' && /^[A-Za-z]/.test(h1.trim())) {
        softFail(
          `${CONTENT_LABEL}/dict/domain.json`,
          `${LOCALE_LABELS[locale] ?? locale} 的 home.h1「${h1}」以拉丁字母开头：品牌/英文前缀会挤断中文标题，应把品牌名移到 hero eyebrow（SITE.name），h1 只留纯中文`
        );
      }
    }
  }
}

/* ---------- 关键词分工（软校验） ---------- */
// 页面负责/禁用的词来自行业配置。中英分词差异大，默认只告警；
// REQUIRE_REAL_CONTENT=1 的发布闸门升级为错误。语义判断交给 seo-copy 技能。
// owns 词必须在全站任一页的 SEO 文案（各语言 title+description）里字面出现，
// 否则只是没人用的失效声明；含 ?/& 的查询串词（如 ?dimension=）由筛选交互
// 承接、不进 SEO 文案，跳过。
const pageSeoTexts = Object.values(PAGES).flatMap((def) =>
  Object.values(def.seo ?? {}).map((seo) => `${seo.title} ${seo.description}`.toLowerCase())
);

for (const [pageId, rule] of Object.entries(INDUSTRY.seo.keywordOwnership)) {
  const def = PAGES[pageId];
  if (!def) continue;

  for (const token of rule.owns ?? []) {
    if (token.includes('?') || token.includes('&')) continue;
    if (pageSeoTexts.some((text) => text.includes(token.toLowerCase()))) continue;
    softFail(
      CONFIG_LABEL,
      `页面 ${pageId} 声明的 owns 词「${token}」未在任何页 SEO 文案中出现（配置可能已失效）`
    );
  }

  for (const locale of LOCALES) {
    const seo = def.seo?.[locale];
    if (!seo) continue;
    const text = `${seo.title} ${seo.description}`.toLowerCase();
    for (const token of rule.forbidden ?? []) {
      if (!text.includes(token.toLowerCase())) continue;
      softFail(
        `${PAGES_LABEL}/${pageId}.json`,
        `页面 ${pageId}[${locale}] 出现越界词「${token}」（归其他页面负责）`
      );
    }
  }
}

/* ---------- 已发布页面正文占位词（X03） ---------- */
// 仅扫 draft !== true 的页面正文；草稿（如待法务定稿的 privacy.json）允许 TODO。
// 与 SEO 占位词检查共用 hasPlaceholder 与 softFail（严格模式升级为错误）。
const PAGES_DIR = path.join(CTX.contentDir, 'pages');
function collectTexts(node, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) for (const item of node) collectTexts(item, out);
  else if (node && typeof node === 'object') for (const value of Object.values(node)) collectTexts(value, out);
  return out;
}
if (fs.existsSync(PAGES_DIR)) {
  for (const file of fs.readdirSync(PAGES_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(PAGES_DIR, file), 'utf8'));
    if (data.draft === true) continue;
    if (collectTexts(data.content ?? {}).some((text) => hasPlaceholder(text))) {
      softFail(`${PAGES_LABEL}/${file}`, '已发布页面正文含占位词（TODO / TBD / 待补等），须替换后再发布');
    }
  }
}

/* ---------- 输出 ---------- */

/**
 * 按「目录（≈ app / 集合 / 条目组）」归组输出，便于发布前定位到具体文件与语言块。
 * 保留分节标题 `${label}（N）` 与文件名原文——validate-config.test.ts 的 section()
 * 依赖分节标题截取，断言依赖文件名/消息包含，两者都不变。
 */
const print = (items, label) => {
  if (items.length === 0) return;
  console.log(`\n${label}（${items.length}）`);
  const groups = new Map();
  for (const { file, msg } of items) {
    const normalized = String(file).replace(/\\/g, '/');
    const slash = normalized.lastIndexOf('/');
    const dir = slash === -1 ? '' : normalized.slice(0, slash + 1);
    const name = slash === -1 ? normalized : normalized.slice(slash + 1);
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push({ name, msg });
  }
  for (const [dir, entries] of groups) {
    if (dir) console.log(`  ${dir}`);
    for (const { name, msg } of entries) console.log(`    ${name}\n      ${msg}`);
  }
};

const summary = [
  `品类 ${categories.length}（含译文 ${publishedCategories.filter((c) => Object.keys(c.data.locales ?? {}).length > 0).length}）`,
  `型号 ${models.length}（含译文 ${publishedModels.filter((m) => Object.keys(m.data.locales ?? {}).length > 0).length}）`,
  `应用 ${applications.length}`,
  `案例 ${cases.length}`,
  `指南 ${guides.length}`,
  `问答 ${faqs.length}`,
  `资料 ${downloads.length}`,
  `关于页 ${about.length}`,
  `页面 ${Object.keys(PAGES).length}`,
].join(' · ');

console.log(`[校验] ${summary}`);

print(warnings, '警告');
print(errors, '错误');

if (errors.length > 0) {
  console.error(`\n[校验] 未通过：${errors.length} 项错误，构建已中止。`);
  // 不用 process.exit()：Linux 下 stdout 是异步 pipe，强退会截断尚未 flush 的诊断输出
  // （管道/CI 环境曾因此丢失错误段，使依赖输出的测试误判）。exitCode 让进程自然退出、缓冲写尽。
  process.exitCode = 1;
} else {
  console.log('\n[校验] 通过。');
}
