#!/usr/bin/env node
/**
 * 新 App 自动化验收：在临时沙盒仓库里用生成器创建一个测试 App，
 * 校验生成结果与回滚行为，不写入正式 `apps/`、不污染真实工作区。
 *
 * 由 CI 的 checks job 执行；退出码 1 = 生成器/模板/权限配置有缺陷。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from '@astro-framework/core/app-registry';
import { buildIndustry } from '@astro-framework/core/industry-loader';
import { generateApp, listIndustryTemplates } from './add-app.mjs';
import { checkAppConfig, parseWranglerToml } from './check-app-config.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TEST_ID = 'scaffold-check';
const ADMIN_SKILLS = [
  'add-app',
  'add-industry',
  'add-locale',
  'framework-arch',
  'deploy-ops',
  'doc-sync',
  'validate-fix',
];
const PLACEHOLDER_RE = /__APP_[A-Z0-9_]+__|__OTHER_APP_RULES__|__CONTACT_EMAIL__|__SITE_URL__|__PAGES_PROJECT__|__VERSION__/;
const COPY_SKIP = new Set(['dist', 'node_modules', '.astro']);

function copyApp(src, dest) {
  fs.cpSync(src, dest, {
    recursive: true,
    filter: (from) => !COPY_SKIP.has(path.basename(from)),
  });
}

function createSandbox(repoRoot) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'check-new-app-'));
  const copyFile = (rel) => {
    const from = path.join(repoRoot, rel);
    if (!fs.existsSync(from)) return;
    const to = path.join(sandbox, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  };
  copyFile('package.json');
  copyFile('package-lock.json');
  copyFile('packages/core/src/app-registry.ts');
  for (const app of APPS) {
    copyApp(path.join(repoRoot, app.dir), path.join(sandbox, app.dir));
  }
  return sandbox;
}

function walkTextFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTextFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function assert(condition, message, issues) {
  if (!condition) issues.push(message);
}

function checkTemplates(repoRoot, issues) {
  const templatesDir = path.join(repoRoot, 'packages/tooling/app-templates');
  const templates = listIndustryTemplates();
  for (const required of ['industrial', 'beauty']) {
    assert(templates.includes(required), `行业模板缺少 ${required}`, issues);
  }
  for (const tpl of templates) {
    const dir = path.join(templatesDir, 'industries', tpl);
    const infoPath = path.join(dir, 'industry.json');
    if (!fs.existsSync(infoPath)) {
      issues.push(`模板 ${tpl} 缺少 industry.json`);
      continue;
    }
    let info;
    try {
      info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
    } catch (error) {
      issues.push(`模板 ${tpl}/industry.json 不是合法 JSON：${error instanceof Error ? error.message : error}`);
      continue;
    }
    assert(info.id === tpl, `模板 ${tpl}/industry.json 的 id「${info.id}」与目录名不一致`, issues);
    const verticalRel = info.verticalConfig ?? 'vertical.json';
    const verticalPath = path.join(dir, verticalRel);
    if (!fs.existsSync(verticalPath)) {
      issues.push(`模板 ${tpl} 缺少 ${verticalRel}`);
      continue;
    }
    try {
      const verticalText = fs.readFileSync(verticalPath, 'utf8').split('__APP_ID__').join(TEST_ID);
      const parsed = buildIndustry(JSON.parse(verticalText));
      assert(Boolean(parsed.id), `模板 ${tpl} 的 ${verticalRel} 缺少有效 id`, issues);
      assert(
        parsed.placeholders.every((p) => p.file.startsWith(`apps/${TEST_ID}/`)),
        `模板 ${tpl} 的占位路径未指向生成 App`,
        issues
      );
    } catch (error) {
      issues.push(`模板 ${tpl}/${verticalRel} 无法通过行业配置加载：${error instanceof Error ? error.message : error}`);
    }
    for (const rel of ['README.md', 'seed/dict/common.json', 'seed/dict/domain.json', 'seed/data/about/about.json']) {
      assert(fs.existsSync(path.join(dir, rel)), `模板 ${tpl} 缺少 ${rel}`, issues);
    }
  }
  return templates;
}

/**
 * @param {{ repoRoot?: string, log?: (line: string) => void }} [options]
 * @returns {{ ok: boolean, issues: string[], template: string }}
 */
export function checkNewApp({ repoRoot = REPO_ROOT, log = (line) => console.log(line) } = {}) {
  const issues = [];
  const templates = checkTemplates(repoRoot, issues);
  const template = templates.includes('industrial') ? 'industrial' : templates[0];
  if (!template) {
    issues.push('没有可用的行业模板');
    return { ok: false, issues, template: '' };
  }

  const sandbox = createSandbox(repoRoot);
  try {
    // 1) 生成新 App；lockfile 用本地同步函数更新，避免沙盒里跑 npm 网络操作
    const result = generateApp({
      repoRoot: sandbox,
      apps: APPS,
      id: TEST_ID,
      name: 'Scaffold Check',
      template,
      dryRun: false,
      log: () => {},
      updateLockfile: (root) => {
        const lockPath = path.join(root, 'package-lock.json');
        const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        const appPkg = JSON.parse(fs.readFileSync(path.join(root, `apps/${TEST_ID}/package.json`), 'utf8'));
        lock.packages[`apps/${TEST_ID}`] = { name: appPkg.name, version: appPkg.version };
        fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
      },
    });
    const app = result.app;
    const appRoot = path.join(sandbox, `apps/${TEST_ID}`);

    // 2) AppDef 字段完整、路径存在、project 名唯一 + 配置一致性
    for (const key of [
      'id',
      'packageName',
      'dir',
      'srcDir',
      'publicDir',
      'functionsDir',
      'contentDir',
      'industryConfig',
      'wranglerConfig',
      'pagesProject',
      'distDir',
    ]) {
      assert(typeof app[key] === 'string' && app[key].length > 0, `生成的 AppDef 缺少 ${key}`, issues);
    }
    assert(app.id === TEST_ID, `生成的 AppDef id 应为 ${TEST_ID}`, issues);
    assert(app.pagesProject === TEST_ID, `生成的 AppDef pagesProject 应为 ${TEST_ID}`, issues);
    assert(!APPS.some((a) => a.pagesProject === app.pagesProject), '生成的 pagesProject 与既有 App 冲突', issues);
    for (const rel of [
      'package.json',
      'tsconfig.json',
      'astro.config.mjs',
      'wrangler.toml',
      'opencode.json',
      'src/content.config.ts',
      'content/config/vertical.json',
      'content/config/site.json',
      'content/config/organization.json',
      'content/dict/common.json',
      'content/dict/domain.json',
      'functions/api/inquiry.ts',
      'public/_headers',
      'public/_redirects',
    ]) {
      assert(fs.existsSync(path.join(appRoot, rel)), `生成结果缺少 ${rel}`, issues);
    }
    for (const dir of ['models', 'categories', 'applications', 'cases', 'guides', 'faqs', 'downloads']) {
      assert(fs.existsSync(path.join(appRoot, 'content/data', dir)), `生成结果缺少 content/data/${dir}`, issues);
    }
    const lock = JSON.parse(fs.readFileSync(path.join(sandbox, 'package-lock.json'), 'utf8'));
    assert(
      lock.packages?.[`apps/${TEST_ID}`]?.name === `@astro-framework/${TEST_ID}`,
      `package-lock.json 缺少 apps/${TEST_ID} workspace 条目`,
      issues
    );
    const configIssues = checkAppConfig({ repoRoot: sandbox, apps: [...APPS, app] });
    for (const issue of configIssues) issues.push(`check-app-config：${issue}`);

    // 3) workspace 名称
    const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
    assert(pkg.name === `@astro-framework/${TEST_ID}`, `package.json name 应为 @astro-framework/${TEST_ID}`, issues);

    // 4) wrangler.toml
    const wrangler = parseWranglerToml(fs.readFileSync(path.join(appRoot, 'wrangler.toml'), 'utf8'));
    assert(wrangler.top.name === TEST_ID, `wrangler.toml name 应为 ${TEST_ID}`, issues);
    assert(wrangler.top.pages_build_output_dir === 'dist', 'wrangler.toml pages_build_output_dir 应为 dist', issues);
    assert(wrangler.d1Bindings.length === 1, 'wrangler.toml 必须有且只有一份 D1 绑定', issues);
    const d1 = wrangler.d1Bindings[0] ?? {};
    assert(d1.binding === 'DB', 'wrangler.toml D1 binding 应为 DB', issues);
    assert(
      d1.database_id === '00000000-0000-0000-0000-000000000000',
      'wrangler.toml D1 database_id 必须是全零占位',
      issues
    );

    // 5) opencode.json 权限：拒绝所有其它 App、不拒绝自己；既有 App 也拒绝新 App
    const newConfig = JSON.parse(fs.readFileSync(path.join(appRoot, 'opencode.json'), 'utf8'));
    const editRules = (cfg) => (cfg.permissions ?? []).filter((r) => r.action === 'edit');
    const newEdit = editRules(newConfig);
    for (const other of APPS) {
      assert(
        newEdit.some((r) => r.resource === `**/apps/${other.id}/**` && r.effect === 'deny'),
        `新 App opencode.json 未拒绝 **/apps/${other.id}/**`,
        issues
      );
      assert(
        newEdit.some((r) => r.resource === `../${other.id}/**` && r.effect === 'deny'),
        `新 App opencode.json 未拒绝 ../${other.id}/**`,
        issues
      );
    }
    assert(
      !newEdit.some((r) => r.resource.includes(`**/apps/${TEST_ID}/**`) || r.resource.includes(`../${TEST_ID}/**`)),
      '新 App opencode.json 不应拒绝自己',
      issues
    );
    assert(
      (newConfig.permissions ?? []).some(
        (r) => r.action === 'external_directory' && r.resource === '*' && r.effect === 'ask'
      ),
      '新 App opencode.json 缺少 external_directory ask',
      issues
    );
    for (const resource of [
      '**/packages/**',
      '.opencode/**',
      '**/.opencode/**',
      '.claude/**',
      '**/.claude/**',
      'opencode.json',
      '**/opencode.json',
      'opencode.jsonc',
      '**/opencode.jsonc',
      'AGENTS.md',
      '**/AGENTS.md',
      '**/.github/**',
      '**/docs/**',
      '**/ops/**',
      '**/templates/**',
      '**/.vscode/**',
    ]) {
      assert(
        newEdit.some((r) => r.resource === resource && r.effect === 'deny'),
        `新 App opencode.json 缺少共享边界拒绝规则 ${resource}`,
        issues
      );
    }
    const newSkills = (newConfig.permissions ?? [])
      .filter((r) => r.action === 'skill' && r.effect === 'deny')
      .map((r) => r.resource)
      .sort();
    assert(
      JSON.stringify(newSkills) === JSON.stringify([...ADMIN_SKILLS].sort()),
      '新 App opencode.json 的 skill deny 清单不完整',
      issues
    );
    for (const existing of APPS) {
      const cfgPath = path.join(sandbox, existing.dir, 'opencode.json');
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      const edits = editRules(cfg);
      assert(
        edits.some((r) => r.resource === `**/apps/${TEST_ID}/**` && r.effect === 'deny') &&
          edits.some((r) => r.resource === `../${TEST_ID}/**` && r.effect === 'deny'),
        `既有 App ${existing.id} 的 opencode.json 未拒绝新 App ${TEST_ID}`,
        issues
      );
    }

    // 6) content.config.ts 引用共享 Schema 且内容根指向当前 App
    const contentConfigPath = path.join(appRoot, 'src/content.config.ts');
    const contentConfig = fs.readFileSync(contentConfigPath, 'utf8');
    assert(
      contentConfig.includes('@astro-framework/content/schema') && contentConfig.includes('createSchema'),
      'content.config.ts 未引用共享内容 Schema',
      issues
    );
    const relativeRoot = /new URL\(['"]\.\.\/content\/['"],\s*import\.meta\.url\)/.test(contentConfig);
    if (relativeRoot) {
      const resolved = path.resolve(path.dirname(contentConfigPath), '../content');
      assert(
        resolved === path.join(appRoot, 'content'),
        `content.config.ts 的内容根解析为 ${resolved}，未指向当前 App 内容目录`,
        issues
      );
    } else {
      assert(
        contentConfig.includes(`apps/${TEST_ID}/content`),
        'content.config.ts 的内容根未指向当前 App',
        issues
      );
    }

    // 7) 生成文件不残留占位符
    for (const file of walkTextFiles(appRoot)) {
      if (!/\.(ts|tsx|mts|cts|js|mjs|cjs|astro|json|css|md|txt|html|toml|svg)$/.test(file)) continue;
      const text = fs.readFileSync(file, 'utf8');
      const left = text.match(PLACEHOLDER_RE);
      if (left) issues.push(`${path.relative(sandbox, file)} 残留占位符 ${left[0]}`);
    }

    // 8) registry 只新增一条记录
    const registry = fs.readFileSync(path.join(sandbox, 'packages/core/src/app-registry.ts'), 'utf8');
    const matches = registry.match(new RegExp(`id:\\s*'${TEST_ID}'`, 'g')) ?? [];
    assert(matches.length === 1, `app-registry.ts 应只新增一条 ${TEST_ID} 记录（当前 ${matches.length}）`, issues);

    // 9) 回滚测试：生成中途失败时既有文件不变、目标目录与登记不残留
    const tracked = [
      'packages/core/src/app-registry.ts',
      'package-lock.json',
      ...APPS.map((a) => `${a.dir}/opencode.json`),
    ];
    const before = new Map(tracked.map((rel) => [rel, fs.readFileSync(path.join(sandbox, rel), 'utf8')]));
    let rollbackThrew = false;
    try {
      generateApp({
        repoRoot: sandbox,
        apps: APPS,
        id: 'scaffold-fail',
        name: 'Scaffold Fail',
        template,
        log: () => {},
        updateLockfile: () => {
          throw new Error('intentional lockfile failure');
        },
      });
    } catch (error) {
      rollbackThrew = error instanceof Error && error.message.includes('intentional lockfile failure');
    }
    assert(rollbackThrew, '生成器回滚测试未按预期失败', issues);
    assert(!fs.existsSync(path.join(sandbox, 'apps/scaffold-fail')), '回滚后 apps/scaffold-fail 仍存在', issues);
    for (const [rel, content] of before) {
      const now = fs.readFileSync(path.join(sandbox, rel), 'utf8');
      if (now !== content) issues.push(`回滚后 ${rel} 未恢复原状`);
    }
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }

  if (issues.length) {
    for (const issue of issues) log(`  - ${issue}`);
    log(`[check-new-app] 失败：${issues.length} 个问题`);
    return { ok: false, issues, template };
  }
  log(`[check-new-app] 通过（沙盒生成 ${TEST_ID}，模板 ${template}，未污染正式 apps/）`);
  return { ok: true, issues: [], template };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const result = checkNewApp();
  if (!result.ok) process.exit(1);
}
