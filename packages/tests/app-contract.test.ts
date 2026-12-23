/**
 * 跨 app 共同契约测试（不做源码字节 parity）。
 *
 * 两个独立 app 的页面装配家族应保持同构：共享层导出相同符号、装配函数在同一模块、
 * 分发器覆盖所有 kind。导出面用 TypeScript AST 解析（比文本正则可靠：能识别
 * re-export / type export / 多声明），分发 kind 用 switch case 字面量提取；同时
 * 断言源文件可被 TS 解析（完整类型可解析性由 `npm run check:all` 保证）。
 * 只测共同契约与结构，不比较字节、不强制业务文案相同。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { APPS } from '@astro-framework/core/app-registry';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

/** 读取某 app 的页面装配源文件；缺失即失败（契约的一部分） */
const readAssembly = (appId: string, file: string): string => {
  const p = path.join(REPO, `apps/${appId}/src/lib/pages/${file}`);
  expect(fs.existsSync(p), `${appId}/${file} 应存在`).toBe(true);
  return fs.readFileSync(p, 'utf8');
};

const sourceFile = (source: string) =>
  ts.createSourceFile('contract.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

/** 提取顶层具名导出：export { ... } from / export * from（递归展开同目录模块）/ export type / 函数 / 类 / 接口 / 类型别名 / 枚举 / 变量 */
function exportedNames(source: string, appId?: string, visited = new Set<string>()): Set<string> {
  const names = new Set<string>();
  const isExported = (node: ts.Node) =>
    ts.canHaveModifiers(node) &&
    !!ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

  sourceFile(source).forEachChild((node) => {
    if (ts.isExportDeclaration(node)) {
      const clause = node.exportClause;
      if (clause && ts.isNamedExports(clause)) {
        for (const e of clause.elements) names.add(e.name.text);
      } else if (appId && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text;
        if (spec.startsWith('./') && !spec.includes('/', 2)) {
          const target = path.basename(spec) + '.ts';
          if (!visited.has(target)) {
            visited.add(target);
            for (const name of exportedNames(readAssembly(appId, target), appId, visited)) {
              names.add(name);
            }
          }
        }
      }
      return;
    }
    if (!isExported(node)) return;
    if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        if (ts.isIdentifier(d.name)) names.add(d.name.text);
      }
    } else if (
      ts.isFunctionDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isEnumDeclaration(node)
    ) {
      if (node.name) names.add(node.name.text);
    }
  });
  return names;
}

/** 提取 switch case 的字符串字面量（render.ts 的 kind 分发） */
function caseLiterals(source: string): Set<string> {
  const cases = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isCaseClause(node) && ts.isStringLiteral(node.expression)) cases.add(node.expression.text);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile(source));
  return cases;
}

/** 每个 app 必须导出的共享符号（页面装配的公共契约） */
const SHARED_EXPORTS = [
  'PageInput',
  'RenderedPage',
  'DetailRelatedLinks',
  'projectSpecs',
  'modelRef',
  'relatedLinksFor',
  'formatFact',
] as const;

/** 家族装配函数：catalog 与 editorial 各自必须导出 */
const CATALOG_FUNCS = ['assembleCategory', 'assembleModel'] as const;
const EDITORIAL_FUNCS = [
  'assembleApplication',
  'assembleCaseStudy',
  'assembleGuide',
  'assembleFaqDetail',
] as const;

/** 分发器必须覆盖的 kind */
const KINDS = ['static', 'category', 'model', 'application', 'caseStudy', 'guide', 'faqDetail'] as const;

describe('跨 app 页面装配共同契约', () => {
  const [first, ...rest] = APPS;
  const base = {
    shared: exportedNames(readAssembly(first.id, 'page-assembly-shared.ts'), first.id),
    catalog: exportedNames(readAssembly(first.id, 'catalog-assembly.ts')),
    editorial: exportedNames(readAssembly(first.id, 'editorial-assembly.ts')),
  };
  const baseCases = caseLiterals(readAssembly(first.id, 'render.ts'));

  for (const app of [first, ...rest]) {
    describe(app.id, () => {
      it('共享层 AST 导出面包含全部公共符号', () => {
        const names = exportedNames(readAssembly(app.id, 'page-assembly-shared.ts'), app.id);
        for (const sym of SHARED_EXPORTS) {
          expect(names.has(sym), `${app.id} 共享层缺少 ${sym}`).toBe(true);
        }
      });

      it('catalog 家族导出品类/型号装配函数', () => {
        const names = exportedNames(readAssembly(app.id, 'catalog-assembly.ts'));
        for (const fn of CATALOG_FUNCS) {
          expect(names.has(fn), `${app.id} catalog 缺少 ${fn}`).toBe(true);
        }
      });

      it('editorial 家族导出应用/案例/指南/问答装配函数', () => {
        const names = exportedNames(readAssembly(app.id, 'editorial-assembly.ts'));
        for (const fn of EDITORIAL_FUNCS) {
          expect(names.has(fn), `${app.id} editorial 缺少 ${fn}`).toBe(true);
        }
      });

      it('分发器覆盖所有 PageInput kind', () => {
        const src = readAssembly(app.id, 'render.ts');
        const cases = caseLiterals(src);
        for (const kind of KINDS) {
          expect(cases.has(kind) || src.includes(`kind === '${kind}'`), `${app.id} render 未分发 ${kind}`).toBe(true);
        }
      });

      it('分发器委托 static 且调用各家族装配函数', () => {
        const src = readAssembly(app.id, 'render.ts');
        expect(src).toContain('loadStaticPage');
        for (const fn of [...CATALOG_FUNCS, ...EDITORIAL_FUNCS]) {
          expect(src, `${app.id} render 未调用 ${fn}`).toContain(fn);
        }
      });

      it('装配模块可被 TypeScript 解析（无语法错误）', () => {
        for (const file of ['page-types.ts', 'page-helpers.ts', 'page-assembly-shared.ts', 'catalog-assembly.ts', 'editorial-assembly.ts', 'render.ts']) {
          const result = ts.transpileModule(readAssembly(app.id, file), {
            fileName: file,
            reportDiagnostics: true,
            compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
          });
          const syntaxErrors = (result.diagnostics ?? [])
            .filter((d) => d.category === ts.DiagnosticCategory.Error);
          expect(syntaxErrors, `${app.id}/${file} 存在语法错误`).toHaveLength(0);
        }
      });
    });
  }

  it('所有 app 的装配家族导出面一致（AST 符号集合，非字节一致）', () => {
    for (const app of rest) {
      const cur = {
        shared: exportedNames(readAssembly(app.id, 'page-assembly-shared.ts'), app.id),
        catalog: exportedNames(readAssembly(app.id, 'catalog-assembly.ts')),
        editorial: exportedNames(readAssembly(app.id, 'editorial-assembly.ts')),
      };
      for (const file of ['shared', 'catalog', 'editorial'] as const) {
        expect([...cur[file]].sort(), `${app.id} 与 ${first.id} 的 ${file} 导出面不一致`)
          .toEqual([...base[file]].sort());
      }
      const cases = caseLiterals(readAssembly(app.id, 'render.ts'));
      expect([...cases].sort(), `${app.id} 与 ${first.id} 的 render kind 分发不一致`)
        .toEqual([...baseCases].sort());
    }
  });
});
