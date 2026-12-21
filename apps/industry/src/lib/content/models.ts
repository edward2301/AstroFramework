import { getCollection, getEntry, getEntries } from 'astro:content';
import { DISCONTINUED, type ModelStatus } from '../../data/industry.config.ts';

/**
 * 型号查询。
 * 关联对象在此一并解析，页面直接使用。
 */

/** 在售判定：停产值取自行业配置，换枚举后此处无需改代码 */
const isSellable = (status: ModelStatus) => status !== DISCONTINUED;

/** 某品类下的型号；默认排除停产 */
export async function getModelsByCategory(
  categoryId: string,
  includeDiscontinued = false
) {
  const list = await getCollection(
    'models',
    ({ data }) =>
      !data.draft &&
      data.category.id === categoryId &&
      (includeDiscontinued || isSellable(data.status))
  );
  return list.sort((a, b) => a.data.code.localeCompare(b.data.code));
}

/**
 * 全部型号。
 *
 * 默认只返回在售型号，用于列表与首页精选。
 * 路由生成必须传 true —— 停产型号页要保留：型号词仍有搜索量，
 * 直接不生成页面等于把这部分访问丢掉，而页面本身是承接它的唯一落点。
 */
export async function getAllModels(includeDiscontinued = false) {
  const list = await getCollection(
    'models',
    ({ data }) => !data.draft && (includeDiscontinued || isSellable(data.status))
  );
  return list.sort((a, b) => a.data.code.localeCompare(b.data.code));
}

/**
 * 目录统计口径：含停产型号，全站凡「目录内型号总数」都经此函数，
 * 避免首页/产品页/关于页各用不同口径报出不同的数。
 */
export async function getCatalogModels() {
  return getAllModels(true);
}

/**
 * 单个型号，含已解析的替代型号。
 *
 * 应用方向与客户案例不在型号上重复维护，统一由 applications.recommended / cases.config
 * 单向声明，型号页经 lib/content/relations.ts 的反查取得（见 getModelBacklinks）。
 */
export async function getModelDetail(id: string) {
  const entry = await getEntry('models', id);
  if (!entry || entry.data.draft) return null;

  const replacements = entry.data.replacement.length
    ? await getEntries(entry.data.replacement)
    : [];

  // 被引用的条目可能是草稿，草稿不应出现在已发布页面上
  const published = <T extends { data: { draft: boolean } }>(list: T[]) =>
    list.filter((item) => !item.data.draft);

  return {
    ...entry,
    replacements: published(replacements),
  };
}
