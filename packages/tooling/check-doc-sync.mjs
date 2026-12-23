/**
 * 文档对账（doc-sync 的机械校验）。
 *
 * 只检查本仓真实踩过的漂移类型，不做通用文档质检：
 *  1. 随内容变化的数字计数写进文档（124 页 / 108 条）
 *  2. 依赖版本号写进文档（owner 是 package.json）
 *  3. public/_redirects 里的 trailingSlash 说明与 astro.config.mjs 不一致
 *  4. README / CODEBUDDY 命令表不是 上手指南 §2.2 的子集
 *  5. add-locale 预登记债回潮：路由测试/模板硬编码 zh-CN 或 locale === 'zh'
 *  6. 行业配置层文档指针缺失（换行业时找不到入口）
 *  7. 禁用 token 回潮（已删除的入口/已迁移的文件形态不得重现）
 *  8. ci.yml 的 matrix.app 与 app-registry 的 appIds() 不一致（新增/移除 app 漏改 CI）
 *  9. wrangler.toml 的 [vars] 声明了 Secret 同名键（同名 var 会替换并删除线上 Secret）
 * 10. release.yml 的 workflow_dispatch app 选项与 app-registry 的 appIds() 不一致
 * 11. release.yml 的默认 app 与 app-registry 的默认 app（defaultAppId()）不一致
 * 12. 生产验收清单 §6 回潮旧品牌/邮箱/电话/地址/迁移状态：该节只列路径与字段，值以 app config 为准
 * 13. ops/migrations/*.sql 的新增迁移未在 setup 脚本与 Cloudflare 运维 README 登记（新库初始化漏迁移）
 * 14. 当前文档把已废弃的 notify_failed 当作询盘业务状态（历史 migration 文件不在 docFiles，天然豁免）
 * 15. 核心文档的 markdown 相对链接指向不存在的文件（防 X01 类已删文档死链回归）
 *
 * 说明：每个 app 的 src/** 由 app 自己持有、自由设计，本脚本不做跨 app 的骨架/字节对齐校验。
 *
 * 退出码 1 = 有漂移；由 npm run check:docs 与 build-guard 共同调用。
 */
import { readFileSync, readdirSync, existsSync, globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DOC_BANNED_TOKENS } from './shared/deprecations.ts';
import { cliAppContext } from './shared/app-context.mjs';
import { findSecretVarConflicts } from './shared/secrets-hygiene.mjs';
import {
  findMatrixAppLine, findReleaseAppOptionsLine, findDefaultAppLine,
} from './shared/doc-sync-checks.mjs';

// app 清单事实源；check 8 用它校对 ci.yml 的矩阵镜像。
// 顶层 await 写法与 check-skills.mjs 一致（Node 24 类型擦除）。
const { appIds, defaultAppId } = await import('@astro-framework/core/app-registry');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// 文档对账是全局的；其中指向「当前 app 源码」的检查用默认 app 的目录（industry）。
const appPrefix = cliAppContext().app.dir + '/';
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const numberedLines = (rel) => read(rel).split(/\r?\n/);

const issues = [];
const report = (file, line, msg) => {
  issues.push(`${file}${line > 0 ? `:${line}` : ''} — ${msg}`);
};

// 技能目录可能新增，按目录枚举。docFiles 只收核心设计/指南与运维手册；
// 状态与任务台账类文档（如 docs/改进计划.md）由任务自身维护，不列入自动计数扫描。
const skillDir = path.join(root, '.codebuddy', 'skills');
const skillDocs = readdirSync(skillDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `.codebuddy/skills/${entry.name}/SKILL.md`)
  .filter((rel) => existsSync(path.join(root, rel)));

// rules/ 按目录枚举——新增规则文件自动纳入对账，无需改这里的清单。
const ruleDocs = globSync('.codebuddy/rules/*.md', { cwd: root });

const docFiles = [
  'README.md',
  'docs/上手指南.md',
  'docs/开发框架设计.md',
  'docs/共享代码边界.md',
  'ops/deploy/cloudflare/README.md',
  '.codebuddy/CODEBUDDY.md',
  ...ruleDocs,
  ...skillDocs,
];

// 1) 内容计数：两位数以上 + 页/条/个…。个位数多为机制条数（如「2+2 条规则」），不算内容计数；
//    404/301 等是 HTTP 状态码，不是计数。
const COUNT = /(\d{2,})\s*(页|条|个页面|个用例|个组件|个集合)/g;
const HTTP_CODES = new Set(['301', '302', '404', '500']);
for (const rel of docFiles) {
  numberedLines(rel).forEach((line, i) => {
    const hits = [...line.matchAll(COUNT)].filter((hit) => !HTTP_CODES.has(hit[1]));
    if (hits.length) {
      report(rel, i + 1, `硬编码计数 ${hits.map((hit) => hit[0]).join('、')}；改为指针（见 doc-sync「内容计数」owner）`);
    }
  });
}

// 2) 依赖版本：owner 是 package.json，文档只写指针。
const CARET_VERSION = /[~^]\d+\.\d+\.\d+/g;
for (const rel of docFiles) {
  numberedLines(rel).forEach((line, i) => {
    const hits = [...line.matchAll(CARET_VERSION)];
    if (hits.length) {
      report(rel, i + 1, `写死依赖版本 ${hits.map((hit) => hit[0]).join('、')}；改为「见 package.json」`);
    }
  });
}

// 3) trailingSlash 说明与配置一致。
const configMatch = read(`${appPrefix}astro.config.mjs`).match(/trailingSlash:\s*["']([^"']+)["']/);
if (configMatch) {
  const value = configMatch[1];
  numberedLines(`${appPrefix}public/_redirects`).forEach((line, i) => {
    if (/trailingSlash/.test(line) && !line.includes(`'${value}'`)) {
      report(`${appPrefix}public/_redirects`, i + 1, `与 astro.config.mjs 的 trailingSlash: '${value}' 不一致`);
    }
  });
}

// 4) 命令表镜像：README / CODEBUDDY 表格里出现的 npm run X 必须都能在 指南 §2.2 找到。
function commandsFrom(text) {
  const out = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trimStart().startsWith('|')) continue;
    for (const match of line.matchAll(/npm run ([\w:.-]+)/g)) out.add(match[1]);
  }
  return out;
}
const guideSection = read('docs/上手指南.md').match(/### 2\.2 命令([\s\S]*?)(?=\n### |\n## )/);
if (!guideSection) {
  issues.push('docs/上手指南.md — 找不到 §2.2 命令小节（owner）');
} else {
  const owner = commandsFrom(guideSection[1]);
  for (const rel of ['README.md', '.codebuddy/CODEBUDDY.md']) {
    for (const cmd of commandsFrom(read(rel))) {
      if (!owner.has(cmd)) report(rel, 0, `命令 npm run ${cmd} 不在 上手指南 §2.2（owner）里`);
    }
  }
}

// 5) add-locale 预登记债：全仓扫描硬编码语言判断，豁免有理由的视觉分支。
//    白名单按「文件 + 行号特征」豁免——HomeBody 的中英断行/hero 类名是视觉契约，非 i18n 债。
const I18N_DEBT_ALLOW = [
  { file: `${appPrefix}src/components/pages/HomeBody.astro`, match: /locale === '(zh|en)'/ }, // 视觉分支，见该文件注释
  { file: 'packages/core/src/routing.ts', match: /'zh-CN'/ }, // LOCALE_META 定义处，唯一事实源
  { file: 'packages/tooling/check-doc-sync.mjs', match: /zh-CN|locale\\s*===/ }, // 本扫描器自身的规则字符串
  { file: 'packages/tooling/validate-content.mjs', match: /locales\?\.\[locale\]\?\./ }, // 校验脚本直接读译文，非组件视图
];
const norm = (p) => p.replace(/\\/g, '/');
const i18nDebtFiles = globSync(`{${appPrefix}src,packages/tooling,packages/tests}/**/*.{astro,ts,mjs}`, { cwd: root });
for (const raw of i18nDebtFiles) {
  const rel = norm(raw);
  const lines = numberedLines(raw);
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/*')) return; // 注释里的历史说明
    const allowed = I18N_DEBT_ALLOW.some((a) => a.file === rel && a.match.test(line));
    if (allowed) return;
    if (/locale\s*===\s*'(zh|en)'\s*\?\s*['"]/.test(line)) {
      report(rel, i + 1, '标点/分隔符写死 locale === \'zh\'；改用 LOCALE_META[locale].colon / addressSeparator');
    }
    if (/'zh-CN'/.test(line)) {
      report(rel, i + 1, '硬编码 zh-CN；改用 LOCALE_META[locale].htmlLang');
    }
    if (/locales\?\.\[locale\]\?\./.test(line)) {
      report(rel, i + 1, '内联译文回落；改用 lib/content/localize.ts 的 xxxView()');
    }
  });
}

// 6) 行业配置层文档指针：配置结构新增后，设计文档必须保留指针，避免换行业时找不到入口。
const designDoc = read('docs/开发框架设计.md');
for (const token of [
  'IndustryConfig', 'add-industry', 'ModelStatus',
  'config-schema.ts', 'config/vertical.json', 'dict/domain.json',
  'sectionSources.ts', 'config/load.ts',
]) {
  if (!designDoc.includes(token)) {
    report('docs/开发框架设计.md', 0, `缺少行业配置层指针「${token}」`);
  }
}

// 7) 禁用 token 回潮：已删除的入口/已迁移的文件形态不得重新出现在文档或 skill。
//    含「已数据化」或删除线的历史说明豁免（framework-arch 的偏离记录）。
for (const rel of docFiles) {
  numberedLines(rel).forEach((line, i) => {
    if (/已数据化|~~/.test(line)) return;
    for (const rule of DOC_BANNED_TOKENS) {
      if (rule.re.test(line)) report(rel, i + 1, rule.msg);
    }
  });
}

// 8) CI 矩阵是 app 清单的镜像：新增/移除 app 时漏改 ci.yml 会让新 app 无人测试。
//    与 app-registry 的 appIds() 做集合完全相等（子集放行会漏掉「注册了但没进矩阵」）。
//    找不到矩阵行一律报错，避免 YAML 改格式后静默放过。
const ciRel = '.github/workflows/ci.yml';
if (!existsSync(path.join(root, ciRel))) {
  report(ciRel, 0, 'CI 工作流文件不存在，无法校验矩阵');
} else {
  const ciLines = numberedLines(ciRel);
  const found = findMatrixAppLine(ciLines);
  if (!found) {
    report(ciRel, 0, '找不到 matrix.app 数组行；矩阵格式变更后需同步本守卫');
  } else {
    const idx = found.idx;
    const actual = new Set(found.ids);
    const expected = new Set(appIds());
    const missing = [...expected].filter((id) => !actual.has(id));
    const extra = [...actual].filter((id) => !expected.has(id));
    if (missing.length || extra.length) {
      const parts = [];
      if (missing.length) parts.push(`缺少 [${missing.join(', ')}]（在矩阵补上）`);
      if (extra.length) parts.push(`多余 [${extra.join(', ')}]（已从 app-registry 移除，删掉）`);
      report(ciRel, idx + 1, `CI 矩阵 app 项与 appIds() 不一致：${parts.join('；')}`);
    }
  }
}

const registeredIds = appIds();
const wranglerFiles = registeredIds.map((id) => `apps/${id}/wrangler.toml`);
for (const rel of wranglerFiles) {
  const full = path.join(root, rel);
  if (!existsSync(full)) {
    report(rel, 0, 'wrangler.toml 不存在，无法校验 Secrets 绑定');
    continue;
  }
  for (const conflict of findSecretVarConflicts(readFileSync(full, 'utf8'))) {
    report(rel, conflict.line, `[vars] 不得声明 Secret 同名键 ${conflict.name}（会删除线上 Secret；改由 Pages Secrets + .dev.vars 管理）`);
  }
}

// 10) release.yml 的 app 选项也是 app 清单的镜像：新 app 漏登记则无法过发布闸门。
const releaseRel = '.github/workflows/release.yml';
const releaseLines = existsSync(path.join(root, releaseRel)) ? numberedLines(releaseRel) : [];
if (!releaseLines.length) {
  report(releaseRel, 0, 'release workflow 不存在，无法校验 app 选项');
} else {
  const found = findReleaseAppOptionsLine(releaseLines);
  if (!found) {
    report(releaseRel, 0, '找不到 workflow_dispatch 的 app options 数组；格式变更后需同步本守卫');
  } else {
    const idx = found.idx;
    const actual = new Set(found.ids);
    const expected = new Set(registeredIds);
    const missing = [...expected].filter((id) => !actual.has(id));
    const extra = [...actual].filter((id) => !expected.has(id));
    if (missing.length || extra.length) {
      const parts = [];
      if (missing.length) parts.push(`缺少 [${missing.join(', ')}]`);
      if (extra.length) parts.push(`多余 [${extra.join(', ')}]`);
      report(releaseRel, idx + 1, `release app 选项与 appIds() 不一致：${parts.join('；')}`);
    }
  }
}

// 11) release.yml 的默认 app 必须与 app-registry 的默认 app 一致。
const registryDefault = defaultAppId();
const defaultFound = findDefaultAppLine(releaseLines);
if (!defaultFound) {
  report(releaseRel, 0, 'release workflow 缺少 workflow_dispatch 的 app default');
} else if (defaultFound.value !== registryDefault) {
  report(releaseRel, 0, `release 默认 app「default: ${defaultFound.value}」与注册表默认「${registryDefault}」不一致`);
}

//     也不写「仍需执行迁移」这类会过期的状态（迁移是否已做须以目标库实测为准）。
//     这些 token 在模板占位符 / vertical.json 检测正则 / 测试夹具中是合法存在，
//     故只扫 production-acceptance.md，不做全局禁用。
const ACCEPTANCE_REL = 'docs/production-acceptance.md';
const STALE_ACCEPTANCE_TOKENS = [
  { re: /Example Industrial|Example Beauty/, msg: '§6 不得固化旧品牌名；品牌值以 app config 为准' },
  { re: /sales@example\.com|sales@aurea-beauty\.example/, msg: '§6 不得固化旧邮箱；邮箱值以 organization.json 为准' },
  { re: /\+86-000-0000-0000|\+86-574-0000-0000|88 Industrial Road/, msg: '§6 不得固化旧电话/地址；以 organization.json 为准' },
  // 旧迁移 0002/0003 已合并进 0001：§6 不得再引用其文件名，也不得写死「仍需执行 N」。
  { re: /仍需执行\s*`?\d+|0002_add_inquiry|0003_add_inquiry|migration\s*`?000[23]|`?000[23]`?\s*(已在|已执行)/, msg: '§6 不得写死迁移是否已执行的状态或引用已合并的旧迁移；改为核对目标库实测' },
];
if (existsSync(path.join(root, ACCEPTANCE_REL))) {
  numberedLines(ACCEPTANCE_REL).forEach((line, i) => {
    for (const { re, msg } of STALE_ACCEPTANCE_TOKENS) {
      if (re.test(line)) report(ACCEPTANCE_REL, i + 1, msg);
    }
  });
}

// 13) 迁移文件清单必须在 setup 脚本与 Cloudflare 运维 README 登记：防止新增迁移后新库初始化漏执行。
const migrationsDir = path.join(root, 'ops', 'migrations');
const migrationFiles = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
const setupRel = 'ops/setup-cloudflare.sh';
const cloudflareReadmeRel = 'ops/deploy/cloudflare/README.md';
const setupText = read(setupRel);
const cloudflareReadmeText = read(cloudflareReadmeRel);
for (const file of migrationFiles) {
  if (!setupText.includes(file)) {
    report(setupRel, 0, `迁移清单缺少 ${file}（ops/migrations 中存在但 setup 脚本未登记）`);
  }
  if (!cloudflareReadmeText.includes(file)) {
    report(cloudflareReadmeRel, 0, `迁移清单缺少 ${file}（§2 初始化命令未登记，新库会漏迁移）`);
  }
}

// 14) notify_failed 是旧状态，已拆为 status=new/replied/closed 与 notification_status=pending/submitted/failed/config_missing。
//     历史迁移文件（ops/migrations/**）不在 docFiles，天然豁免；当前运维文档不得再把它当业务状态。
for (const rel of docFiles) {
  numberedLines(rel).forEach((line, i) => {
    if (/notify_failed/.test(line)) {
      report(rel, i + 1, 'notify_failed 是已废弃的旧状态；改用 status=new/replied/closed 与 notification_status=pending/submitted/failed/config_missing（历史迁移见 ops/migrations）');
    }
  });
}

// 15) 核心文档的相对链接目标存在：防止 X01 类已删文档死链回归。
for (const rel of docFiles) {
  let inFence = false;
  numberedLines(rel).forEach((line, i) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const text = line.replace(/`[^`]*`/g, '');
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const href = m[1].trim();
      if (/^(https?:|mailto:|#)/.test(href) || href.includes('<')) continue;
      const target = href.split('#')[0];
      if (!target) continue;
      if (!existsSync(path.resolve(root, path.dirname(rel), target))) {
        report(rel, i + 1, `相对链接指向不存在的文件「${href}」`);
      }
    }
  });
}

if (issues.length) {
  console.error(`[文档对账] 发现 ${issues.length} 处漂移：`);
  for (const issue of issues) console.error(`  - ${issue}`);
  process.exit(1);
}
console.log('[文档对账] 通过');
