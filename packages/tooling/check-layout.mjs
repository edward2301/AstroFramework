/**
 * 全站布局体检（本地与 CI 同一套 Playwright 实现）。
 *
 * 对 dist 全部页面（含 /404/ 与 /zh/404/，不排除任何页面）自动测量：
 *  1. 空带：页头（或 404 的 site-header）下边线 → 首块可见内容 top，阈值 72px
 *  2. 横向溢出：scrollWidth > clientWidth（clientWidth 口径排除滚动条假象）
 *  3. 按钮审查：全部 .btn 文案非空、高度达标（sm≥40 / 默认≥44 / lg≥48）、
 *     主按钮为信号蓝实底；按设计隐藏的元素不计异常
 *
 * 用 Playwright chromium，不再依赖本机 Edge / CDP / 平台特有进程管理。
 * 运行前提：先 npm run build，再 npx playwright install chromium（CI 已自动安装）。
 *   npm run check:layout -- 390
 *   npm run check:layout -- --app beauty 1600
 * 退出码：发现异常 = 1，全绿 = 0，环境问题 = 2。
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { cliAppContext, stripAppArgs, APP_MARKER } from './shared/app-context.mjs';
import { collectPageRoutes } from './shared/routes.mjs';

const VIEWPORT = Number(stripAppArgs()[0] ?? 1600);
const PREVIEW_PORT = Number(process.env.PORT ?? 4323);
const BASE = `http://localhost:${PREVIEW_PORT}`;
const GAP_LIMIT = 72;
const IS_WIN = process.platform === 'win32';

const ctx = cliAppContext();
const DIST = ctx.distDir;
if (!existsSync(DIST)) {
  console.error('[check-layout] 没有 dist/ —— 先跑 npm run build 再体检。');
  process.exit(2);
}

function collectUrls() {
  return collectPageRoutes(DIST);
}

async function waitFor(url, label, ms = 30000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok || r.status === 404) return;
    } catch { /* 未就绪，继续等 */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`[check-layout] ${label} 未在 ${ms}ms 内就绪`);
}

function killTree(pid) {
  if (IS_WIN) spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(-pid, 'SIGKILL');
}

/** 复用 :4323 时先核对产物 marker，避免量到别的 app 或旧产物。 */
async function assertPreviewApp(appId) {
  const url = `${BASE}/${APP_MARKER}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (res.status === 404) {
    throw new Error(`preview 产物缺少 ${APP_MARKER}：该 dist 是旧版本，先重新 npm run build`);
  }
  if (!res.ok) throw new Error(`读取 ${url} 失败（HTTP ${res.status}）`);
  const marker = await res.json();
  if (marker.app !== appId) {
    throw new Error(
      `端口 ${PREVIEW_PORT} 上运行的是 ${marker.app} 的 preview（期望 ${appId}）——先停掉它，或用 PORT=<n> 换端口`
    );
  }
}

const spawned = [];
async function ensureServer(command, args, probe, label, { shell = false, cwd } = {}) {
  try {
    await fetch(probe);
    return null; // 已在运行，复用
  } catch { /* 需要拉起 */ }
  const child = spawn(command, args, { stdio: 'ignore', shell, cwd, detached: !IS_WIN });
  spawned.push(child);
  await waitFor(probe, label);
  return child;
}

let exitCode = 0;
let browser;
try {
  await ensureServer(
    'npx', ['astro', 'preview', '--port', String(PREVIEW_PORT)],
    `${BASE}/`, 'astro preview', { shell: true, cwd: ctx.appRoot }
  );
  await assertPreviewApp(ctx.app.id);

  // CI 用 Playwright 自带 chromium；本地也可用已安装的 Edge：PLAYWRIGHT_BROWSER=msedge
  const channel = process.env.PLAYWRIGHT_BROWSER === 'msedge' ? 'msedge' : undefined;
  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  const context = await browser.newContext({
    viewport: { width: VIEWPORT, height: VIEWPORT < 800 ? 844 : 1000 },
    deviceScaleFactor: VIEWPORT < 800 ? 2 : 1,
    isMobile: VIEWPORT < 800,
  });
  const page = await context.newPage();

  const flagged = [];
  for (const url of collectUrls()) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    const s = await page.evaluate(() => {
      const cw = document.documentElement.clientWidth;
      const overflow = document.documentElement.scrollWidth > cw;
      const ph = document.querySelector('.page-header');
      const site = document.querySelector('.site-header');
      const sec = ph ? ph.nextElementSibling : document.querySelector('main section');
      const container = sec ? sec.querySelector('.container') : null;
      const first = container
        ? [...container.children].find((c) => c.getBoundingClientRect().height > 0)
        : null;
      const code = document.querySelector('.code');
      const baseLine = ph
        ? ph.getBoundingClientRect().bottom
        : code && site ? site.getBoundingClientRect().bottom : null;
      const anchor = first ?? code;
      const gap =
        baseLine !== null && anchor ? Math.round(anchor.getBoundingClientRect().top - baseLine) : null;
      const btnProblems = [];
      for (const b of document.querySelectorAll('a.btn, button.btn')) {
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        const cls = [...b.classList].filter((c) => c.startsWith('btn--')).join(',');
        if (r.width === 0 || r.height === 0 || cs.display === 'none') continue;
        const text = b.textContent.trim();
        if (!text) btnProblems.push('空文案');
        const min = cls.includes('btn--sm') ? 40 : cls.includes('btn--lg') ? 48 : 44;
        if (Math.round(r.height) < min) btnProblems.push(`高度${Math.round(r.height)}<${min}:${text}`);
        if (cls.includes('btn--primary') && !b.closest('.site-header--overlay')) {
          const rgb = cs.backgroundColor.match(/\d+/g)?.slice(0, 3).join(',');
          if (rgb === '0,0,0' || rgb === '255,255,255') btnProblems.push('主按钮无蓝底:' + text);
        }
      }
      return { cw, overflow, gap, btnProblems, hasPageHeader: !!ph };
    });
    const band = s.gap !== null && s.gap > GAP_LIMIT;
    if (s.overflow || band || s.btnProblems.length) {
      flagged.push({ url, ...s, band });
      console.log(
        `!! ${url} | ${s.overflow ? `溢出(${s.cw}) ` : ''}${band ? `空带${s.gap}px ` : ''}${s.btnProblems.join('; ')}`
      );
    }
  }
  console.log(`\n[check-layout] ${VIEWPORT}px | 页面 ${collectUrls().length} | 异常 ${flagged.length}`);
  if (flagged.length) {
    for (const f of flagged) console.log(`FLAG ${f.url} gap=${f.gap} btn=${JSON.stringify(f.btnProblems)}`);
    exitCode = 1;
  }
} catch (error) {
  console.error(`[check-layout] ${error instanceof Error ? error.message : String(error)}`);
  if (process.env.DEBUG === '1' && error instanceof Error && error.stack) console.error(error.stack);
  exitCode = 2;
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const p of spawned) killTree(p.pid);
}
process.exit(exitCode);
