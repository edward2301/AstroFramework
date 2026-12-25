import { defineConfig } from '@playwright/test';

/**
 * 五类核心模板 × 双视口的结构契约（页面可达 / 唯一 h1 / 无横向溢出）。
 * 不做截图对比：视觉未定稿阶段基准会频繁失效，像素级回归待定稿后再引入。
 * 目标 app 由 APP env 决定（默认 industry）；需先构建该 app，webServer 只负责起对应预览。
 * VISUAL_BASE_URL 存在时不拉起 webServer。
 */
const app = process.env.APP ?? 'industry';

export default defineConfig({
  testDir: './visual',
  fullyParallel: true,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: process.env.VISUAL_BASE_URL ?? 'http://localhost:4321',
    trace: 'retain-on-failure',
    // 本地默认复用已安装的 Edge（check-layout 也依赖它），免去下载 Chromium；
    // 无 Edge 的环境可设 PLAYWRIGHT_BROWSER=chromium 并先 npx playwright install chromium。
    ...(process.env.PLAYWRIGHT_BROWSER ? {} : { channel: 'msedge' as const }),
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: process.env.VISUAL_BASE_URL
    ? undefined
    : {
        command: `npm run preview -- --app ${app}`,
        url: 'http://localhost:4321',
        reuseExistingServer: !process.env.CI,
        cwd: '../..',
        timeout: 60_000,
      },
});
