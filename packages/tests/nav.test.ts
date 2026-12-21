import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFooterNav, buildMainNav } from '@app/src/lib/nav';
import { publishedPages } from '@app/src/data/pages';
import { FOOTER_COLUMN_ORDER } from '@app/src/data/navigation';
import { localizePath, type Locale } from '@astro-framework/core';
import { ROUTES } from '@app/src/data/routes';
import { t } from '@app/src/i18n/ui';

const REPO = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

/**
 * 导航派生的行为测试。
 *
 * 断言从页面条目与分区顺序常量派生，不写死具体栏目标签——换行业时
 * 运营填新的 entries，测试自动适配；这里锁的是「派生算法」正确。
 */
const mainDeclarations = () =>
  publishedPages()
    .flatMap((def) => (def.nav?.main ? [{ def, main: def.nav.main }] : []))
    .sort((a, b) => a.main.order - b.main.order);

const footerDeclarations = (column: string, locale: Locale) =>
  publishedPages()
    .flatMap((def) => {
      const footer = def.nav?.footer;
      if (!footer || !('label' in footer) || footer.column !== column) return [];
      return [{ order: footer.order, label: footer.label[locale], href: localizePath(locale, def.path) }];
    })
    .sort((a, b) => a.order - b.order)
    .map(({ label, href }) => ({ label, href }));

describe('buildMainNav', () => {
  it('按条目 order 升序，href 由条目 path 派生', () => {
    const expected = mainDeclarations();
    expect(buildMainNav('en').map((item) => item.href)).toEqual(
      expected.map(({ def }) => def.path)
    );
    expect(buildMainNav('zh').map((item) => item.href)).toEqual(
      expected.map(({ def }) => localizePath('zh', def.path))
    );
  });

  it('标签取当前语言，且都不为空', () => {
    const expected = mainDeclarations();
    expect(buildMainNav('en').map((item) => item.label)).toEqual(
      expected.map(({ main }) => main.label.en)
    );
    expect(buildMainNav('zh').map((item) => item.label)).toEqual(
      expected.map(({ main }) => main.label.zh)
    );
    for (const item of [...buildMainNav('en'), ...buildMainNav('zh')]) {
      expect(item.label.trim(), item.href).not.toBe('');
    }
  });

  it('dynamic 标记数量与条目声明一致', () => {
    const declared = mainDeclarations().filter(({ main }) => main.dynamic === 'categories').length;
    expect(buildMainNav('en').filter((item) => item.dynamic === 'categories')).toHaveLength(declared);
  });
});

describe('/applications/ 栏目页入口', () => {
  it('路径常量由条目派生，且主导航声明了它', () => {
    expect(ROUTES.applications).toBe(
      localizePath('en', publishedPages().find((def) => def.path === '/applications/')!.path)
    );
    expect(buildMainNav('en').some((item) => item.href === ROUTES.applications)).toBe(true);
  });

  it('首页工况区有指向 /applications/ 的入口，并使用双语文案', () => {
    const source = fs.readFileSync(
      path.join(REPO, 'apps', 'industry', 'src', 'components', 'pages', 'HomeBody.astro'),
      'utf8'
    );
    expect(source).toContain('ROUTES.applications');
    expect(source).toContain('dict.home.viewApplications');
    for (const locale of ['en', 'zh'] as const) {
      expect(t(locale).home.viewApplications.trim()).not.toBe('');
    }
  });
});

describe('buildFooterNav 产品列', () => {
  it('品类多时全量列出（数量多由 Footer 拆列解决，不在派生层截断）', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      label: `Category ${i + 1}`,
      href: `/products/cat-${i + 1}/`,
    }));

    const products = buildFooterNav('en', many, []).find((column) => column.key === 'products');

    expect(products?.links).toEqual(many);
  });
});

describe('buildFooterNav', () => {
  const categories = [
    { label: 'Pressure Sensors', href: '/products/pressure-sensors/' },
    { label: 'Flow Meters', href: '/products/flow-meters/' },
  ];

  it('分区顺序与常量一致，空列不渲染', () => {
    const columns = buildFooterNav('en', categories, []);
    const order = FOOTER_COLUMN_ORDER.filter((key) => columns.some((column) => column.key === key));
    expect(columns.map((column) => column.key)).toEqual(order);
  });

  it('分区内链接按条目 order 排序，文案与路径来自条目', () => {
    const columns = buildFooterNav('en', categories, []);
    const byKey = Object.fromEntries(columns.map((column) => [column.key, column]));

    expect(byKey.resources.links).toEqual(footerDeclarations('resources', 'en'));
    expect(byKey.company.links).toEqual(footerDeclarations('company', 'en'));
  });

  it('联系栏带 withContact 标记（页脚据它追加邮箱与电话）', () => {
    const contact = buildFooterNav('en', categories, []).find((column) => column.key === 'contact');
    expect(contact?.withContact).toBe(true);
    expect(contact?.links).toHaveLength(1);
  });

  it('应用方向有内容时该列出现在产品列之后', () => {
    const applications = [{ label: 'High Pressure', href: '/applications/high-pressure/' }];
    const columns = buildFooterNav('en', categories, applications);

    expect(columns.map((column) => column.key)).toEqual(
      FOOTER_COLUMN_ORDER.filter((key) => columns.some((column) => column.key === key))
    );
    expect(columns.find((column) => column.key === 'applications')?.links).toEqual(applications);
  });

  it('品类为空时回落到条目声明的兜底链接，且跟随语言前缀', () => {
    for (const locale of ['en', 'zh'] as const) {
      const products = buildFooterNav(locale, [], []).find((column) => column.key === 'products');
      const fallback = publishedPages().flatMap((def) => {
        const footer = def.nav?.footer;
        return footer && 'fallbackLabel' in footer && footer.fallbackLabel
          ? [{ label: footer.fallbackLabel[locale], href: localizePath(locale, def.path) }]
          : [];
      });
      expect(products?.links).toEqual(fallback);
    }
  });

  it('中文页脚的分区标题与链接都取中文', () => {
    const columns = buildFooterNav('zh', categories, []);
    const byKey = Object.fromEntries(columns.map((column) => [column.key, column]));

    expect(byKey.company.links).toEqual(footerDeclarations('company', 'zh'));
    for (const link of byKey.company.links) expect(link.href.startsWith('/zh/')).toBe(true);
  });
});
