/**
 * dist 产物路径 → 路由的共享原语。
 *
 * 三个脚本（check-links / check-layout / build-guard）曾各自实现「index.html / 404.html
 * → 路由」的归一化，新增前缀或语言时容易只改一处。这里只收口**路由形态**这件事；
 * 版式分类（check-budget）不是路由职责，不塞进来。
 */
import fs from 'node:fs';
import path from 'node:path';
import { LOCALES, LOCALE_PREFIX, DEFAULT_LOCALE } from '@astro-framework/core';

/**
 * dist 内 HTML 相对路径 → 语言无关路由形态。
 * - 404.html（根/带前缀）归一到 /404/，保证与 /zh/404/ 配对；
 * - index.html 归一到目录路由。
 */
export function toRoute(rel) {
  const p = rel.replace(/\\/g, '/');
  if (p === '404.html') return '/404/';
  if (p.endsWith('/404.html')) return `/${p.slice(0, -'404.html'.length)}404/`;
  if (p === 'index.html') return '/';
  if (p.endsWith('/index.html')) return `/${p.slice(0, -'index.html'.length)}`;
  return `/${p}`;
}

/** 各非默认语言的 404 目录前缀（如 zh），语言清单来自 routing.ts。 */
export function localized404Prefixes() {
  return LOCALES.filter((l) => l !== DEFAULT_LOCALE).map((l) => LOCALE_PREFIX[l].replace(/^\//, ''));
}

/** 各非默认语言的 404.html 相对路径（如 zh/404.html）。 */
function localized404Files(distDir, exists = fs.existsSync) {
  return localized404Prefixes()
    .filter((prefix) => exists(path.join(distDir, prefix, '404.html')))
    .map((prefix) => `${prefix}/404.html`);
}

/** 收集 dist 全部页面路由（目录式 index.html + 根/前缀级 404.html）。 */
export function collectPageRoutes(distDir) {
  const routes = new Set();
  const walk = (dir, base = '') => {
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f);
      const rel = base ? `${base}/${f}` : f;
      if (fs.statSync(full).isDirectory()) walk(full, rel);
      else if (f === 'index.html') routes.add(toRoute(rel));
    }
  };
  walk(distDir);
  if (fs.existsSync(path.join(distDir, '404.html'))) routes.add('/404/');
  for (const rel of localized404Files(distDir)) routes.add(toRoute(rel));
  return [...routes];
}
