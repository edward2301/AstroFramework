/**
 * 内容页载荷装配入口（分发器）。
 *
 * 只负责**由内容集合产出的详情页**（品类 / 型号 / 应用 / 案例 / 指南 / 问答）的分发：
 * 静态页委托 `static.ts`，详情页按 kind 分发到 catalog-assembly / editorial-assembly。
 * 各家族只装配数据（取数、面包屑、结构化数据、body props），不做渲染——渲染由各 *Body 组件承担。
 *
 * 路由文件按版式拆分（`src/pages/<版式>/` + `[lang]/` 镜像），路径清单由
 * `lib/pages/routes.ts` 提供；每个页面文件把 props 交给 `loadPage`。语言维度由 `LOCALES` 驱动。
 *
 * 共享类型与辅助函数在 `page-assembly-shared.ts`，本文件 re-export 以保持外部 import 路径不变。
 */
import { loadStaticPage } from './static';
import { pageDef } from '../../data/pages';
import type { PageInput, RenderedPage } from './page-assembly-shared';
import { assembleCategory, assembleModel } from './catalog-assembly';
import {
  assembleApplication,
  assembleCaseStudy,
  assembleGuide,
  assembleFaqDetail,
} from './editorial-assembly';

// 外部（路由 / 组件 / static）从 render 导入这些符号，路径保持不变
export * from './page-assembly-shared';

export async function loadPage(input: PageInput): Promise<RenderedPage> {
  // 静态页：路径、SEO 与正文都在条目里，按版式装配即可
  if (input.kind === 'static') {
    return loadStaticPage(pageDef(input.pageId), input.locale, input.pageId);
  }

  const { locale } = input;
  switch (input.kind) {
    case 'category':
      return assembleCategory(input.categoryId!, locale);
    case 'model':
      return assembleModel(input.modelId!, locale);
    case 'application':
      return assembleApplication(input.entryId!, locale);
    case 'caseStudy':
      return assembleCaseStudy(input.entryId!, locale);
    case 'guide':
      return assembleGuide(input.entryId!, locale);
    case 'faqDetail':
      return assembleFaqDetail(input.entryId!, locale);
    default:
      // TS 已穷尽 kind 联合；此分支是运行时防线
      throw new Error(`[render] 未处理的 PageInput kind：${String((input as { kind?: string }).kind)}`);
  }
}
