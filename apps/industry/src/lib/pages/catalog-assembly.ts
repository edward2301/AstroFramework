/**
 * catalog 家族详情页装配：品类页 / 型号页。
 *
 * 只装配数据（取数 → 面包屑 → SEO schema → bodyProps），不做渲染。
 * 共享类型与辅助函数来自 page-assembly-shared.ts。
 */
import {
  buildMeta, collectionSchema, productSchema, breadcrumbSchema,
  categoryCrumbs, modelCrumbs, detailPath, INDUSTRY, DISCONTINUED, t, SITE, getPath,
  getCategory, getModelDetail, getModelsByCategory,
  categoryView, modelView, applicationView, caseView,
  getModelBacklinks, projectSpecs, formatFact, existsSync,
  type RenderedPage,
} from './page-assembly-shared';

/** 品类页装配：含停产型号、对比表单元格、按应用选型反查、CollectionPage schema。 */
export async function assembleCategory(
  categoryId: string,
  locale: RenderedPage['locale']
): Promise<RenderedPage> {
  const entry = await getCategory(categoryId);
  if (!entry) {
    throw new Error(`品类 ${categoryId} 在路由分发中解析失败`);
  }

  const view = categoryView(entry, locale);
  const dict = t(locale);
  // 含停产型号：停产页要保留站内入口，否则只在 sitemap 里存在
  const models = await getModelsByCategory(categoryId, true);

  // 对比表单元格：品类 comparisonParams 是稳定参数 ID，从投影后的 specs 按 id 取值。
  // projectSpecs 已完成当前语言的值/标签投影，此处不重复做本地化。
  const rows = models.map((m) => {
    const mv = projectSpecs(modelView(m, locale), dict, locale);
    return {
      id: m.id,
      code: mv.code,
      name: mv.name,
      status: mv.status,
      image: mv.image,
      cells: view.comparisonParams.map(
        (param) => mv.specs.find((s) => s.id === param)?.value ?? '—'
      ),
      facts: INDUSTRY.schema.model.factFields
        .map((f) => {
          const value = formatFact(f.key, mv, dict);
          return { label: String(getPath(dict, f.labelKey) ?? ''), value, kind: f.kind };
        })
        .filter((fact) => fact.value !== ''),
    };
  });

  // 按应用选型：反查每个型号被哪些应用推荐，按应用聚合
  const applicationMap = new Map<string, { id: string; name: string; condition: string; models: { id: string; code: string }[] }>();
  for (const row of rows) {
    const backlinks = await getModelBacklinks(row.id);
    for (const app of backlinks.applications) {
      const av = applicationView(app, locale);
      if (!applicationMap.has(app.id)) {
        applicationMap.set(app.id, { id: app.id, name: av.name, condition: av.condition, models: [] });
      }
      applicationMap.get(app.id)!.models.push({ id: row.id, code: row.code });
    }
  }
  const applicationsByCategory = [...applicationMap.values()];

  const discontinuedCount = rows.filter((r) => r.status === DISCONTINUED).length;

  const meta = buildMeta(
    view.seoTitle,
    view.seoDescription,
    `category:${categoryId}:${locale}`
  );
  const crumbs = categoryCrumbs(locale, view.name, categoryId);

  const schemas = [
    collectionSchema({
      locale,
      name: view.name,
      description: meta.description,
      path: detailPath.category(categoryId),
      items: rows.map((r) => ({
        name: r.code,
        path: detailPath.model(r.id),
      })),
    }),
    breadcrumbSchema(crumbs),
  ];

  return {
    locale,
    path: detailPath.category(categoryId),
    ...meta,
    schemas,
    body: 'category',
    bodyProps: {
      locale,
      crumbs,
      categoryId,
      category: view,
      models: rows,
      applications: applicationsByCategory,
      discontinuedCount,
    },
  };
}

/** 型号页装配：含替代型号、反查应用/案例、同品类横向内链、Product schema。 */
export async function assembleModel(
  modelId: string,
  locale: RenderedPage['locale']
): Promise<RenderedPage> {
  const detail = await getModelDetail(modelId);
  if (!detail) {
    throw new Error(`型号 ${modelId} 在路由分发中解析失败`);
  }

  // 品类不再进 URL，但面包屑、对比表与同品类内链仍需要它
  const categoryId = detail.data.category.id;
  const categoryEntry = await getCategory(categoryId);
  if (!categoryEntry) {
    throw new Error(`型号 ${modelId} 引用的品类 ${categoryId} 不存在`);
  }

  const view = projectSpecs(modelView(detail, locale), t(locale), locale);
  const category = categoryView(categoryEntry, locale);

  const meta = buildMeta(
    view.seoTitle,
    view.seoDescription,
    `model:${modelId}:${locale}`
  );
  const path = detailPath.model(modelId);

  // 资料文件位于 public/，构建期确认存在再输出链接
  const hasDatasheet = detail.data.datasheet
    ? existsSync(`public${detail.data.datasheet}`)
    : false;

  // 同品类其他型号（排除停产与自身）
  const siblings = (await getModelsByCategory(categoryId, false))
    .filter((m) => m.id !== modelId)
    .map((m) => ({
      id: m.id,
      categoryId,
      code: modelView(m, locale).code,
    }));

  // 应用/案例关系只在 applications.recommended / cases.config 单向维护，型号页经反查取得
  const backlinks = await getModelBacklinks(modelId);
  const applications = backlinks.applications;
  const cases = backlinks.cases;

  const crumbs = modelCrumbs(locale, category.name, categoryId, view.code, modelId);
  const heroImage = view.image;

  const schemas = [
    productSchema({
      locale,
      code: view.code,
      name: view.name,
      description: meta.description,
      path,
      image: heroImage,
      brand: SITE.name,
    }),
    breadcrumbSchema(crumbs),
  ];

  return {
    locale,
    path,
    ...meta,
    image: heroImage,
    ogType: 'product',
    schemas,
    body: 'model',
    bodyProps: {
      locale,
      crumbs,
      model: view,
      image: view.image,
      datasheet: detail.data.datasheet
        ? { path: detail.data.datasheet, available: hasDatasheet }
        : undefined,
      replacements: INDUSTRY.features.replacements
        ? detail.replacements.map((r) => {
            const rv = modelView(r, locale);
            return {
              id: r.id,
              categoryId: r.data.category.id,
              code: rv.code,
              name: rv.name,
            };
          })
        : [],
      applications: applications.map((a) => {
        const av = applicationView(a, locale);
        return { id: a.id, name: av.name, condition: av.condition };
      }),
      cases: cases.map((c) => ({ id: c.id, title: caseView(c, locale).title })),
      siblings,
    },
  };
}
