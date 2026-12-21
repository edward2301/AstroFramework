#!/usr/bin/env node
/**
 * 产物内链检查。在 `astro build` 完成后由 build-guard 调用。
 *
 * 只检查站内根路径链接：目标文件必须存在，`PENDING_ROUTES` 中登记的
 * 路径仅警告、不阻断发布。app 资产由各 app 自带，图片/PDF 缺失默认仅警告，
 * `REQUIRE_REAL_CONTENT=1` 才升级为错误。
 *
 * PENDING 清单按「语言无关路径」登记：中文站下同一页面是 /zh/about/，
 * 若按带前缀的字面量登记，每加一种语言就要把清单复制一遍，
 * 漏一条就会把正常的多语言导航判成断链。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCALES, SINGLE_LOCALE_ROUTES, parsePath, localizePath } from '@astro-framework/core';
import { cliAppContext } from './shared/app-context.mjs';
import { toRoute } from './shared/routes.mjs';

/** 有意只保留单语言或尚未建立的路由 */
export const PENDING_ROUTES = new Set([]);

// 单语言路由清单的唯一来源是 routing.ts 的 SINGLE_LOCALE_ROUTES（与 hreflang 共用）。
// dist HTML → 路由的归一化在 shared/routes.mjs，与 check-layout / build-guard 共用。

/**
 * 语言版本配对检查。
 * 每种语言的页面必须存在其余所有语言的对应页面，反之亦然；
 * 否则语言切换器会指向 404，而这种问题在单页链接检查里看不出来
 * （切过去之前没有任何链接指向它）。
 *
 * 语言解析与目标路径生成都走 `routing.ts` 的 parsePath/localizePath，
 * 新增语言时自动覆盖 —— 写死 '/zh' 会让新语言被静默漏检。
 */
function checkLocaleParity(distDir, files) {
  const errors = [];
  const routes = new Set(files.map((file) => toRoute(path.relative(distDir, file))));

  for (const route of routes) {
    if (SINGLE_LOCALE_ROUTES.has(route)) continue;

    const { path: bare } = parsePath(route);
    for (const locale of LOCALES) {
      const counterpart = localizePath(locale, bare);
      if (counterpart === route) continue;

      if (!routes.has(counterpart)) {
        errors.push({
          file: '(路由配对)',
          msg: `缺少语言版本：${route} ↔ ${counterpart}`,
        });
      }
    }
  }

  return errors;
}

function walkHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

function exists(distDir, target) {
  if (target === '/' || target === '') {
    return fs.existsSync(path.join(distDir, 'index.html'));
  }

  const clean = target.replace(/^\/+/, '');
  const direct = path.join(distDir, clean);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return true;

  if (target.endsWith('/')) {
    // 默认语言的 404 特例：Astro 固定产出根级 404.html（Cloudflare Pages 根目录
    // 约定），没有 404/index.html —— 与 toRoute 把 404.html 归一化为 /404/ 配套，
    // 否则指向 /404/ 的站内链接会被误判为断链。
    // clean 只去掉前导斜杠（/404/ → '404/'），比较前先去掉尾部斜杠。
    if (clean.replace(/\/+$/, '') === '404' && fs.existsSync(path.join(distDir, '404.html'))) {
      return true;
    }
    return fs.existsSync(path.join(distDir, clean, 'index.html'));
  }

  // 无扩展名的路径按目录式产物处理
  if (!path.extname(clean)) {
    return (
      fs.existsSync(path.join(distDir, clean, 'index.html')) ||
      fs.existsSync(path.join(distDir, `${clean}.html`))
    );
  }

  return false;
}

export function checkLinks(distDir) {
  const errors = [];
  const warnings = [];
  if (!fs.existsSync(distDir)) {
    return { errors: [{ file: distDir, msg: 'dist 目录不存在（先跑 npm run build，禁止空产物假通过）' }], warnings: [] };
  }
  const files = walkHtml(distDir);
  if (files.length === 0) {
    return { errors: [{ file: distDir, msg: 'dist 内没有 HTML（空产物假通过，先跑 npm run build）' }], warnings: [] };
  }
  const pending = new Map();

  for (const file of files) {
    const html = fs.readFileSync(file, 'utf8');
    const rel = path.relative(distDir, file).replace(/\\/g, '/');

    /*
     * 资源引用：断图/断 CSS/断 script 曾经真实发生过（构建期用 dev 缓存时），
     * 只查 href 会漏掉。统一扫 src / href / srcset（兼容单双引号），按文件存在性判。
     */
    const refs = new Set();
    for (const m of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)) refs.add(m[1]);
    for (const m of html.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/g)) {
      for (const part of m[1].split(',')) refs.add(part.trim().split(/\s+/)[0]);
    }
    for (const raw of refs) {
      if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/#')) continue;
      // 锚点/非资源扩展名跳过，只查真实文件引用
      const target = raw.split('#')[0].split('?')[0];
      if (!target || !/\.[a-z0-9]{2,5}$/i.test(target)) continue;
      if (!fs.existsSync(path.join(distDir, target))) {
        // 图片/PDF 属各 app 的用户资产，缺失先告警；
        // REQUIRE_REAL_CONTENT=1 发布闸门升级为错误（与 validate-content 一致）。
        if (/\.(?:webp|png|ico|jpe?g|gif|pdf)$/i.test(target) && process.env.REQUIRE_REAL_CONTENT !== '1') {
          warnings.push({ file: rel, msg: '资源不存在：' + target });
        } else {
          errors.push({ file: rel, msg: '资源不存在：' + target });
        }
      }
    }

    for (const match of html.matchAll(/href="([^"]+)"/g)) {
      const raw = match[1];
      if (
        !raw.startsWith('/') ||
        raw.startsWith('//') ||
        raw.startsWith('/#')
      ) {
        continue;
      }

      const target = raw.split('#')[0].split('?')[0];
      if (target === '') continue;

      /* 资源型链接已由上面的 img / link 扫描覆盖，这里跳过，避免同一文件报两次 */
      if (/\.(css|js|png|jpe?g|webp|svg|ico|pdf|xml|txt)$/i.test(target)) continue;

      if (exists(distDir, target)) continue;

      // 去掉语言前缀还原成语言无关路径，用于匹配待建清单（与配对检查同源）
      const bare = parsePath(target).path;
      const normalized = bare.endsWith('/') ? bare : `${bare}/`;
      if (PENDING_ROUTES.has(normalized)) {
        pending.set(target, (pending.get(target) ?? 0) + 1);
      } else {
        errors.push({ file: rel, msg: `站内链接目标不存在：${target}` });
      }
    }
  }

  // 同一待建路由会在每页的导航/页脚重复出现，按目标聚合，避免刷屏
  for (const [target, count] of pending) {
    warnings.push({ file: '(导航/页脚)', msg: `待建页面 ${target}，共 ${count} 处引用` });
  }

  errors.push(...checkLocaleParity(distDir, files));

  return { errors, warnings, files: files.length };
}

function report(distDir) {
  const { errors, warnings, files } = checkLinks(distDir);

  if (warnings.length > 0) {
    console.log(`\n[链接检查] 待建页面（${warnings.length}）`);
    for (const { file, msg } of warnings) console.log(`  ${file}\n    ${msg}`);
  }

  if (errors.length > 0) {
    console.error(`\n[链接检查] 断链（${errors.length}）`);
    for (const { file, msg } of errors) console.error(`  ${file}\n    ${msg}`);
    process.exit(1);
  }

  console.log(`\n[链接检查] 通过，检查 ${files} 个 HTML 文件。`);
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  report(cliAppContext().distDir);
}
