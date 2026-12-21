import { getEntry } from 'astro:content';

/**
 * 关于页内容查询。单例条目，页面不得直接调用 getEntry。
 *
 * 关于页三段卡片（t/d/href + 响应指标）是可配置内容，运营改 JSON 即可；
 * 缺条目或草稿是装配错误，直接中断构建——静默回落会让页面显示空正文。
 */
export async function getAbout() {
  const entry = await getEntry('about', 'about');
  if (!entry || entry.data.draft) {
    throw new Error('[about] 缺少已发布的 about 条目（content/data/about/about.json）');
  }
  return entry;
}
