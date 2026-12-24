/**
 * 型号旧路径 301 检查（静态 + 实际 HTTP）。
 *
 * 用法：
 *   npm run build
 *   npm run check:redirects                                 # 只检查 dist/_redirects 与目标产物
 *   npx wrangler pages dev dist --port 8788                 # 另开终端
 *   npm run check:redirects -- --base http://127.0.0.1:8788
 *
 * 检查内容：
 *   1. 每个已发布型号 × LOCALES × 带/不带斜杠，都在 dist/_redirects 里有精确 301；
 *   2. 目标扁平路径在 dist 下有 index.html；
 *   3. 传 --base 时，逐条请求：旧路径 301 → Location 正确 → 跟随 200 → canonical 为扁平 URL。
 *
 * 退出码 1 表示有缺失、冲突或跳转异常；不要用 `dist/` 手工修补代替重新构建。
 */
import fs from 'node:fs';
import path from 'node:path';
import { cliAppContext, loadIndustry } from './shared/app-context.mjs';
import { MARKER, expectedRules } from './model-redirects.mjs';

const ctx = cliAppContext();
const INDUSTRY = (await loadIndustry(ctx)).INDUSTRY;
const root = ctx.appRoot;
const dist = path.join(root, 'dist');
const redirectsFile = path.join(dist, '_redirects');
const base = (() => {
  const index = process.argv.indexOf('--base');
  return index !== -1 ? process.argv[index + 1] : process.env.BASE_URL;
})();

if (!fs.existsSync(redirectsFile)) {
  console.error('[redirects] 缺少 dist/_redirects，请先运行 npm run build');
  process.exit(1);
}

/** 期望规则由行业配置派生，与生成脚本同源 */
const expected = new Map(expectedRules(ctx, INDUSTRY));

/** 实际规则：只取构建生成的 301 块，不把 public/_redirects 的 404 规则算进来 */
const lines = fs.readFileSync(redirectsFile, 'utf8').split(/\r?\n/);
const markerIdx = lines.findIndex((line) => line.startsWith(MARKER));
const actual = new Map();
for (const line of markerIdx >= 0 ? lines.slice(markerIdx + 1) : []) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const [from, to, code] = trimmed.split(/\s+/);
  if (code !== '301') continue;
  actual.set(from, to);
}

const problems = [];
for (const [source, target] of expected) {
  if (!actual.has(source)) {
    problems.push(`缺少规则：${source} → ${target}`);
    continue;
  }
  if (actual.get(source) !== target) {
    problems.push(`目标错误：${source} → ${actual.get(source)}，应为 ${target}`);
    continue;
  }
  const targetFile = path.join(dist, target.replace(/^\//, ''), 'index.html');
  if (!fs.existsSync(targetFile)) {
    problems.push(`目标产物不存在：${target}`);
  }
}
for (const source of actual.keys()) {
  if (!expected.has(source)) problems.push(`多余规则：${source}`);
}

const summary = {
  migrations: INDUSTRY.migrations.length,
  expected: expected.size,
  actual: actual.size,
  staticFailures: problems.length,
  http: base ? { base, checked: 0, failures: [] } : null,
};

// noindex=true 时站点不输出 canonical（与 SEO 规则一致），实跳检查只校验 301→200，跳过 canonical 断言。
const siteJsonPath = path.join(ctx.contentDir, 'config', 'site.json');
const noindex = fs.existsSync(siteJsonPath)
  ? JSON.parse(fs.readFileSync(siteJsonPath, 'utf8')).noindex === true
  : false;
if (base && noindex) console.log('[redirects] noindex=true：实跳检查跳过 canonical 断言（仅校验 301→200）。');

if (base) {
  for (const [source, target] of expected) {
    const first = await fetch(base + source, { redirect: 'manual' });
    const location = first.headers.get('location');
    if (first.status !== 301 || location !== target) {
      problems.push(`HTTP ${source}: ${first.status} ${location ?? '(no location)'}`);
      continue;
    }

    const followed = await fetch(base + source, { redirect: 'follow' });
    // Cloudflare Pages 会把最终路径 3xx 归一到带尾斜杠版本；比较时忽略尾斜杠差异
    const norm = (p) => p.replace(/\/+$/, '') || '/';
    if (followed.status !== 200 || norm(new URL(followed.url).pathname) !== norm(target)) {
      problems.push(`HTTP 跟随 ${source}: ${followed.status} ${followed.url}`);
      continue;
    }

    if (!noindex) {
      const html = await followed.text();
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      // 站点域名由 astro.config.mjs 的 site 决定；这里只校验 canonical 的路径部分是扁平目标
      const canonicalPath = canonical ? new URL(canonical).pathname : null;
      if (canonicalPath !== target) {
        problems.push(`canonical ${source}: ${canonical ?? '(missing)'}，路径应为 ${target}`);
        continue;
      }
    }
    summary.http.checked += 1;
  }
}

console.log(JSON.stringify(summary, null, 2));
if (problems.length > 0) {
  for (const problem of problems.slice(0, 10)) console.error(`[redirects] ${problem}`);
  console.error(`[redirects] 未通过：${problems.length} 项问题`);
  process.exit(1);
}
console.log(`[redirects] 通过：${expected.size} 条规则${base ? `，${summary.http.checked} 条实际跳转` : ''}。`);
