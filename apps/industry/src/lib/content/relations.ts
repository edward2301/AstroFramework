import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';

/**
 * 关联解析。
 *
 * 正向关联（型号声明了哪些替代型号、推荐哪些案例）由型号自身的 reference 字段表达，
 * 在 models.ts 取详情时一并解析。反向关联（某型号被哪些应用推荐、被哪些案例使用）
 * 没有字段可依，只能反查 —— 集中在此，避免各页面自己写一遍过滤逻辑。
 *
 * 性能：构建期每个型号页都会查询一次反向关联。这里在加载时**一次遍历**建立
 * `Map<modelId, BacklinkIndex>` 反向索引，查询为 O(1)；
 * 若每次查询都全量 filter，复杂度是 O(页面数 × 集合大小)，集合变大后构建时间线性恶化。
 */

type BacklinkIndex = {
  applications: CollectionEntry<'applications'>[];
  cases: CollectionEntry<'cases'>[];
};

/** 详情页相关区原始数据：按一组型号反查出的所有关联条目 */
export type DetailRelated = {
  applications: CollectionEntry<'applications'>[];
  cases: CollectionEntry<'cases'>[];
  guides: CollectionEntry<'guides'>[];
  downloads: CollectionEntry<'downloads'>[];
};

const EMPTY_RELATED: DetailRelated = {
  applications: [],
  cases: [],
  guides: [],
  downloads: [],
};

type ReverseIndex = {
  byModel: Map<string, BacklinkIndex>;
  /** 指南按 relatedApplications 索引：应用 id → 指南列表 */
  guidesByApplication: Map<string, CollectionEntry<'guides'>[]>;
  /** 资料按 model 索引：型号 id → 资料列表 */
  downloadsByModel: Map<string, CollectionEntry<'downloads'>[]>;
};

let indexPromise: Promise<ReverseIndex> | null = null;

function loadIndex(): Promise<ReverseIndex> {
  const load = async (): Promise<ReverseIndex> => {
    const [applications, cases, guides, downloads] = await Promise.all([
      getCollection('applications', ({ data }) => !data.draft),
      getCollection('cases', ({ data }) => !data.draft),
      getCollection('guides', ({ data }) => !data.draft),
      getCollection('downloads', ({ data }) => !data.draft),
    ]);

    const byModel: ReverseIndex['byModel'] = new Map();
    const bucket = (modelId: string): BacklinkIndex => {
      let b = byModel.get(modelId);
      if (!b) {
        b = { applications: [], cases: [] };
        byModel.set(modelId, b);
      }
      return b;
    };

    for (const a of applications) {
      for (const r of a.data.recommended) bucket(r.id).applications.push(a);
    }
    for (const c of cases) {
      for (const r of c.data.config) bucket(r.id).cases.push(c);
    }

    const guidesByApplication: ReverseIndex['guidesByApplication'] = new Map();
    for (const g of guides) {
      for (const r of g.data.relatedApplications) {
        const list = guidesByApplication.get(r.id) ?? [];
        list.push(g);
        guidesByApplication.set(r.id, list);
      }
    }

    const downloadsByModel: ReverseIndex['downloadsByModel'] = new Map();
    for (const d of downloads) {
      if (!d.data.model) continue;
      const list = downloadsByModel.get(d.data.model.id) ?? [];
      list.push(d);
      downloadsByModel.set(d.data.model.id, list);
    }

    return { byModel, guidesByApplication, downloadsByModel };
  };

  // 生产构建整个进程共用一次加载；开发模式禁用缓存，避免新增内容后看不到更新
  if (!import.meta.env.PROD) return load();

  indexPromise ??= load();
  return indexPromise;
}

/** 某型号被哪些应用方向推荐、被哪些案例使用 */
export async function getModelBacklinks(modelId: string): Promise<BacklinkIndex> {
  const index = await loadIndex();
  return index.byModel.get(modelId) ?? { applications: [], cases: [] };
}

/**
 * 详情页相关区数据：按一组型号 id 反查关联的应用、案例、资料，
 * 并沿这些应用反查指南。按 id 去重，结果按各自集合的自然顺序。
 * 只做数据装配，不含本地化与渲染。
 */
export async function getDetailRelated(modelIds: string[]): Promise<DetailRelated> {
  if (modelIds.length === 0) return EMPTY_RELATED;
  const index = await loadIndex();

  const applications = new Map<string, CollectionEntry<'applications'>>();
  const cases = new Map<string, CollectionEntry<'cases'>>();
  const downloads = new Map<string, CollectionEntry<'downloads'>>();

  for (const id of modelIds) {
    const b = index.byModel.get(id);
    if (b) {
      for (const a of b.applications) applications.set(a.id, a);
      for (const c of b.cases) cases.set(c.id, c);
    }
    for (const d of index.downloadsByModel.get(id) ?? []) downloads.set(d.id, d);
  }

  const guides = new Map<string, CollectionEntry<'guides'>>();
  for (const appId of applications.keys()) {
    for (const g of index.guidesByApplication.get(appId) ?? []) guides.set(g.id, g);
  }

  return {
    applications: [...applications.values()],
    cases: [...cases.values()],
    guides: [...guides.values()],
    downloads: [...downloads.values()],
  };
}
