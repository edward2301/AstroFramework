/**
 * 架构边界守卫（只锁高信号、低误报的硬约束；不重复 check-doc-sync.mjs 职责）。
 *
 * 规则：
 *  1. packages 子包不得引用 apps 或 @astro-framework/<appId>
 *  2. 任一 app 不得引用另一个 app 的源码或内容
 *  3. packages/core 不得引用 astro 或 astro 前缀模块
 *  4. 各 app 的 src/components 下不得直接调用 getCollection / getEntry / getEntries
 *  5. 每个 packages 子包的 package.json exports 目标必须存在
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { appIds } from '@astro-framework/core/app-registry';
import { appForPackageSpecifier } from './shared/app-target.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APPS = new Set(appIds());
const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git', 'test-results']);
const NO_CONTENT_QUERIES = new Set(['getCollection', 'getEntry', 'getEntries']);
const issues = [];
const report = (rel, line, msg) => issues.push(`${rel}:${line} — ${msg}`);

const relOf = (abs) => path.relative(root, abs).replace(/\\/g, '/');
const appOf = (rel) => {
  const parts = rel.split('/');
  return parts[0] === 'apps' && APPS.has(parts[1]) ? parts[1] : null;
};
const packageOf = (rel) => {
  const parts = rel.split('/');
  return parts[0] === 'packages' ? parts[1] : null;
};

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.tmp-')) {
        walk(path.join(dir, entry.name), out);
      }
    } else if (/\.(ts|mts|cts|mjs|cjs|js|astro)$/.test(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

/** .astro 取 frontmatter 作为 TS 解析；其余按扩展名解析 */
function parseSource(abs, rel) {
  let text = readFileSync(abs, 'utf8');
  let lineOffset = 0;
  if (rel.endsWith('.astro')) {
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return null;
    lineOffset = text.slice(0, match.index + match[0].indexOf(match[1])).split(/\r?\n/).length - 1;
    text = match[1];
  }
  const kind = rel.endsWith('.ts') || rel.endsWith('.mts') || rel.endsWith('.cts')
    ? ts.ScriptKind.TS
    : ts.ScriptKind.JS;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, kind);
  return { sf, lineOffset };
}

const specifiers = (sf) => {
  const out = [];
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const spec = node.moduleSpecifier;
      if (spec && ts.isStringLiteral(spec)) {
        out.push({ text: spec.text, line: sf.getLineAndCharacterOfPosition(spec.getStart(sf)).line + 1 });
      }
    } else if (ts.isCallExpression(node) && node.arguments.length === 1) {
      const arg = node.arguments[0];
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(arg)) {
        out.push({ text: arg.text, line: sf.getLineAndCharacterOfPosition(arg.getStart(sf)).line + 1 });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
};

function resolveSpecifier(spec, fromFile) {
  if (spec.startsWith('.')) {
    return path.relative(root, path.resolve(path.dirname(fromFile), spec)).replace(/\\/g, '/');
  }
  return spec;
}

for (const abs of walk(root)) {
  const rel = relOf(abs);
  const parsed = parseSource(abs, rel);
  if (!parsed) continue;
  const { sf, lineOffset } = parsed;
  const fromApp = appOf(rel);
  const fromPkg = packageOf(rel);

  for (const { text: spec, line } of specifiers(sf)) {
    const at = line + lineOffset;
    const resolved = resolveSpecifier(spec, abs);
    const targetApp = appOf(resolved) ?? appForPackageSpecifier(spec, APPS);

    // packages/tests 的跨 app 契约测试是共享准入规则第 4 条要求的合法反向引用
    if (fromPkg && fromPkg !== 'tests' && (targetApp || resolved.startsWith('apps/'))) {
      report(rel, at, `${fromPkg} 不得引用 app 模块「${spec}」`);
    }
    if (fromApp && targetApp && targetApp !== fromApp) {
      report(rel, at, `app「${fromApp}」不得引用另一个 app「${targetApp}」（${spec}）`);
    }
    if (fromPkg === 'core' && (spec === 'astro' || spec.startsWith('astro/'))) {
      report(rel, at, `packages/core 不得引用 Astro 专有模块「${spec}」`);
    }
  }

  if (fromApp && rel.startsWith(`apps/${fromApp}/src/components/`)) {
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        const name = ts.isIdentifier(expr)
          ? expr.text
          : ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.name)
            ? expr.name.text
            : null;
        if (name && NO_CONTENT_QUERIES.has(name)) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 + lineOffset;
          report(rel, line, `组件不得直接调用 ${name}()（数据一律由 props 传入）`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
}

// packages/*/package.json 的 exports 目标必须存在
for (const entry of readdirSync(path.join(root, 'packages'), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const pkgJson = path.join(root, 'packages', entry.name, 'package.json');
  if (!existsSync(pkgJson)) continue;
  const { exports: exp } = JSON.parse(readFileSync(pkgJson, 'utf8'));
  if (!exp || typeof exp !== 'object') continue;
  for (const [key, target] of Object.entries(exp)) {
    if (typeof target !== 'string' || !target.startsWith('.')) continue;
    const full = path.resolve(path.dirname(pkgJson), target);
    if (!existsSync(full)) {
      report(`packages/${entry.name}/package.json`, 0, `exports「${key}」指向不存在的目标「${target}」`);
    }
  }
}

if (issues.length) {
  console.error(`[架构守卫] 发现 ${issues.length} 处越界：`);
  for (const issue of issues) console.error(`  - ${issue}`);
  process.exit(1);
}
console.log('[架构守卫] 通过');
