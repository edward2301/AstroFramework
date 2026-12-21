/**
 * doc-sync 的纯判定函数：check-doc-sync.mjs 与测试共用，
 * 避免多套解析逻辑漂移。只做解析/比较，不做报告与退出。
 */

/** 从一段含方括号数组的文本解析 id 列表（如 `app: [industry, beauty]`）。 */
function parseBracketIds(text) {
  const m = text.match(/\[([^\]]*)\]/);
  if (!m) return null;
  return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}

function indentOf(line) {
  return line.match(/^\s*/)[0].length;
}

function blockEnd(lines, startIdx) {
  const base = indentOf(lines[startIdx]);
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    if (!lines[i].trim()) continue;
    if (indentOf(lines[i]) <= base) return i;
  }
  return lines.length;
}

function findChildKeyLine(lines, start, end, key) {
  const re = new RegExp(`^\\s*${key}:\\s*$`);
  for (let i = start + 1; i < end; i += 1) {
    if (re.test(lines[i])) return i;
  }
  return -1;
}

/** 只在 ci.yml 的 `strategy.matrix` 区块内找单行 `app: [...]`。 */
export function findMatrixAppLine(lines) {
  const matrixIdx = lines.findIndex((line) => /^\s*matrix:\s*$/.test(line));
  if (matrixIdx < 0) return null;
  const end = blockEnd(lines, matrixIdx);
  for (let i = matrixIdx + 1; i < end; i += 1) {
    if (/^\s*app:\s*\[[^\]]*\]\s*$/.test(lines[i])) {
      const ids = parseBracketIds(lines[i]);
      if (ids) return { idx: i, ids };
    }
  }
  return null;
}

/** 只在 release.yml 的 `workflow_dispatch.inputs.app` 区块内找单行 `options: [...]`。 */
export function findReleaseAppOptionsLine(lines) {
  const wdIdx = lines.findIndex((line) => /^\s*workflow_dispatch:\s*$/.test(line));
  if (wdIdx < 0) return null;
  const wdEnd = blockEnd(lines, wdIdx);
  const inputsIdx = findChildKeyLine(lines, wdIdx, wdEnd, 'inputs');
  if (inputsIdx < 0) return null;
  const inputsEnd = blockEnd(lines, inputsIdx);
  const appIdx = findChildKeyLine(lines, inputsIdx, inputsEnd, 'app');
  if (appIdx < 0) return null;
  const appEnd = blockEnd(lines, appIdx);
  for (let i = appIdx + 1; i < appEnd; i += 1) {
    if (/^\s*options:\s*\[[^\]]*\]\s*$/.test(lines[i])) {
      const ids = parseBracketIds(lines[i]);
      if (ids) return { idx: i, ids };
    }
  }
  return null;
}

/** 在 app options 区块内找到 `default: <id>` 行。 */
export function findDefaultAppLine(lines) {
  const option = findReleaseAppOptionsLine(lines);
  if (!option) return null;
  const baseIndent = indentOf(lines[option.idx]);
  for (let i = option.idx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (indentOf(line) < baseIndent) break;
    if (/^\s*default:\s*[a-z][a-z0-9-]*\s*$/.test(line)) {
      return { idx: i, value: line.trim().replace(/^default:\s*/, '') };
    }
  }
  return null;
}

/** 在单行 `[...]` 数组后追加 id，保留原缩进与格式；已存在则抛错。 */
export function appendIdToArrayLine(line, ids, id) {
  if (ids.includes(id)) throw new Error(`数组已包含 id「${id}」`);
  if (!/\[[^\]]*\]/.test(line)) throw new Error(`数组行格式不支持：${line.trim()}`);
  const next = [...ids, id].join(', ');
  return line.replace(/\[[^\]]*\]/, `[${next}]`);
}
