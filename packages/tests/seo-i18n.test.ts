import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_META,
  SINGLE_LOCALE_ROUTES,
  alternatePaths,
  localizePath,
  parsePath,
} from '@astro-framework/core';
import { absoluteUrl, SITE_ORIGIN } from '@app/src/lib/seo/meta';

/**
 * SEO 技术规则的单元验证：canonical / hreflang / x-default / og:locale
 * 的取值全部由 packages/core/src/routing.ts 的 alternatePaths() 与 localizePath() 派生，
 * 这些纯函数可脱离 Astro 渲染直接测。
 *
 * 404 noindex 不输出 canonical/hreflang 由 SEO.astro 的 noindex 分支保证，
 * 产物层面由 check-links.mjs 与部署 smoke test 覆盖。
 */

describe('hreflang 自引用与语言互指', () => {
  const path = '/products/a1/';

  it('每个语言版本都有指向自身实际地址的 hreflang', () => {
    const alts = alternatePaths(path);
    for (const locale of LOCALES) {
      const htmlLang = LOCALE_META[locale].htmlLang;
      const self = alts.find((a) => a.hreflang === htmlLang);
      expect(self).toBeDefined();
      expect(self!.path).toBe(localizePath(locale, path));
      // canonical 与该语言自引用 hreflang 必须指向同一 URL
      expect(absoluteUrl(self!.path)).toBe(`${SITE_ORIGIN}${localizePath(locale, path)}`);
    }
  });

  it('en/zh 语言版本成对出现，解析后回到同一语言无关路径', () => {
    const alts = alternatePaths(path).filter((a) => a.hreflang !== 'x-default');
    expect(alts).toHaveLength(LOCALES.length);
    for (const alt of alts) {
      const parsed = parsePath(alt.path);
      expect(parsed.path).toBe(path);
      expect(LOCALES).toContain(parsed.locale);
    }
  });

  it('x-default 指向默认语言，且 og:locale 为默认语言', () => {
    const alts = alternatePaths(path);
    const xDefault = alts.find((a) => a.hreflang === 'x-default');
    expect(xDefault).toBeDefined();
    expect(xDefault!.path).toBe(localizePath(DEFAULT_LOCALE, path));
    expect(xDefault!.ogLocale).toBe(LOCALE_META[DEFAULT_LOCALE].ogLocale);
  });

  it('og:locale 按语言取自 LOCALE_META，供 og:locale:alternate 使用', () => {
    const alts = alternatePaths(path);
    for (const locale of LOCALES) {
      const alt = alts.find((a) => a.hreflang === LOCALE_META[locale].htmlLang);
      expect(alt!.ogLocale).toBe(LOCALE_META[locale].ogLocale);
    }
    // 区分两种语言的 og:locale，避免互链写成同一个值
    expect(LOCALE_META.en.ogLocale).not.toBe(LOCALE_META.zh.ogLocale);
  });
});

describe('单语言路由', () => {
  it('登记的单语言路由只输出自身语言，不输出 x-default', () => {
    // alternatePaths 内部会把入参去掉尾斜杠作为键，登记时须用同一归一化形态
    const route = '/single-locale-test';
    SINGLE_LOCALE_ROUTES.add(route);
    try {
      const alts = alternatePaths(`${route}/`);
      expect(alts).toHaveLength(1);
      expect(alts[0].hreflang).toBe(LOCALE_META[DEFAULT_LOCALE].htmlLang);
      expect(alts.some((a) => a.hreflang === 'x-default')).toBe(false);
    } finally {
      SINGLE_LOCALE_ROUTES.delete(route);
    }
  });

  it('未登记的正常页仍输出全语言 + x-default', () => {
    const alts = alternatePaths('/about/');
    expect(alts).toHaveLength(LOCALES.length + 1);
    expect(alts.some((a) => a.hreflang === 'x-default')).toBe(true);
  });
});

describe('canonical 绝对地址', () => {
  it('语言路径经 absoluteUrl 得到带尾斜杠的绝对 canonical', () => {
    expect(absoluteUrl(localizePath('en', '/products/a1/'))).toBe(`${SITE_ORIGIN}/products/a1/`);
    expect(absoluteUrl(localizePath('zh', '/products/a1/'))).toBe(`${SITE_ORIGIN}/zh/products/a1/`);
  });
});
