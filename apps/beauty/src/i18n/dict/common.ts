
/**
 * 通用 UI 字典：跨行业值一致。换行业时不改这里。
 */

export interface CommonDict {
  nav: {
    products: string;
    quote: string;
  };
  header: {
    menu: string;
    skipToContent: string;
    mainNavAria: string;
    mobileNavAria: string;
    /** 切换到某语言时的无障碍标签，参数为该语言显示名 */
    switchAria: (target: string) => string;
  };
  /** 详情页底部询价横条的标题 */
  notFound: {
    h1: string;
    lead: string;
    backHome: string;
    browseProducts: string;
    requestQuote: string;
  };

  footer: {
    rights: string;
    /**
     * 页脚分区标题。分区内的链接文案属于各个页面条目（`nav.footer.label`），
     * 不在这里重复一份。
     */
    columns: {
      products: string;
      applications: string;
      resources: string;
      company: string;
      contact: string;
    };
  };
  /** 栏目页（应用/案例/指南/问答/下载）的空状态与替代入口 */
  breadcrumb: {
    aria: string;
    home: string;
    /** 产品层级的面包屑文案；其他页面的当前项文案由各自条目提供 */
    products: string;
  };
}

