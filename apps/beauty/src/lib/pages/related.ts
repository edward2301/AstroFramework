/**
 * 详情页「相关入口」分组。
 *
 * 四个详情页（应用 / 案例 / 指南 / 问答）底部用的是同一组关系，标题必须与内容一一对应：
 * 指南列表不能挂「主题」标签，下载列表不能挂「文档类型」标签。
 * 装配只在这里做一份，避免四个 Body 各写一遍再各自写错。
 */
import type { Locale } from '@astro-framework/core';
import { t } from '../../i18n/ui';
import type { DetailRelatedLinks } from './render';

export type RelatedGroup = {
  title: string;
  items: { label: string; href: string }[];
};

/** 固定顺序：应用 → 案例 → 指南 → 资料；空组不渲染 */
export function relatedGroups(links: DetailRelatedLinks, locale: Locale): RelatedGroup[] {
  const dict = t(locale);
  return [
    { title: dict.model.applications, items: links.applications },
    { title: dict.model.relatedCases, items: links.cases },
    { title: dict.section.guides, items: links.guides },
    { title: dict.section.downloads, items: links.downloads },
  ].filter((group) => group.items.length > 0);
}
