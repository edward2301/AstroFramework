import { getCollection } from 'astro:content';

/** 资料查询。 */

export async function getAllDownloads() {
  const all = await getCollection('downloads', ({ data }) => !data.draft);
  return all.sort((a, b) => b.data.updated.valueOf() - a.data.updated.valueOf());
}
