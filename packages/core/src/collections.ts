/**
 * 内容集合与路由段的框架级字符串常量。
 *
 * 这里只收口「名字」，不把集合做成可插拔——集合集、页面契约、校验脚本都按这 8 个名字
 * 工作；新增集合属框架变更，见 .codebuddy/rules/architecture.md。
 */
export const CONTENT_COLLECTIONS = [
  'models', 'categories', 'applications', 'cases', 'guides', 'faqs', 'downloads', 'about',
] as const;

/** sections[].collection 允许的子集（不含 models/categories：它们由专用版式消费） */
export const SECTION_COLLECTIONS = [
  'applications', 'cases', 'guides', 'faqs', 'downloads', 'about',
] as const;

/** 型号详情 URL 段；与 vertical.json 的 migrations[0].segment 必须一致 */
export const MODEL_SEGMENT = 'products';
