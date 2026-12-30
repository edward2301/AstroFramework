/**
 * 文档对账的纯判定函数（check-doc-sync.mjs 与单测共用）。
 * 只做解析/比较，不做文件系统访问与报告。
 */

/** 从文本的 markdown 表格行提取出现的 `npm run <script>` 名称。 */
export function commandsFrom(text) {
  const out = new Set();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (!line.trimStart().startsWith('|')) continue;
    for (const match of line.matchAll(/npm run ([\w:.-]+)/g)) out.add(match[1]);
  }
  return out;
}

/** 指南 §2.2 是命令的 owner 完整表：返回 package.json scripts 中未出现在该表的命令名。 */
export function missingGuideCommands(guideOwnerText, packageScripts) {
  const present = commandsFrom(guideOwnerText);
  return Object.keys(packageScripts ?? {}).filter((name) => !present.has(name));
}

/**
 * 过期短语表：行内含「已移除 / 已删除 / 历史 / 曾达 / 曾经 / ~~」时豁免
 * （用于明确描述已发生变更的句子，避免阻止记录历史）。
 */
export const STALE_DOC_PATTERNS = [
  { re: /唯一布局|唯一骨架/, msg: '布局描述已过期（现为 BaseLayout + PageShell，见 开发框架设计 §2/§3）' },
  { re: /CI 矩阵/, msg: '现为单 workflow（ci.yml）并行 checks/build 两 job，不使用 CI 矩阵' },
  { re: /单\s*job/, msg: '现为 .github/workflows/ci.yml 并行 checks / build 两 job，不使用单 job' },
  { re: /\.github\/workflows\/(?!ci\.yml(?:\b|$))/, msg: '只保留 CI 工作流 .github/workflows/ci.yml（并行 checks/build 两 job）；其他 workflow 已移除，提及历史时注明「已移除」' },
  { re: /doc-sync-checks/, msg: 'workflow 解析辅助 doc-sync-checks 已删除' },
  { re: /check:all[^\n]{0,20}(文档对账|架构|Lint)/, msg: 'check:all 仅表示各 app 的 astro check；文档对账/架构/Lint 是独立命令' },
  { re: /entries\/<id>\.json/, msg: '页面条目已迁到 content/pages/*.json' },
  { re: /开发框架设计\.md[`"']?\s*§5\.2/, msg: '模板 checklist 的 §5.2 指针已失效，应指向 validate-content / §7.1' },
];

const HISTORICAL_EXEMPT = /已移除|已删除|历史|曾达|曾经|~~/;

/** 扫描过期短语；返回 [{ line, msg }]（1-based 行号）。 */
/**
 * @param {string} text
 * @param {{ re: RegExp, msg: string }[]} [patterns]
 */
export function findStaleDocPhrases(text, patterns = STALE_DOC_PATTERNS) {
  const hits = [];
  String(text ?? '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (HISTORICAL_EXEMPT.test(line)) return;
      for (const pattern of patterns) {
        if (pattern.re.test(line)) hits.push({ line: i + 1, msg: pattern.msg });
      }
    });
  return hits;
}

/**
 * 从 markdown 文本提取反引号内的仓库相对路径（跳过 fenced code block），
 * 交给 exists(cleanPath) 判定存在性；返回不存在的 [{ line, token }]。
 * - 根前缀由调用方给出（packages/ apps/ docs/ ops/ templates/ .opencode/ 等）；
 * - `<id>` / `<app>` 占位替换为 defaultApp 后再检查；替换后仍含占位/通配/模板符号的 token 跳过；
 * - 带扩展名的按文件判断，不带扩展名或末尾 `/` 的按目录/文件存在性交给 exists（调用方用 existsSync 即可）。
 */
/**
 * @param {string} text
 * @param {{ roots: string[], apps?: string[], exists: (p: string) => boolean, ignore?: string[] }} options
 */
export function missingDocPaths(text, { roots, apps = ['industry'], exists, ignore = [] }) {
  const missing = [];
  let inFence = false;
  String(text ?? '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return;
      }
      if (inFence) return;
      for (const match of line.matchAll(/`([^`\n]+)`/g)) {
        const token = match[1].trim();
        if (!roots.some((r) => token.startsWith(r))) continue;
        if (ignore.includes(token)) continue;
        const appScoped = /^apps\/(?:<id>|<app>)\//.test(token);
        const expanded = appScoped
          ? apps.map((id) => token.replace(/^apps\/(?:<id>|<app>)\//, `apps/${id}/`))
          : [token];
        if (expanded.some((p) => /[*{}$§<>|[\]]|\.\.\.|…/.test(p))) continue;
        const cleaned = expanded
          .map((p) => p.split(/\s+/)[0].replace(/[：:，,。;；]+$/, ''))
          .filter((p) => p && !p.startsWith('/'));
        if (cleaned.length === 0) continue;
        if (!cleaned.some((p) => exists(p))) missing.push({ line: i + 1, token: match[1].trim() });
      }
    });
  return missing;
}
