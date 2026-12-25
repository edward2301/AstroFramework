/**
 * 静态页装配（公共层）。
 *
 * 输入是一条页面条目（content/pages/*.json），输出渲染载荷。
 * 这里按 **版式** 分支，不按页面分支 —— 新增一个两段式栏目页只是新增一条条目，
 * 本文件一行都不用改；只有新增一种版式时才需要动这里。
 *
 * 版式分两类：
 *   · 数据版式（home / products）：要读内容集合
 *   · 文案版式（section / quote / notFound）：数据来自条目本身或组织数据
 */
import { buildMeta } from '../seo/meta';
import { breadcrumbSchema, collectionSchema } from '../seo/schema';
import { crumb, homeCrumb, productsCrumbs } from '../seo/breadcrumb';
import { crumbLabel, pageSeo, type PageDef, type PageId } from '../../data/pages';
import { detailPath } from '../../data/routes';
import { getAllCategories } from '../content/categories';
import { getAllModels, getCatalogModels } from '../content/models';
import { getAbout } from '../content/about';
import { getConditionCards, getConditionIndex, conditionHref } from '../content/conditions';
import { CONDITIONS } from '../../data/conditions';
import { categoryView, modelView, aboutView } from '../content/localize';
import { organizationFor } from '../../data/organization';
import { t } from '../../i18n/ui';
import { localizePath, type Locale } from '@astro-framework/core';
import { getPath } from '../utils/getPath';
import { INDUSTRY } from '../../data/industry.config';
import type { SectionSource } from '@astro-framework/core';
import { loadSectionItems } from './sectionSources';
import { projectSpecs } from './page-helpers';
import type { RenderedPage } from './page-types';

/**
 * @param pageId 页面 id（用于 SEO 取词与出错定位），与内容页的 `model:xx:en` 同风格
 */
export async function loadStaticPage(
  def: PageDef,
  locale: Locale,
  pageId: PageId
): Promise<RenderedPage> {
  const seo = pageSeo(pageId, locale);
  const meta = buildMeta(seo.title, seo.description, `${pageId}:${locale}`);
  const path = def.path;

  switch (def.layout) {
    case 'home': {
      const [categories, catalogModels, conditionData] = await Promise.all([
        getAllCategories(),
        getCatalogModels(),
        getConditionCards(),
      ]);
      // 导语声明的是「目录内型号总数」：按目录口径统计（含停产），与 /products/ 计数同源
      const dict = t(locale);

      const categoryCards = categories.map((c) => {
        const v = categoryView(c, locale);
        return { id: c.id, name: v.name, intro: v.intro, image: c.data.image };
      });

      /** 维度卡：维度名 + 说明 + 覆盖型号数 + 档位数；入口指向 /products/?dimension= */
      const conditionCards = INDUSTRY.features.conditions
        ? conditionData.map((c) => ({
            ...c,
            href: conditionHref(locale, c.id),
            name: String(getPath(dict, c.labelKey) ?? ''),
            summary: dict.conditions.summary[c.id],
          }))
        : [];

      return {
        locale,
        path,
        ...meta,
        image: '/og-home.webp',
        schemas: [
          collectionSchema({
            locale,
            name: meta.title,
            description: meta.description,
            path,
            // 维度卡 href 带 query、不是独立可索引页；ItemList 改列品类真实路径
            items: categoryCards.map((c) => ({
              name: c.name,
              path: detailPath.category(c.id),
            })),
          }),
        ],
        body: 'home',
        bodyProps: {
          locale,
          categories: categoryCards,
          conditions: conditionCards,
          totalModels: catalogModels.length,
        },
      };
    }

    case 'products': {
      const [categories, models, conditionIndex] = await Promise.all([
        getAllCategories(),
        getCatalogModels(),
        getConditionIndex(),
      ]);
      const dict = t(locale);
      // 含停产型号：目录页要保留入口，停产状态在表格里标注

      /** 维度筛选条：稳定桶顺序来自 taxonomy，文案来自 ui.ts */
      const dimensions = INDUSTRY.features.conditions
        ? CONDITIONS.map((d) => ({
            id: d.id,
            name: dict.conditions.dimensions[d.id],
            values: d.values.map((v) => ({ id: v, label: dict.conditions.values[v] })),
          }))
        : [];

      /** 桶 id → 本地化档位名：供型号搜索索引使用（用户会按「IP65」等档位名搜） */
      const conditionLabelById = new Map(
        dimensions.flatMap((d) => d.values.map((v) => [v.id, v.label] as const))
      );

      const countByCategory = new Map<string, number>();
      for (const m of models) {
        const key = m.data.category.id;
        countByCategory.set(key, (countByCategory.get(key) ?? 0) + 1);
      }

      const crumbs = productsCrumbs(locale);

      const categoryCards = categories.map((c) => {
        const v = categoryView(c, locale);
        return {
          id: c.id,
          name: v.name,
          intro: v.intro,
          modelCount: countByCategory.get(c.id) ?? 0,
          image: c.data.image,
        };
      });

      // 全型号目录：参数键在不同品类间不一致，表格用统一的 keyParams 单元格
      const categoryNames = new Map(categories.map((c) => [c.id, categoryView(c, locale).name]));
      const modelRows = models.map((m) => {
        const v = projectSpecs(modelView(m, locale), dict, locale);
        const conditions = conditionIndex.get(m.id) ?? {};
        return {
          id: m.id,
          categoryId: m.data.category.id,
          categoryName: categoryNames.get(m.data.category.id) ?? m.data.category.id,
          code: v.code,
          name: v.name,
          status: v.status,
          keyParams: v.keyParams,
          image: v.image,
          conditions,
          /* 工况档位的可读标签（含桶 id 兜底），并入搜索索引；去重避免重复词 */
          conditionLabels: [
            ...new Set(
              Object.values(conditions)
                .filter((bucket): bucket is string => Boolean(bucket))
                .map((bucket) => conditionLabelById.get(bucket) ?? bucket)
            ),
          ],
        };
      });

      const schemas = [
        collectionSchema({
          locale,
          name: meta.title,
          description: meta.description,
          path,
          items: modelRows.map((m) => ({
            name: `${m.code} ${m.name}`,
            path: detailPath.model(m.id),
          })),
        }),
        breadcrumbSchema(crumbs),
      ];

      return {
        locale,
        path,
        ...meta,
        schemas,
        body: 'products',
        bodyProps: {
          locale,
          crumbs,
          categories: categoryCards,
          models: modelRows,
          dimensions,
          statusFilter: INDUSTRY.features.statusFilter,
          keyParamCount: INDUSTRY.schema.model.keyParamCount,
          totalModels: modelRows.length,
        },
      };
    }

    case 'quote': {
      const org = organizationFor(locale);
      const [about, models] = await Promise.all([getAbout(), getAllModels()]);
      const view = aboutView(about, locale);
      const responseText = `${view.responseValue} ${view.responseLabel}`;

      const crumbs = [
        homeCrumb(locale),
        crumb(crumbLabel(def, locale), localizePath(locale, path)),
      ];

      const inquiryEndpoint = '/api/inquiry';

      const exampleModelCode = models[0]?.data.code;

      return {
        locale,
        path,
        ...meta,
        schemas: [breadcrumbSchema(crumbs)],
        body: 'quote',
        bodyProps: {
          locale,
          crumbs,
          inquiryEndpoint,
          responseText,
          exampleModelCode,
          org: {
            email: org.contactPoint.email,
            telephone: org.contactPoint.telephone,
            address: org.address,
          },
        },
      };
    }

    case 'section': {
      const content = def.content[locale];
      const source = (INDUSTRY.sections as Record<string, SectionSource>)[path];
      if (!source) {
        throw new Error(`[static] 未登记的栏目 path：${path}（请在行业配置 sections 中登记）`);
      }
      // 面包屑当前项走 crumbLabel，条目里显式写的 crumb 才生效；
      // 标题本体（h1）仍取 content.heading，两者可以不同（如「资源」栏目下的具体页）
      const crumbs = [homeCrumb(locale), crumb(crumbLabel(def, locale), localizePath(locale, path))];

      return {
        locale,
        path,
        ...meta,
        schemas: [breadcrumbSchema(crumbs)],
        body: 'section',
        bodyProps: {
          locale,
          crumbs,
          heading: content.heading,
          body: { intro: content.intro, current: content.current },
          ...(await loadSectionItems(source, locale, content.heading)),
        },
      };
    }

    case 'notFound': {
      return {
        locale,
        path,
        ...meta,
        noindex: true,
        switchPath: '/',
        schemas: [],
        body: 'notFound',
        bodyProps: { locale },
      };
    }
    default:
      // TS 已穷尽 layout 联合；此分支是运行时防线（配置被外部篡改时才触发）
      throw new Error(`[static] 未处理的 layout：${String((def as { layout?: string }).layout)}（页面 ${pageId}）`);
  }
}

