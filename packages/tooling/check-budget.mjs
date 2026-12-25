#!/usr/bin/env node
/**
 * 性能预算检查（本地工具，默认只告警不阻断）。
 *
 * 读取构建产物 dist/，统计每个 HTML 页面的：
 *   - HTML 体积
 *   - 本地图片总重（img src / og:image）
 *   - 本地脚本体积（gzip 后）
 *   - 本地请求数（css/js/图片）
 *
 * 阈值按模板分别设定（见 docs/运营与指标.md §5）：目录页与详情页的合理请求数
 * 差异很大，统一阈值会造成大量误报。传 --strict 时超阈值退出码 1；
 * 传 --by-template 只输出按模板汇总，便于校准阈值。
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { cliAppContext } from './shared/app-context.mjs';

const DIST = cliAppContext().distDir;
// 阈值是「异常增长」的护栏，不是精确配额。2026-12 校准：industry 数项（home/detail/
// downloads 的图片、listing 的 html、404 的请求数）已达旧阈值 82–91%，按当前峰值
// 约 1.3 倍放宽，避免正常内容增长就误报；各 app 共用同一组阈值。发布前手动 `--strict` 阻断。
const BUDGETS = {
  home: { htmlBytes: 60 * 1024, imageBytes: 560 * 1024, jsGzipBytes: 20 * 1024, requests: 50 },
  listing: { htmlBytes: 160 * 1024, imageBytes: 320 * 1024, jsGzipBytes: 20 * 1024, requests: 130 },
  category: { htmlBytes: 60 * 1024, imageBytes: 150 * 1024, jsGzipBytes: 20 * 1024, requests: 55 },
  detail: { htmlBytes: 60 * 1024, imageBytes: 330 * 1024, jsGzipBytes: 20 * 1024, requests: 55 },
  downloads: { htmlBytes: 60 * 1024, imageBytes: 460 * 1024, jsGzipBytes: 20 * 1024, requests: 60 },
  article: { htmlBytes: 60 * 1024, imageBytes: 100 * 1024, jsGzipBytes: 20 * 1024, requests: 45 },
  model: { htmlBytes: 60 * 1024, imageBytes: 80 * 1024, jsGzipBytes: 20 * 1024, requests: 40 },
  quote: { htmlBytes: 60 * 1024, imageBytes: 80 * 1024, jsGzipBytes: 20 * 1024, requests: 40 },
  '404': { htmlBytes: 60 * 1024, imageBytes: 80 * 1024, jsGzipBytes: 20 * 1024, requests: 40 },
  other: { htmlBytes: 60 * 1024, imageBytes: 300 * 1024, jsGzipBytes: 20 * 1024, requests: 60 },
};

/** 由产物相对路径判定版式；zh/ 前缀不影响版式归属。 */
export function templateOf(rel) {
  const p = rel.replace(/\\/g, '/').replace(/^zh\//, '');
  if (p === '404.html' || p.startsWith('404/')) return '404';
  if (p === 'index.html') return 'home';
  if (p === 'contact/quote/index.html') return 'quote';
  if (p === 'resources/downloads/index.html') return 'downloads';
  if (/^resources\/(faq|guides)\/[^/]+\/index\.html$/.test(p)) return 'article';
  if (/^products\/category-[^/]+\/index\.html$/.test(p)) return 'category';
  if (/^products\/[^/]+\/index\.html$/.test(p)) return 'model';
  if (/^(applications|case-studies|resources)\/[^/]+\/index\.html$/.test(p)) return 'detail';
  if (/^[^/]+\/index\.html$/.test(p)) return 'listing';
  return 'other';
}

if (!fs.existsSync(DIST)) {
  console.error('[budget] 找不到 dist/，请先 npm run build');
  process.exit(1);
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const htmlFiles = walk(DIST).filter((f) => f.endsWith('.html'));
if (htmlFiles.length === 0) {
  console.error('[budget] dist/ 中没有 HTML 页面');
  process.exit(1);
}

const gzipSize = (buf) => zlib.gzipSync(buf).length;
const localAssetPath = (ref) => {
  if (!ref || /^https?:|^\/\//.test(ref) || ref.startsWith('data:')) return null;
  const clean = ref.split(/[?#]/)[0];
  if (!clean) return null;
  const rel = clean.startsWith('/') ? clean.slice(1) : clean;
  return path.join(DIST, rel);
};

const rows = [];
let failures = 0;

for (const file of htmlFiles) {
  const html = fs.readFileSync(file);
  const text = html.toString('utf8');
  const refs = [
    ...text.matchAll(/(?:src|href)="([^"]+)"/g),
    ...text.matchAll(/<meta[^>]+content="([^"]+\.(?:webp|png|jpg|jpeg))"/gi),
  ].map((m) => m[1]);

  const assets = [...new Set(refs.map(localAssetPath).filter(Boolean))].filter((p) =>
    fs.existsSync(p)
  );

  const images = assets.filter((p) => /\.(webp|png|jpe?g|gif|svg)$/i.test(p));
  const scripts = assets.filter((p) => p.endsWith('.js'));

  const metrics = {
    htmlBytes: html.length,
    imageBytes: images.reduce((sum, p) => sum + fs.statSync(p).size, 0),
    jsGzipBytes: scripts.reduce((sum, p) => sum + gzipSize(fs.readFileSync(p)), 0),
    requests: assets.length,
  };

  const rel = path.relative(DIST, file);
  const template = templateOf(rel);
  const budget = BUDGETS[template] ?? BUDGETS.other;
  const over = Object.entries(budget).filter(([key, max]) => metrics[key] > max);
  if (over.length) failures++;
  rows.push({ file: rel, template, metrics, over });
}

const fmt = (n) => `${(n / 1024).toFixed(1)}KB`;
const summary = new Map();
for (const row of rows) {
  if (!summary.has(row.template)) {
    summary.set(row.template, { count: 0, over: 0, maxHtml: 0, maxImg: 0, maxReq: 0 });
  }
  const s = summary.get(row.template);
  s.count++;
  if (row.over.length) s.over++;
  s.maxHtml = Math.max(s.maxHtml, row.metrics.htmlBytes);
  s.maxImg = Math.max(s.maxImg, row.metrics.imageBytes);
  s.maxReq = Math.max(s.maxReq, row.metrics.requests);
}

const byTemplateOnly = process.argv.includes('--by-template');
if (!byTemplateOnly) {
  console.log('[budget] 页面预算（按模板阈值，见 docs/运营与指标.md §5）');
  rows.sort((a, b) => b.metrics.htmlBytes - a.metrics.htmlBytes);
  for (const row of rows.slice(0, 15)) {
    const m = row.metrics;
    const flag = row.over.length ? ` 超预算: ${row.over.map(([k]) => k).join(',')}` : '';
    console.log(
      `  ${row.file.padEnd(45)} ${row.template.padEnd(8)} html=${fmt(m.htmlBytes)} img=${fmt(m.imageBytes)} js(gzip)=${fmt(m.jsGzipBytes)} req=${m.requests}${flag}`
    );
  }
  if (rows.length > 15) console.log(`  ...另有 ${rows.length - 15} 页`);
}

console.log('[budget] 按模板汇总（阈值 html/img/req）：');
for (const [template, s] of [...summary].sort((a, b) => a[0].localeCompare(b[0]))) {
  const b = BUDGETS[template];
  console.log(
    `  ${template.padEnd(8)} 页数=${String(s.count).padStart(3)} 超预算=${String(s.over).padStart(3)}` +
      ` 最大 html=${fmt(s.maxHtml)}/${fmt(b.htmlBytes)} img=${fmt(s.maxImg)}/${fmt(b.imageBytes)} req=${s.maxReq}/${b.requests}`
  );
}

console.log(`[budget] ${rows.length} 页中 ${failures} 页超预算（按模板阈值）`);

if (process.argv.includes('--strict') && failures > 0) process.exit(1);
