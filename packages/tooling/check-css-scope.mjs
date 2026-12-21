#!/usr/bin/env node
/**
 * 产物样式完整性检查：每个页面都必须带上它自己用到的组件样式。
 *
 * 为什么需要：Astro 把组件的 `<style>` 编译成带 `[data-astro-cid-x]` 作用域的规则，
 * 并把该 cid 写在组件元素上。页面模块 import 了哪个组件，哪份样式就进该页 CSS；
 * 反之，如果路由拆分/构建配置改错（例如把某个 Body 从页面文件的 import 里删掉，
 * 或产物里少写一个 `<link>`），元素上的 cid 就没有任何规则命中——页面照常 200、
 * 断链检查也照常通过，只是样式静默丢失。这类回归在桌面端可能只表现为间距不对，
 * 极难靠肉眼在 137 个页面里发现，所以做成机械判定。
 *
 * 判据：HTML 里出现的每个 cid，必须在该页「外链 `_astro/*.css`」或「内联 `<style>`」
 * 里出现过。只判存在性，不判样式内容——样式值本身的回归由 `check:layout` / 人工视觉走查负责。
 *
 * 边界：只覆盖带作用域的组件样式。整页没有任何 cid 时跳过（纯全局样式页面没有可判的信号），
 * 也不覆盖 `global.css` / `is:global` 的丢失——那类问题会让所有页面一起坏，肉眼可见。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliAppContext } from './shared/app-context.mjs';

const CID = /data-astro-cid-([a-z0-9]+)/g;

/** dist 内全部 HTML（目录式产物，递归） */
function walkHtml(dir) {
  const out = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
    }
  };
  walk(dir);
  return out;
}

function cidsIn(text) {
  const set = new Set();
  for (const match of text.matchAll(CID)) set.add(match[1]);
  return set;
}

/**
 * 检查一个 app 的产物。
 * @param {string} distDir 该 app 的 dist 目录
 * @returns {{ files: number, checked: number, failures: { file: string, msg: string }[] }}
 */
export function checkCssScope(distDir) {
  const astroDir = path.join(distDir, '_astro');
  const cssCache = new Map();
  const readCss = (name) => {
    if (!cssCache.has(name)) {
      const full = path.join(astroDir, name);
      cssCache.set(name, fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null);
    }
    return cssCache.get(name);
  };

  const files = walkHtml(distDir);
  const failures = [];
  let checked = 0;

  for (const file of files) {
    const html = fs.readFileSync(file, 'utf8');
    const used = cidsIn(html);
    if (used.size === 0) continue;
    checked += 1;

    const available = new Set();
    for (const href of html.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)) {
      const name = path.basename(href[1]);
      const css = readCss(name);
      if (css === null) {
        // 引用了不存在的样式文件：产物自相矛盾，直接算失败
        failures.push({ file, msg: `引用了不存在的样式文件 ${name}` });
        continue;
      }
      for (const cid of cidsIn(css)) available.add(cid);
    }
    for (const style of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
      for (const cid of cidsIn(style[1])) available.add(cid);
    }

    const missing = [...used].filter((cid) => !available.has(cid));
    if (missing.length > 0) {
      failures.push({ file, msg: `缺少作用域样式：${missing.join(', ')}` });
    }
  }

  return { files: files.length, checked, failures };
}

function report(distDir) {
  const { files, checked, failures } = checkCssScope(distDir);
  const prefix = path.basename(path.dirname(distDir));

  if (failures.length > 0) {
    console.error(`\n[样式检查] ${prefix}：${failures.length} 处缺少组件样式`);
    for (const { file, msg } of failures) {
      console.error(`  ${path.relative(distDir, file)}\n    ${msg}`);
    }
    process.exit(1);
  }

  console.log(`[样式检查] ${prefix}：通过，${files} 个 HTML（${checked} 个带作用域样式）。`);
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  report(cliAppContext().distDir);
}
