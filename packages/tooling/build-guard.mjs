/**
 * Astro 构建守卫。
 *
 * 目的：让 `astro build` 本身也经过域名/占位/询盘构建变量守卫、内容体检、文档对账、
 * 分语言 404 产物补齐、站内链接与样式完整性检查，而不是只在 `npm run build` 这一条路径上串联脚本。
 *
 * - build:start：域名/占位/询盘构建变量守卫 + validate-content.mjs + check-doc-sync.mjs（+ 可选 noindex 闸门），任一错误即抛出并中断构建
 * - build:done ：把 <前缀>/404/index.html 复制成 <前缀>/404.html（Cloudflare Pages 约定）、写型号旧路径 301、
 *               扫描 dist 中的站内链接与组件样式完整性，未登记的路由缺口直接失败
 *
 * 复制放在这里而不是部署脚本里：无论是本地 `npm run deploy`，
 * 还是 Cloudflare Pages 连接 Git 后执行 `npm run build`，产出的 dist/ 都可直接部署。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_MARKER, getAppContext } from './shared/app-context.mjs';
import { missingInquiryBuildVars } from './shared/inquiry-config.mjs';
import { localized404Prefixes } from './shared/routes.mjs';
import { checkLinks } from './check-links.mjs';
import { checkCssScope } from './check-css-scope.mjs';
import { appendModelRedirects } from './model-redirects.mjs';

/**
 * 域名守卫：CI 环境变量或显式要求时拒绝占位域名。
 *
 * 放在 build:start 而不是配置加载期：canonical/og:url/JSON-LD/sitemap 都依赖 site，
 * 带占位域名构建出来的产物不可发布；但 astro check / dev 不应因此失败，
 * 否则严格构建只能靠临时关掉 CI 变量绕过。
 */
/** 占位域名清单：canonical/og:url/JSON-LD/sitemap 依赖 site，带这些域名构建的产物不可发布 */
const PLACEHOLDER_HOSTS = ['example.com', 'localhost', 'yourdomain.com'];

/**
 * 询盘公开配置守卫：发布构建与 Cloudflare Pages 构建必须提供 site key。
 * 缺失时前端不渲染 widget，后端却会拒绝空 token，必须在构建期直接报错而不是上线后才发现。
 * 导出供契约测试直接覆盖严格/非严格分支；env 可注入，默认 process.env。
 */
export function assertInquiryBuildConfig(env = process.env) {
  const strict = env.CF_PAGES === '1' || env.REQUIRE_INQUIRY_READY === '1';
  if (!strict) return;
  const missing = missingInquiryBuildVars(env);
  if (missing.length) {
    throw new Error(
      `[build] 缺少询盘构建期变量：${missing.join(', ')}。前端没有 Turnstile widget 时服务端会拒绝所有提交。`
    );
  }
}

function assertRealDomain(site) {
  const strict = process.env.CI === 'true' || process.env.REQUIRE_REAL_DOMAIN === '1';
  const host = new URL(site).hostname;
  if (strict && PLACEHOLDER_HOSTS.some((h) => host === h || host.endsWith('.' + h))) {
    throw new Error(
      `[build] astro.config.mjs 的 site 仍是占位域名（${host}）。canonical、og:url、JSON-LD 与 sitemap 都依赖它，请先替换为真实域名。`
    );
  }
}

/**
 * 上线前占位内容检查：按行业配置的占位文件清单扫描（域名/公司/品牌等上线占位）。
 * 默认只告警；REQUIRE_REAL_DOMAIN=1（发布闸门）时升级为错误，与 REQUIRE_REAL_CONTENT 对称。
 * 范围：只判配置声明的上线占位文件。与 lib/seo/copy.ts 的 SEO 文本占位词
 * （标题/描述，仅告警）名近实异，勿合并。
 */
function assertNoPlaceholders(ctx, industry) {
  const strict = process.env.REQUIRE_REAL_DOMAIN === '1';
  // 占位内容规则来自行业配置；新行业可换成自己的示例身份
  const checks = industry.placeholders.map((p) => [p.file, new RegExp(p.pattern)]);
  for (const [rel, pattern] of checks) {
    const full = path.join(ctx.repoRoot, rel);
    if (!fs.existsSync(full)) {
      const msg = `[build] 占位内容规则指向的文件不存在：${rel}，请核对行业配置或补齐该文件`;
      if (strict) throw new Error(msg);
      console.warn(msg);
      continue;
    }
    const hit = fs.readFileSync(full, 'utf8').match(pattern);
    if (!hit) continue;
    const msg = `[build] ${rel} 含上线占位内容（${hit[0]}），发布前必须替换`;
    if (strict) throw new Error(msg);
    console.warn(msg);
  }
}

/**
 * noindex 闸门：仅 REQUIRE_NOINDEX_FALSE=1 时生效（发布闸门显式要求）。
 * 日常构建/普通 deploy 不默认阻断——当前站点仍是占位内容，默认 noindex=true 保护示例。
 * 发布前检查用本闸门替代原先内联的 node 断言，消除第二份实现。
 */
export function assertNoindexFalse(ctx) {
  if (process.env.REQUIRE_NOINDEX_FALSE !== '1') return;
  const file = path.join(ctx.contentDir, 'config', 'site.json');
  if (!fs.existsSync(file)) throw new Error(`[build] 找不到 ${file}，无法校验 noindex`);
  const site = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (site.noindex !== false) {
    throw new Error(`[build] ${file} 的 noindex 必须为 false（REQUIRE_NOINDEX_FALSE=1），当前为 ${JSON.stringify(site.noindex)}`);
  }
}

/**
 * 目标 app 由 astro.config.mjs 显式传入（每个 app 一份配置，静态 import 自己的 industry.config）。
 *
 * 为什么不在这里读 APP env 或动态 import：`astro build` 的钩子运行时 Vite 的
 * module runner 已关闭，钩子内的动态 import 会直接失败；读 env 又会让裸 `astro build`
 * 的其它 app 拿到默认 app 的配置。由配置传入是唯一同时满足『不依赖 env』与『能加载』的方式。
 */
export default function contentGuard({ site, app, industry } = {}) {
  const ctx = getAppContext(app);
  if (!industry?.placeholders) {
    throw new Error('[build] contentGuard 缺少 industry 配置，请从各 app 的 astro.config.mjs 传入 INDUSTRY');
  }
  return {
    name: 'content-guard',
    hooks: {
      'astro:build:start': () => {
        assertRealDomain(site);
        assertInquiryBuildConfig();
        assertNoPlaceholders(ctx, industry);
        assertNoindexFalse(ctx);
        for (const script of ['validate-content.mjs', 'check-doc-sync.mjs']) {
          execFileSync(process.execPath, [path.join(ctx.repoRoot, 'packages', 'tooling', script)], {
            cwd: ctx.appRoot,
            env: { ...process.env, APP: ctx.app.id },
            stdio: 'inherit',
          });
        }
      },

      'astro:build:done': ({ dir, logger }) => {
        const distDir = fileURLToPath(dir);

        // 本地工具（check:layout）用它确认 :4323 上的 preview 服务的确实是这个 app 的产物。
        // 只写在该 app 的 dist 里，不影响页面 HTML 与 SEO。
        // 注意：若以后用 .assetsignore 把它排除出上传，preview 也会读不到，check:layout 会拒绝运行
        // （取舍见 docs/开发框架设计.md §8.4）。
        fs.writeFileSync(
          path.join(distDir, APP_MARKER),
          JSON.stringify({ app: ctx.app.id }) + '\n',
          'utf8'
        );

        // Pages 按目录就近查找 404.html；Astro 的目录式产物是 404/index.html。
        // 逐语言派生前缀（路由单一来源在 shared/routes.mjs），新增语言时这里无需改动。
        for (const prefix of localized404Prefixes()) {
          const src = path.join(distDir, prefix, '404', 'index.html');
          if (!fs.existsSync(src)) {
            throw new Error(`[404] 缺少 ${src}，该语言的 404 产物未生成`);
          }
          fs.copyFileSync(src, path.join(distDir, prefix, '404.html'));
        }

        // 型号旧路径 301：/products/<品类>/<型号>/ → /products/<型号>/
        // 规则由内容文件生成，写到产物 _redirects；源文件 public/_redirects 不动。
        const redirects = appendModelRedirects(distDir, ctx, industry);
        if (redirects > 0) logger.info(`已写入 ${redirects} 条型号旧路径 301。`);

        const { errors, warnings, files } = checkLinks(distDir);

        for (const { file, msg } of warnings) {
          logger.warn(`${file} → ${msg}`);
        }

        if (errors.length > 0) {
          for (const { file, msg } of errors) {
            logger.error(`${file} → ${msg}`);
          }
          throw new Error(`[链接检查] 发现 ${errors.length} 条断链`);
        }

        logger.info(`链接检查通过，共 ${files} 个 HTML 文件。`);

        // 样式完整性：页面用到的组件 cid 必须在该页 CSS（外链或内联）里有规则。
        // 路由按版式拆分后，漏 import / 漏 link 不会报错，只会静默丢样式。
        const css = checkCssScope(distDir);
        if (css.failures.length > 0) {
          for (const { file, msg } of css.failures) {
            logger.error(`${path.relative(distDir, file)} → ${msg}`);
          }
          throw new Error(`[样式检查] 发现 ${css.failures.length} 处缺少组件样式`);
        }

        logger.info(`样式检查通过，共 ${css.files} 个 HTML（${css.checked} 个带作用域样式）。`);
      },
    },
  };
}
