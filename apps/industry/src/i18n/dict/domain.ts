
/**
 * 领域字典：每个行业填自己的值。
 *
 * 维度/桶/枚举等动态键一律 Record<string,string>，键集合由行业配置决定。
 * 换行业 = 替换 content/dict/domain.json 的 en/zh 值；本文件只保留类型契约。
 */

export interface DomainDict {
  cta: {
    title: string;
  };
  home: {
    h1: string;
    lead: (categories: number, models: number) => string;
    browseProducts: string;
    requestQuote: string;
    categories: string;
    viewModels: string;
    /** 首页维度区右侧「查看应用方向」入口 */
    viewApplications: string;
    /** 首页信任条：认证页链接（可核验事实来自 organization.qualityFacts） */
    trust: {
      link: string;
    };
  };
  products: {
    h1: string;
    lead: (categories: number, models: number) => string;
    /** 品类行按钮：动作 + 型号数 */
    categoriesUnit: (count: number) => string;
    modelsUnit: (count: number) => string;
    /** 全型号目录：筛选、搜索、表头与空态 */
    filterAll: string;
    filterLabel: string;
    /** 维度筛选条 */
    dimensionFilterLabel: string;
    dimensionAll: string;
    clearAll: string;
    dimensionNoJs: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    /** 在售状态切换按钮：aria 标签与三态文案 */
    availabilityLabel: string;
    availabilityAll: string;
    availabilityActive: string;
    availabilityDiscontinued: string;
    resultCount: (count: number) => string;
    /** 目录计数用单数与复数单位（JS 过滤后重算文案） */
    modelUnit: string;
    modelUnitPlural: string;
    empty: string;
    tableHint: string;
    loadMore: string;
    showingCount: (shown: number, total: number) => string;
    allShown: (total: number) => string;
    /** 加载更多状态模板（命名占位，供客户端脚本按名替换，不依赖数字格式） */
    showingCountTemplate: string;
    allShownTemplate: string;
    modelColumn: string;
    keyParamsColumn: string;
    statusColumn: string;
    detailsColumn: string;
    active: string;
  };
  category: {
    discontinued: string;
    discontinuedNote: (count: number) => string;
    howToSelect: string;
    /** 型号卡片网格的标题 */
    modelsTitle: string;
    /** 页面尾部品类说明区块的标题 */
    about: string;
    /** N 项参数（侧栏事实行用） */
    paramsUnit: (count: number) => string;
    /** N 项认证（侧栏事实行用） */
    certificationsUnit: (count: number) => string;
    /** 型号视图切换：卡片 / 列表 */
    viewSwitchLabel: string;
    viewCards: string;
    viewTable: string;
    /** 型号卡上的详情链接文案 */
    detailLink: string;
    /** 采购信息标签（PurchaseFacts）：起订量 / 交货期 / 付款方式 */
    moq: string;
    leadTime: string;
    payment: string;
    /** 品类页「按应用选型」band 标题（首页已改用维度，见 conditions） */
    applicationBand: string;
  };
  /** 维度（首页「按维度选型」卡 + /products/ 维度筛选条） */
  conditions: {
    title: string;
    /** 维度 id → 名称/说明；键由行业配置决定，不写死维度名 */
    dimensions: Record<string, string>;
    summary: Record<string, string>;
    /** 桶 id → 档位名（ip65 / conn-threaded / out-current …） */
    values: Record<string, string>;
    valueUnit: (count: number) => string;
  };
  model: {
    discontinuedTitle: string;
    superseded: string;
    support: string;
    datasheet: string;
    specs: string;
    dimensionsAndCompliance: string;
    dimensions: string;
    interface: string;
    certifications: string;
    replacement: string;
    applications: string;
    relatedCases: string;
    /** 同品类其他型号（型号页横向内链） */
    otherModels: string;
    /** 参数单源：稳定参数 id → 标签（keyParamCount 之外的规格行也在此） */
    spec: Record<string, string>;
    /** 参数单源：分组 id → 分组标题 */
    specGroup: Record<string, string>;
  };
  /** 详情页（应用方向 / 案例 / 指南 / 问答）的字段标签，语言无关的正文来自内容条目 */
  detail: {
    criteria: string;
    recommendedModels: string;
    cautions: string;
    background: string;
    requirements: string;
    selection: string;
    results: string;
    configuredModels: string;
    date: (date: string) => string;
    updated: (date: string) => string;
    relatedModels: string;
    relatedFaqs: string;
  };
  quote: {
    h1: string;
    /** 导语中的响应承诺来自 about 内容集合，此处只提供文案模板 */
    lead: (response: string) => string;
    whatToInclude: string;
    items: string[];
    /** 示例型号码来自内容（首个真实型号），此处只提供文案模板 */
    itemModelExample: (code: string) => string;
    browseFirst: string;
    directContact: string;
    telLabel: string;
    addressLabel: string;
    formTitle: string;
    fModel: string;
    fQty: string;
    fConditions: string;
    fCompany: string;
    fName: string;
    fEmail: string;
    fNotes: string;
    submit: string;
    submitting: string;
    success: string;
    error: string;
    retry: string;
    formHint: string;
    /** 无 JS 时的替代说明（表单无法提交） */
    noJs: string;
    /** 询价流程三步（提交 → 回复 → 确认） */
    steps: string[];
    errRequired: string;
    errEmail: string;
  };
  section: {
    statusTitle: string;
    quality: string;
    related: string;
    items: string;
    /** 栏目指标的标签 */
    modelsCovered: string;
    /** 合规标准（认证页指标用） */
    standards: string;
    /** 认证页首指标的单位（"7 份合规文件"） */
    files: string;
    docTypes: string;
    clusters: string;
    /** 详情页相关分组：指南 */
    guides: string;
    /** 详情页相关分组：可下载资料 */
    downloads: string;
    /** 问答主题标签（枚举值到显示文案的映射） */
    /** 枚举值 → 显示文案；键集合由行业配置决定 */
    clusterLabels: Record<string, string>;
    /** 文档类型标签（docType 枚举 → 显示文案；键集合由行业配置决定） */
    docTypeLabels: Record<string, string>;
  };
}

