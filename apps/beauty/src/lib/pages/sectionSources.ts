/**
 * 栏目页列表装配（框架固定）。
 *
 * 「路径 → 集合 / 显示字段 / 指标」由行业配置的 sections 声明，这里只负责读取与排版。
 * 新增栏目 = 在条目里加页面 + 在行业配置里登记一段映射，static.ts 一行不用改。
 */
import { detailPath } from '../../data/routes';
import { pageDef, type PageId } from '../../data/pages';
import { organizationFor } from '../../data/organization';
import { localizePath, bareSlug, type Locale } from '@astro-framework/core';
import { t } from '../../i18n/ui';
import type { SectionSource } from '@astro-framework/core';
import { getAllApplications } from '../content/applications';
import { getAllCases } from '../content/cases';
import { getAllGuides } from '../content/guides';
import { getAllFaqs } from '../content/faqs';
import { getAllDownloads } from '../content/downloads';
import { getAbout } from '../content/about';
import { applicationView, caseView, downloadView, aboutView } from '../content/localize';
import { getPath } from '../utils/getPath';

type AnyEntry = { id: string; data: Record<string, any> };

/** 有译文视图的集合用 view 取值；guides/faqs 按目录分文件，data 本身已是对应语言 */
function viewOf(collection: string, entry: AnyEntry, locale: Locale): Record<string, any> {
  switch (collection) {
    case 'applications': return applicationView(entry as Parameters<typeof applicationView>[0], locale);
    case 'cases': return caseView(entry as Parameters<typeof caseView>[0], locale);
    // downloadView 只本地化 title；version / docType 等字段仍在 entry.data，必须合并
    case 'downloads': return { ...entry.data, ...downloadView(entry as Parameters<typeof downloadView>[0], locale) };
    // about 伪条目在 readCollection 里已用 aboutView 本地化，直接返回即可
    case 'about': return entry.data;
    default: return entry.data;
  }
}

/**
 * 取值单一口径：视图优先，视图里没有的字段回落到原始 data。
 *
 * 语言无关的字段（image / recommended / config 等）本来就不在 applicationView /
 * caseView 里，直接写 view[field] 会恒为 undefined——指标归零、卡片丢图都源于此。
 */
function fieldValueOf(view: Record<string, any>, data: Record<string, any>, field: string): unknown {
  return view[field] !== undefined ? view[field] : data[field];
}

/**
 * 枚举字段 → 字典标签表。
 * 未登记的字段按自由文本原样输出（如 applications.condition、cases.background）。
 */
const LABEL_TABLES = {
  docType: 'docTypeLabels',
  cluster: 'clusterLabels',
} as const;

/** 列表项文案：枚举字段走字典翻译，其余原样输出；缺译文时回退原值，不静默丢标签 */
function labelValue(field: string | undefined, raw: unknown, dict: ReturnType<typeof t>): string | undefined {
  if (!field) return undefined;
  const value = raw === undefined || raw === null ? '' : String(raw);
  if (!value) return undefined;
  const table = LABEL_TABLES[field as keyof typeof LABEL_TABLES];
  if (!table) return value;
  return (dict.section[table] as Record<string, string>)[value] ?? value;
}

async function readCollection(collection: string, locale: Locale): Promise<AnyEntry[]> {
  switch (collection) {
    case 'applications': return (await getAllApplications()).map((e) => ({ id: e.id, data: e.data as Record<string, any> }));
    case 'cases': return (await getAllCases()).map((e) => ({ id: e.id, data: e.data as Record<string, any> }));
    case 'guides': return (await getAllGuides(locale)).map((e) => ({ id: e.id, data: e.data as Record<string, any> }));
    case 'faqs': return (await getAllFaqs(locale)).map((e) => ({ id: e.id, data: e.data as Record<string, any> }));
    case 'downloads': return (await getAllDownloads()).map((e) => ({ id: e.id, data: e.data as Record<string, any> }));
    case 'about': {
      // about 是单例：把 sections 数组展开成伪条目，让列表装配走同一条通用路径
      const about = aboutView(await getAbout(), locale) as unknown as Record<string, any>;
      const sections = (about.sections ?? []) as {
        t: string; d: string; hrefPage: string; image?: string;
      }[];
      return sections.map((s, i) => {
        const target = pageDef(s.hrefPage as PageId);
        if (!target) throw new Error(`[sectionSources] about 卡片引用了未登记的页面：${s.hrefPage}`);
        return {
          id: String(i),
          data: {
            ...s,
            // 站内路径由 pageId 派生，不写死在内容 JSON 里
            hrefPath: target.path,
            responseValue: about.responseValue,
            responseLabel: about.responseLabel,
          },
        };
      });
    }
    default: throw new Error(`[sectionSources] 未登记的集合：${collection}`);
  }
}

function hrefFor(entry: AnyEntry, src: SectionSource, locale: Locale): string {
  if (src.href.kind === 'file') return String(entry.data.file ?? '');
  if (src.href.kind === 'path') {
    return localizePath(locale, String(entry.data[src.fields.href ?? 'href'] ?? ''));
  }
  const Maker = detailPath[src.href.detailPath as keyof typeof detailPath];
  return localizePath(locale, Maker(bareSlug(entry.id)));
}

function metricValue(
  metric: SectionSource['metrics'][number],
  list: AnyEntry[],
  collection: string,
  locale: Locale,
  about: Record<string, any> | null
): string {
  const v = metric.value;
  switch (v.kind) {
    case 'count': return String(list.length);
    case 'unique': {
      const values = list.flatMap((e) => {
        const raw = fieldValueOf(viewOf(collection, e, locale), e.data, v.field ?? '');
        const arr = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
        return arr.map((x) => (typeof x === 'string' ? x : (x as { id?: string } | null)?.id)).filter(Boolean);
      });
      return String(new Set(values).size);
    }
    case 'orgCerts': return organizationFor(locale).certifications.join(' / ');
    case 'aboutResponse': return String(about?.responseValue ?? '');
    case 'literal': return v.literal ?? '';
    default: return '';
  }
}

interface SectionLoadResult {
  items: { title: string; meta?: string; href: string; badge?: string; image?: string }[];
  metrics: { value: string; label: string }[];
}

/** 按行业配置读取一个栏目页的列表项与页头指标 */
export async function loadSectionItems(
  src: SectionSource,
  locale: Locale,
  heading: string
): Promise<SectionLoadResult> {
  const dict = t(locale);
  let list = await readCollection(src.collection, locale);
  if (src.filter) {
    list = list.filter((e) => String(e.data[src.filter!.field]) === src.filter!.equals);
  }
  const about = src.collection === 'about' ? (list[0]?.data ?? null) : null;

  const items = list.map((e) => {
    const view = viewOf(src.collection, e, locale);
    return {
      title: String(fieldValueOf(view, e.data, src.fields.title) ?? ''),
      meta: labelValue(src.fields.meta, fieldValueOf(view, e.data, src.fields.meta ?? ''), dict),
      href: hrefFor(e, src, locale),
      badge: labelValue(src.fields.badge, fieldValueOf(view, e.data, src.fields.badge ?? ''), dict),
      image: src.fields.image
        ? (fieldValueOf(view, e.data, src.fields.image) as string | undefined)
        : undefined,
    };
  });

  // fields.* 是自由字符串：拼错只会让整列卡片变空白，而构建照样通过。
  // 有数据却一条标题都取不到，就是配置写错了，当场失败比上线后空列表便宜。
  if (items.length > 0 && items.every((it) => it.title.trim() === '')) {
    throw new Error(
      `[sectionSources] 集合 ${src.collection} 的 fields.title「${src.fields.title}」没有取到任何标题，请核对行业配置`
    );
  }

  return {
    items,
    metrics: src.metrics.map((m) => ({
      value: metricValue(m, list, src.collection, locale, about),
      label: m.label.kind === 'heading' ? heading : metricLabel(m.label.key ?? '', dict),
    })),
  };
}

/**
 * 指标标签的字典键。配置引用了不存在的键时（如 about.responseLabel 未在
 * domain.json 补上）原来会静默渲染空标签，页面上只剩一个裸数字。
 */
function metricLabel(key: string, dict: ReturnType<typeof t>): string {
  const value = String(getPath(dict, key) ?? '');
  if (value === '') {
    throw new Error(`[sectionSources] 指标标签引用了不存在的字典键「${key}」，请在 content/dict/domain.json 补齐`);
  }
  return value;
}
