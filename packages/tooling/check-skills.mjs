/**
 * skill 层自检（framework-arch 的机械校验）。
 *
 * 只检查 skill 分工的真实漂移类型，不做通用 skill 质检：
 *  1. frontmatter 有 name + description
 *  2. 触发短语字面查重（description 的「」内短语跨 skill 不得重复）
 *  3. 移交闭合（「## 移交」章节引用的 skill 名必须存在）
 *  4. 决策树闭合（framework-arch 决策树「去」列引用的 skill 名必须存在）
 *  5. 文件路径存在（skill 内反引号包裹的源码/脚本路径不得悬空）
 *  6. 旧路径回潮（monorepo 迁移前的根级路径 / entries/ 形态不得重新出现；含通配符也会被查）
 *  8. AGENTS.md 技能索引完整（每个 skill 目录都必须在 AGENTS.md 的索引中列出）
 *
 * 触发词冲突的覆盖边界（第 3 项只查字面，语义层靠人工，不靠本脚本）：
 *   - 查：两个 skill 用完全相同的触发短语（精确字符串匹配，如「页面 SEO」）。
 *   - 不查：① 语义重叠（「调样式」vs「风格不对」都指视觉调整）；② 触发词与「目标与边界」
 *     自相矛盾（触发词声称管 X，边界却声明 X 归别人）；③ framework-arch 决策树与各 skill
 *     description 不同步。这三类需要语义理解，机械正则查不出，由 framework-arch 的
 *     「知识回写与修正权」人工审查承担，不要指望本脚本替人判断语义冲突。
 *
 * 退出码 1 = 有漂移；由 npm run check:skills 与 check:docs 共同调用。
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SKILL_BANNED_PATHS } from './shared/deprecations.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const issues = [];
const report = (file, msg) => {
  issues.push(`${file} — ${msg}`);
};

// 技能目录按目录枚举（以目录下存在 SKILL.md 为准）。
const skillDir = path.join(root, '.opencode', 'skills');
const skillNames = readdirSync(skillDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((name) => existsSync(path.join(skillDir, name, 'SKILL.md')))
  .sort();
const skillSet = new Set(skillNames);

const descriptions = new Map();

for (const name of skillNames) {
  const rel = `.opencode/skills/${name}/SKILL.md`;
  const text = read(rel);
  const lines = text.split(/\r?\n/);

  // 2) frontmatter：解析开头 --- 块（不限行数），兼容单/双引号。
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? lines.slice(0, 8).join('\n');
  const nameMatch = fm.match(/^name:\s*["']?([^"'\n]+?)["']?\s*$/m);
  const descMatch = fm.match(/^description:\s*(["'])([\s\S]*?)\1/m);
  if (!nameMatch) report(rel, 'frontmatter 缺 name');
  else if (nameMatch[1].trim() !== name) report(rel, `frontmatter name「${nameMatch[1].trim()}」与目录名「${name}」不一致`);
  if (!descMatch) report(rel, 'frontmatter 缺 description');

  if (descMatch) {
    // 3) 触发短语字面查重：description 的「」内按 / 分割；排除含「→」的描述性块。
    const phrases = [...descMatch[2].matchAll(/「([^」]+)」/g)]
      .map((m) => m[1])
      .filter((block) => !block.includes('→'))
      .flatMap((block) => block.split('/').map((s) => s.trim()).filter(Boolean));
    descriptions.set(name, phrases);
  }
}

// 触发短语查重（跨 skill）。
const phraseOwner = new Map();
for (const [name, phrases] of descriptions) {
  for (const p of phrases) {
    if (phraseOwner.has(p)) {
      report(`.opencode/skills/${name}/SKILL.md`, `触发短语「${p}」与 ${phraseOwner.get(p)} 重复`);
    } else {
      phraseOwner.set(p, name);
    }
  }
}

// 4) 移交闭合：每个「## 移交」章节里的反引号 skill 名必须存在。
for (const name of skillNames) {
  const rel = `.opencode/skills/${name}/SKILL.md`;
  const text = read(rel);
  const sections = text.split(/^## 移交\s*$/m).slice(1);
  const handoff = sections.map((s) => s.split(/^## /m)[0]).join('\n');
  const tokens = [...handoff.matchAll(/`([a-z][a-z-]*)`/g)].map((m) => m[1]);
  for (const token of tokens) {
    if (!skillSet.has(token)) {
      report(rel, `移交引用不存在的 skill「${token}」`);
    }
  }
}

// 5) framework-arch 决策树：表格「去」列引用的 skill 名必须存在（路由单一来源，防写错名）。
const faRel = '.opencode/skills/framework-arch/SKILL.md';
if (existsSync(path.join(root, faRel))) {
  const faText = read(faRel);
  const treeBlock = (faText.split(/^## 技能决策树.*$/m)[1] ?? '').split(/^## /m)[0];
  for (const line of treeBlock.split(/\r?\n/)) {
    if (!/^\|/.test(line)) continue;
    const cells = line.split('|').map((c) => c.trim());
    const target = cells[3] ?? ''; // | 改什么 | 触发词 | 去 |  → 索引 3
    if (!target || target.includes('本 skill')) continue;
    for (const n of [...target.matchAll(/`([a-z][a-z-]*)`/g)].map((m) => m[1])) {
      if (!skillSet.has(n)) report(faRel, `决策树「去」列引用不存在的 skill「${n}」`);
    }
  }
}

// 6) 路径存在：反引号内以已知根开头、不含通配/占位的路径必须真实存在。
//    app 路径根由注册表派生，新增 app 后其 src/public/functions 自动纳入校验。
const { APPS } = await import('@astro-framework/core/app-registry');
const appPathRoots = APPS.flatMap((a) => [`${a.srcDir}/`, `${a.publicDir}/`, `${a.functionsDir}/`, `${a.contentDir}/`]);
const PATH_ROOTS = ['docs/', 'templates/', '.opencode/', '.github/',
  ...appPathRoots, 'packages/core/src/', 'packages/content/', 'packages/tooling/', 'packages/tests/', 'ops/'];
for (const name of skillNames) {
  const rel = `.opencode/skills/${name}/SKILL.md`;
  const text = read(rel);
  const tokens = [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  for (const token of tokens) {
    if (!PATH_ROOTS.some((r) => token.startsWith(r))) continue;
    if (/[*{}$§<>]/.test(token)) continue;
    const isDir = token.endsWith('/');
    const clean = token.split(' ')[0].split('：')[0];
    const full = path.join(root, clean);
    if (isDir) {
      if (!existsSync(full) || !statSync(full).isDirectory()) {
        report(rel, `引用不存在的目录「${token}」`);
      }
    } else if (/\.[a-z]{2,5}$/.test(clean) && !existsSync(full)) {
      report(rel, `引用不存在的文件「${token}」`);
    }
  }
}

// 8) AGENTS.md 技能索引完整：新增/重命名 skill 后忘记同步索引即报错。
const agentsMd = read('AGENTS.md');
for (const name of skillNames) {
  if (!agentsMd.includes(`\`${name}\``)) {
    report('AGENTS.md', `技能索引缺少 \`${name}\``);
  }
}

// 7) 旧路径回潮：迁移前的根级路径与 entries/ 形态不得重新出现。
//    单独成段而非并入第 6 项：第 6 项会跳过含 * / < > 的 token，而旧的
//    `entries/*.json`、`src/data/pages/entries/<name>.json` 正是带通配的写法。
//    锚定 token 开头，避免误伤 apps/<id>/src/、packages/tests/、ops/migrations/ 等新路径。
//    禁用表集中在 shared/deprecations.ts，与 check-doc-sync 共用注册处。
for (const name of skillNames) {
  const rel = `.opencode/skills/${name}/SKILL.md`;
  const text = read(rel);
  for (const token of [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1])) {
    for (const rule of SKILL_BANNED_PATHS) {
      if (rule.re.test(token)) report(rel, `旧路径回潮「${token}」：${rule.msg}`);
    }
  }
}

if (issues.length) {
  console.error(`[skill 自检] 发现 ${issues.length} 处问题：`);
  for (const issue of issues) console.error(`  - ${issue}`);
  process.exit(1);
}
console.log(`[skill 自检] 通过（${skillNames.length} 个 skill，触发短语无重复，移交闭合，路径有效）`);
