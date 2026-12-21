/**
 * editorial 家族详情页装配：应用方向 / 案例 / 指南 / 问答。
 *
 * 只装配数据（取数 → 面包屑 → SEO schema → bodyProps），不做渲染。
 * 共享类型与辅助函数来自 page-assembly-shared.ts。
 */
import {
  buildMeta, collectionSchema, articleSchema, faqSchema, breadcrumbSchema,
  sectionCrumbs, crumbLabel, pageDef, ROUTES, detailPath,
  getApplication, getCaseDetail, getGuideDetail, getFaqDetail,
  applicationView, caseView,
  relatedLinksFor, modelRef, entryIdFor, faqAnswerText,
  type RenderedPage,
} from './page-assembly-shared';

/** 应用方向页装配：本质是推荐型号集合页，CollectionPage + ItemList。 */
export async function assembleApplication(
  entryId: string,
  locale: RenderedPage['locale']
): Promise<RenderedPage> {
  const detail = await getApplication(entryId);
  if (!detail) {
    throw new Error(`应用方向 ${entryId} 在路由分发中解析失败`);
  }

  const v = applicationView(detail, locale);
  const meta = buildMeta(v.seoTitle, v.seoDescription, `application:${entryId}:${locale}`);
  const path = detailPath.application(entryId);
  const crumbs = sectionCrumbs(
    locale,
    crumbLabel(pageDef('applications'), locale),
    ROUTES.applications,
    v.name,
    path
  );

  const models = detail.models.map((m) => modelRef(m, locale));

  const schemas = [
    collectionSchema({
      locale,
      name: v.name,
      description: meta.description,
      path,
      items: models.map((m) => ({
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
    body: 'application',
    bodyProps: {
      locale,
      crumbs,
      application: {
        name: v.name,
        condition: v.condition,
        criteria: v.criteria,
        cautions: v.cautions,
      },
      models,
      detailRelated: await relatedLinksFor(detail.models.map((m) => m.id), locale),
    },
  };
}

/** 案例页装配：Article schema，发布日期与修改日期同源（只有一个 date 字段）。 */
export async function assembleCaseStudy(
  entryId: string,
  locale: RenderedPage['locale']
): Promise<RenderedPage> {
  const detail = await getCaseDetail(entryId);
  if (!detail) {
    throw new Error(`案例 ${entryId} 在路由分发中解析失败`);
  }

  const v = caseView(detail, locale);
  const meta = buildMeta(v.seoTitle, v.seoDescription, `case:${entryId}:${locale}`);
  const path = detailPath.caseStudy(entryId);
  const crumbs = sectionCrumbs(
    locale,
    crumbLabel(pageDef('caseStudies'), locale),
    ROUTES.caseStudies,
    v.title,
    path
  );

  const published = v.date.toISOString().slice(0, 10);

  return {
    locale,
    path,
    ...meta,
    schemas: [
      articleSchema({
        locale,
        headline: v.title,
        description: meta.description,
        path,
        datePublished: published,
        dateModified: published,
      }),
      breadcrumbSchema(crumbs),
    ],
    body: 'caseStudy',
    bodyProps: {
      locale,
      crumbs,
      caseStudy: {
        title: v.title,
        background: v.background,
        requirements: v.requirements,
        selection: v.selection,
        results: v.results,
        date: v.date.toISOString().slice(0, 10),
      },
      models: detail.models.map((m) => modelRef(m, locale)),
      detailRelated: await relatedLinksFor(detail.models.map((m) => m.id), locale),
    },
  };
}

/** 指南页装配：Article schema，updated 同源，正文由 astro:content render() 产出。 */
export async function assembleGuide(
  slug: string,
  locale: RenderedPage['locale']
): Promise<RenderedPage> {
  const detail = await getGuideDetail(locale, slug);
  if (!detail) {
    throw new Error(`指南 ${entryIdFor(locale, slug)} 在路由分发中解析失败`);
  }

  const d = detail.data;
  const meta = buildMeta(d.seoTitle, d.seoDescription, `guide:${slug}:${locale}`);
  const path = detailPath.guide(slug);
  const crumbs = sectionCrumbs(
    locale,
    crumbLabel(pageDef('guides'), locale),
    ROUTES.guides,
    d.title,
    path
  );

  const published = d.updated.toISOString().slice(0, 10);

  return {
    locale,
    path,
    ...meta,
    schemas: [
      articleSchema({
        locale,
        headline: d.title,
        description: meta.description,
        path,
        datePublished: published,
        dateModified: published,
      }),
      breadcrumbSchema(crumbs),
    ],
    body: 'guide',
    bodyProps: {
      locale,
      crumbs,
      guide: {
        title: d.title,
        tldr: d.tldr,
        updated: d.updated.toISOString().slice(0, 10),
      },
      Content: detail.Content,
      models: detail.models.map((m) => modelRef(m, locale)),
      detailRelated: await relatedLinksFor(detail.models.map((m) => m.id), locale),
    },
  };
}

/** 问答页装配：FAQPage schema，acceptedAnswer 取页面可见正文的纯文本。 */
export async function assembleFaqDetail(
  slug: string,
  locale: RenderedPage['locale']
): Promise<RenderedPage> {
  const detail = await getFaqDetail(locale, slug);
  if (!detail) {
    throw new Error(`问答 ${entryIdFor(locale, slug)} 在路由分发中解析失败`);
  }

  const d = detail.data;
  const meta = buildMeta(d.seoTitle, d.seoDescription, `faq:${slug}:${locale}`);
  const path = detailPath.faq(slug);
  const crumbs = sectionCrumbs(
    locale,
    crumbLabel(pageDef('faq'), locale),
    ROUTES.faq,
    d.question,
    path
  );

  const answer = faqAnswerText(detail.body);

  return {
    locale,
    path,
    ...meta,
    schemas: [
      faqSchema({ locale, question: d.question, answer, path }),
      breadcrumbSchema(crumbs),
    ],
    body: 'faqDetail',
    bodyProps: {
      locale,
      crumbs,
      question: d.question,
      Content: detail.Content,
      models: detail.models.map((m) => modelRef(m, locale)),
      related: detail.related.map((f) => ({
        id: f.slug,
        question: f.data.question,
      })),
      detailRelated: await relatedLinksFor(detail.models.map((m) => m.id), locale),
    },
  };
}
