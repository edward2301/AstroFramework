/**
 * app 会话写护栏的纯判定逻辑（OpenCode 本地插件与单测共用）。
 *
 * 背景：app 级 opencode.json 的 permissions 规则拦常见的编辑工具路径，但拦不住
 * shell 写命令（echo > / sed -i / python -c open(...,'w') 等），也无法覆盖所有
 * 相对路径形态；本地插件在工具执行前按「写信号 + 写目标落在受保护路径」双条件
 * 拒绝，读命令一律放行。仅 app 会话启用（仓库根管理员会话不设限）。
 *
 * OpenCode 工具输入：
 *   - shell：{ command, workdir? }
 *   - write / edit：{ path }
 *   - patch：补丁文本（*** Add/Update/Delete File 或 git diff 形态）
 *   - 其它工具（含 MCP）：对路径型参数做兜底检查
 *
 * 启发式护栏（非硬锁）：变量间接、被调用脚本内部写、软链接逃逸仍可绕过；
 * 任何内部异常都 fail-open 放行，绝不卡死会话。
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

// 模块位于 packages/tooling/shared/，上溯三级到仓库根（不依赖 cwd）。
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// app 清单取自 app-registry（唯一事实源），新增 app 自动纳入；失败则空集→fail-closed 保护所有 app。
// 统一小写：Windows 文件系统大小写不敏感。
let KNOWN_APPS = new Set();
try {
  const { appIds } = await import('@astro-framework/core/app-registry');
  KNOWN_APPS = new Set(appIds().map((id) => id.toLowerCase()));
} catch {
  // fail-closed：仍按路径判定，但无法识别 app 时 ownApp=null 会保护所有 app。
}

/** app 会话中隐藏的管理员技能（app opencode.json 的 skill deny 必须与清单一致）。 */
export const ADMIN_SKILLS = [
  'add-app',
  'add-industry',
  'add-locale',
  'framework-arch',
  'deploy-ops',
  'doc-sync',
  'validate-fix',
];

// 根目录类（相对仓库根）：脚手架与管理员维护的顶层目录。.claude 为已迁移旧协作层，仍禁止回写。
const ROOT_DIR_PREFIXES = ['packages', '.opencode', '.claude', '.github', 'docs', 'ops', 'templates', '.vscode'];
// 根单文件全集：由管理员维护，运营只读。.dev.vars.* 用前缀单独判定。
// claude.md / claude.local.md 为旧入口遗留保护，避免运营重新写入第二套配置。
const ROOT_FILES = new Set([
  'package.json', 'package-lock.json', '.nvmrc', '.node-version', 'eslint.config.js',
  'README.md', 'readme.md', '.gitignore', '.dev.vars', 'agents.md',
  'opencode.json', 'opencode.jsonc', 'claude.md', 'claude.local.md',
]);

/** Git Bash 的 /d/... 与 Windows 反斜杠统一成可解析的绝对路径。 */
function normalizeAbs(p) {
  let t = String(p || '').replace(/\\/g, '/');
  const m = t.match(/^\/([A-Za-z])\/(.*)$/);
  if (m) t = `${m[1].toUpperCase()}:/${m[2]}`;
  return t;
}

/** 从 cwd 推导当前 app（apps/<id>）；无法判定返回 null → fail-closed 保护所有 app。 */
function detectOwnApp(cwd) {
  const seg = path.relative(REPO_ROOT, normalizeAbs(cwd)).split(/[\\/]/);
  const app = seg[1]?.toLowerCase();
  return seg[0] === 'apps' && KNOWN_APPS.has(app) ? app : null;
}

/** 当前工作目录是否属于 app 会话（apps/<id> 或其子目录）；仓库根/其它目录不是 app 会话。 */
export function isAppSession(cwd) {
  const seg = path.relative(REPO_ROOT, normalizeAbs(cwd || '')).split(/[\\/]/).filter(Boolean);
  return seg[0] === 'apps' && seg.length >= 2;
}

/** 相对仓库根的路径是否受保护（自己 app 可写，其余脚手架/对方 app/根文件/自身 OpenCode 配置受保护）。大小写不敏感。 */
function isProtected(rel, ownApp) {
  const r = path.normalize(rel).split(/[\\/]/).join('/').toLowerCase();
  if (!r || r === '.' || r === '..' || r.startsWith('../')) return false;
  if (r.startsWith('apps/')) {
    const [, appId, ...rest] = r.split('/');
    if (appId !== ownApp) return true;
    const sub = rest.join('/');
    // 自身 OpenCode 配置（及已迁移的旧协作层配置）不可写，防止运营改配置削弱护栏。
    if (
      sub === 'opencode.json' || sub === 'opencode.jsonc' || sub === 'agents.md' ||
      sub === '.opencode' || sub.startsWith('.opencode/') ||
      sub === '.claude' || sub.startsWith('.claude/') ||
      sub === 'claude.md'
    ) {
      return true;
    }
    return false;
  }
  if (ROOT_DIR_PREFIXES.some((p) => r === p || r.startsWith(`${p}/`))) return true;
  if (ROOT_FILES.has(r)) return true;
  return r.startsWith('.dev.vars.'); // .dev.vars.local / .dev.vars.test 等
}

/** 把 token 解析成绝对路径（去引号、Git Bash 盘符归一、相对 base 解析）。 */
function resolveToken(token, baseDir) {
  let t = String(token).replace(/\\/g, '/');
  t = t.replace(/^(['"`])|(['"`])$/g, '');
  const m = t.match(/^\/([A-Za-z])\/(.*)$/);
  if (m) t = `${m[1].toUpperCase()}:/${m[2]}`;
  return path.resolve(normalizeAbs(baseDir), t);
}

function toRel(abs) {
  return path.relative(REPO_ROOT, abs);
}

const isPathish = (t) => /[\\/]/.test(t) || /^[A-Za-z]:[\\/]/.test(t) || t === '.' || t === '..';

/** 提取命令里的路径 token（先引号内、再裸 token）。 */
function extractTokens(s) {
  const out = [];
  for (const m of s.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) out.push(m[2]);
  for (const m of s.matchAll(/[^\s;|&<>"'`()]+/g)) out.push(m[0]);
  return out.filter(isPathish);
}

/** 提取所有 token（含裸文件名，如 cp 的目标 dest）。 */
function extractTokensRaw(s) {
  const out = [];
  for (const m of s.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) out.push(m[2]);
  for (const m of s.matchAll(/[^\s;|&<>"'`()]+/g)) out.push(m[0]);
  return out;
}

/**
 * 位置 i 的引号字符是否被反斜杠转义：统计其前连续反斜杠，奇数=转义、偶数=闭合。
 * 不能只看 s[i-1]==='\\'——`\\"` 是「转义反斜杠 + 真实闭合引号」。
 */
function isEscapedAt(s, i) {
  let n = 0;
  for (let j = i - 1; j >= 0 && s[j] === '\\'; j--) n++;
  return n % 2 === 1;
}

/**
 * 引号感知：把引号内的 shell 元字符替换为空格，保留路径字符（字母/数字/斜杠/点等）。
 * 这样 shell 级检测器不会把 echo "path > ../../packages/x" 里的 > 当成重定向，
 * 但 echo x > "../../packages/x" 的目标仍能被识别。
 */
function shieldQuotedMeta(s) {
  let out = '';
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q && !isEscapedAt(s, i)) {
        q = null;
        out += ' ';
      } else {
        out += /[A-Za-z0-9_./\\:~-]/.test(c) ? c : ' ';
      }
    } else if (c === '"' || c === "'" || c === '`') {
      q = c;
      out += ' ';
    } else {
      out += c;
    }
  }
  return out;
}

/**
 * 引号感知地按 shell 操作符切分子命令。只在引号外的 &&/||/; /换行/| 处切分：
 * 引号内的 | 与 ;（如 echo "a|b" > ../../packages/x）不再把命令切开，避免
 * 后半段被 shieldQuotedMeta 当成未闭合引号整体屏蔽而绕过全部检测。
 */
function splitCommands(command) {
  const parts = [];
  let start = 0;
  let q = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (q) {
      if (c === q && !isEscapedAt(command, i)) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      q = c;
      continue;
    }
    let opLen = 0;
    if (c === '&' && command[i + 1] === '&') opLen = 2;
    else if (c === '|' && command[i + 1] === '|') opLen = 2;
    else if (c === ';' || c === '\n') opLen = 1;
    else if (c === '|' && command[i - 1] !== '>') opLen = 1;
    if (opLen) {
      parts.push(command.slice(start, i));
      start = i + opLen;
      i += opLen - 1;
    }
  }
  parts.push(command.slice(start));
  return parts.map((s) => s.trim()).filter(Boolean);
}

// 粗略写信号，只用于定位「第一个写操作符」之前的 cd/pushd 作为相对路径基准。
const WRITE_HINT = />>?|&>|\btee\b|\bsed\b|\bperl\b|\bcp\b|\bmv\b|\brm\b|\btouch\b|\bmkdir\b|\bopen\s*\(|\bwriteFile|\bgit\s+apply|\bpatch\b|\bdd\b|\binstall\b|\brsync\b|\btruncate\b|\bunzip\b|\btar\b|\bln\b|\bgit\s+(?:checkout|restore|clean)\b|\bSet-Content\b|\bOut-File\b|\bAdd-Content\b|\bNew-Item\b/;

/** 目录切换目标作为后续相对操作数基准（仅当出现在第一个写操作符之前）。识别 cd 与 pushd。 */
function cdBase(command, cwd) {
  // 在 shield 视图上定位首个写信号与 cd/pushd：引号内的 > 与 cd 都被屏蔽，
  // 不会误判首个写信号、也不会把引号内的 "cd ../../packages" 当成目录切换。
  const view = shieldQuotedMeta(command);
  const firstWrite = view.search(WRITE_HINT);
  for (const m of view.matchAll(/(?:^|[;&|\n]\s*)(?:cd|pushd)\s+([^\s;&|]+)/g)) {
    if (firstWrite >= 0 && m.index > firstWrite) continue;
    return resolveToken(m[1], cwd);
  }
  return cwd;
}

/** shell 级写信号检测器（在 shieldQuotedMeta 后的子命令上跑）。 */
const SHELL_DETECTORS = [
  // > file / >> file / >| file（跳过 fd 数字与 &1）
  (s) =>
    [...s.matchAll(/(?:^|[^&])>>?\|?\s*&?\s*([^\s;|&<>]+)/g)]
      .map((m) => m[1])
      .filter((t) => !/^&?\d+$/.test(t) && !t.startsWith('&')),
  // &> file
  (s) => [...s.matchAll(/&>\s*([^\s;|&<>]+)/g)].map((m) => m[1]),
  // tee / tee -a
  (s) => [...s.matchAll(/\btee\b(?:\s+-a)?\s+([^\s;|&<>]+)/g)].map((m) => m[1]),
  // curl -o FILE / --output FILE / -oFILE；wget -O FILE / --output-document FILE（都是无歧义的写文件）
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\bcurl\b([^\n]*)/g)) {
      const t = m[1].match(/(?:^|\s)(?:-o|--output[= ])\s*([^\s]+)/);
      if (t) out.push(t[1]);
    }
    for (const m of s.matchAll(/\bwget\b([^\n]*)/g)) {
      const t = m[1].match(/(?:^|\s)(?:-O|--output-document[= ])\s*([^\s]+)/);
      if (t) out.push(t[1]);
    }
    return out;
  },
  // sed -i / perl -pi：取 -i 之后的路径 token
  (s) =>
    [...s.matchAll(/\b(?:sed|perl)\b[^\n]*\s-(?:i|pi)(?:\.[\w]+)?\b([^\n]*)/g)].flatMap((m) =>
      extractTokens(m[1]),
    ),
  // cp：-t DIR / --target-directory=DIR 取目录，否则取最后一个 token（含裸文件名）
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\bcp\b([^\n]*)/g)) {
      const rest = m[1];
      const t = rest.match(/(?:^|\s)(?:-t|--target-directory)\s*=?\s*([^\s]+)/);
      if (t) {
        out.push(t[1]);
        continue;
      }
      const toks = extractTokensRaw(rest);
      if (toks.length) out.push(toks.at(-1));
    }
    return out;
  },
  // mv / rm / touch / mkdir：全部路径 token
  (s) =>
    [...s.matchAll(/\b(?:mv|rm|shred|unlink|touch|mkdir)\b([^\n]*)/g)].flatMap((m) =>
      extractTokens(m[1]),
    ),
  // git apply / patch：跳过只读标志（--check / --stat / --dry-run）
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\bgit\s+apply\b([^\n]*)/g)) {
      if (/--check|--stat/.test(m[1])) continue;
      out.push(...extractTokens(m[1]));
    }
    for (const m of s.matchAll(/\bpatch\b([^\n]*)/g)) {
      if (/--dry-run/.test(m[1])) continue;
      out.push(...extractTokens(m[1]));
    }
    return out;
  },
  // dd of=FILE：取 of= 后的目标
  (s) =>
    [...s.matchAll(/\bdd\b([^\n]*)/g)].flatMap((m) =>
      [...m[1].matchAll(/\bof\s*=\s*([^\s;|&]+)/g)].map((t) => t[1]),
    ),
  // install / rsync / truncate：取非选项 token 的最后一个作为目标
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\b(?:install|rsync|truncate)\b([^\n]*)/g)) {
      const rest = m[1].replace(/\s-(?:s|size)\s+\S+/g, ''); // truncate -s SIZE / --size SIZE
      const t = rest.match(/(?:^|\s)(?:-t|--target-directory)\s*=?\s*([^\s]+)/);
      if (t) { out.push(t[1]); continue; }
      const toks = extractTokensRaw(rest).filter((x) => !x.startsWith('-'));
      if (toks.length) out.push(toks.at(-1));
    }
    return out;
  },
  // git checkout / restore / clean：取 -- 之后或选项之后的路径 token
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\bgit\s+(?:checkout|restore|clean)\b([^\n]*)/g)) {
      let rest = m[1];
      const dd = rest.indexOf('--');
      if (dd >= 0) rest = rest.slice(dd + 2);
      out.push(...extractTokensRaw(rest).filter((x) => !/^-/.test(x)));
    }
    return out;
  },
  // unzip -d DIR / tar -C DIR
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\bunzip\b([^\n]*)/g)) {
      const t = m[1].match(/(?:^|\s)-d\s+([^\s]+)/);
      if (t) out.push(t[1]);
    }
    for (const m of s.matchAll(/\btar\b([^\n]*)/g)) {
      const t = m[1].match(/(?:^|\s)-C\s+([^\s]+)/);
      if (t) out.push(t[1]);
    }
    return out;
  },
  // ln -s TARGET LINK：取最后一个 token 作为链接落点
  (s) => {
    const out = [];
    for (const m of s.matchAll(/\bln\b([^\n]*)/g)) {
      const toks = extractTokensRaw(m[1]).filter((x) => !x.startsWith('-'));
      if (toks.length) out.push(toks.at(-1));
    }
    return out;
  },
  // powershell Set-Content / Out-File / Add-Content / New-Item FILE
  (s) =>
    [...s.matchAll(/\b(?:Set-Content|Out-File|Add-Content|New-Item)\s+([^\s;|&]+)/gi)].map(
      (m) => m[1],
    ),
];

/** 脚本级写信号检测器（在原始子命令上跑，仅当含 python -c / node -e 上下文）。 */
const SCRIPT_DETECTORS = [
  // python open(...,'w'|'a'|'x')
  (s) => {
    const o = [];
    for (const m of s.matchAll(/\bopen\s*\(\s*(['"`])([^'"`]+)\1\s*,\s*['"`][wax+]/g)) o.push(m[2]);
    return o;
  },
  // pathlib: Path('...').write_text|write_bytes(...)
  (s) =>
    [...s.matchAll(/\bPath\s*\(\s*(['"`])([^'"`]+)\1\s*\)\s*\.\s*write_(?:text|bytes)\s*\(/g)].map(
      (m) => m[2],
    ),
  // node -e fs 写函数
  (s) =>
    [...s.matchAll(/\b(?:writeFileSync|writeFile|appendFileSync|appendFile|unlinkSync|rmSync|mkdirSync|rmdirSync)\s*\(\s*(['"`])([^'"`]+)\1/g)].map(
      (m) => m[2],
    ),
];

/**
 * 补丁内容检测：git apply / patch 的补丁可能来自 ①文件参数 ②< 重定向 ③heredoc 内联 ④管道左侧文件。
 * 提取补丁文本里的 diff 目标（diff --git 的 b/ 侧与 +++ b/），按仓库根相对路径判定。
 * 读文件失败 / 解析不到目标一律 fail-open（交给其它检测或执行时的 git 自身报错）。
 */
function inspectPatchContent(command, cwd, ownApp) {
  // 收集产生写入的补丁命令：git apply（排除 --check/--stat）与 patch（排除 --dry-run）
  const patchCmds = [];
  for (const m of command.matchAll(/\bgit\s+apply\b([^\n]*)/g)) {
    if (!/--check|--stat/.test(m[1])) patchCmds.push({ rest: m[1], idx: m.index });
  }
  for (const m of command.matchAll(/\bpatch\b([^\n]*)/g)) {
    if (!/--dry-run/.test(m[1])) patchCmds.push({ rest: m[1], idx: m.index });
  }
  if (!patchCmds.length) return { denied: false };

  const sources = []; // { text, label }
  for (const { rest, idx } of patchCmds) {
    // ① 文件参数 + ② < 重定向
    const files = extractTokens(rest).filter((t) => !t.startsWith('-'));
    for (const redir of rest.matchAll(/<\s*([^\s;|&]+)/g)) files.push(redir[1]);
    for (const f of files) {
      let text;
      try { text = fs.readFileSync(resolveToken(f, cwd), 'utf8'); } catch { continue; }
      sources.push({ text, label: f });
    }
    // ④ 管道左侧命令里的路径 token 当作补丁文件（cat x.patch | git apply）
    const pipeIdx = command.slice(0, idx).lastIndexOf('|');
    if (pipeIdx >= 0) {
      for (const t of extractTokens(command.slice(0, pipeIdx))) {
        let text;
        try { text = fs.readFileSync(resolveToken(t, cwd), 'utf8'); } catch { continue; }
        sources.push({ text, label: `管道:${t}` });
      }
    }
  }
  // ③ heredoc 内联：<<'EOF' ... EOF 之间的文本直接就是补丁
  for (const m of command.matchAll(/<<-?\s*['"]?([A-Za-z_][\w-]*)['"]?/g)) {
    const delim = m[1];
    const body = [];
    for (const line of command.slice(m.index + m[0].length).split(/\r?\n/)) {
      if (line.trim() === delim) break;
      body.push(line);
    }
    if (body.length) sources.push({ text: body.join('\n'), label: `heredoc:${delim}` });
  }

  for (const { text, label } of sources) {
    const targets = [];
    for (const dm of text.matchAll(/^diff --git\s+a\/\S+\s+b\/(.+)$/gm)) targets.push(dm[1]);
    for (const pm of text.matchAll(/^\+\+\+\s+b\/(.+)$/gm)) targets.push(pm[1]);
    for (const target of targets) {
      const rel = toRel(path.resolve(REPO_ROOT, target.trim().replace(/^(['"`])|(['"`])$/g, '')));
      if (isProtected(rel, ownApp)) {
        return { denied: true, reason: `git apply 补丁目标被拦截：${label} 改写 ${rel}` };
      }
    }
  }
  return { denied: false };
}

/** Bash：同时命中写信号与受保护目标才拒绝。 */
function inspectBash(command, cwd, ownApp) {
  const patch = inspectPatchContent(command, cwd, ownApp);
  if (patch.denied) return patch;
  const base = cdBase(command, cwd);
  const shellCtx = /\bpython[0-9]*\s+-c\b/.test(command) || /\bnode\s+-e\b/.test(command);
  const subs = splitCommands(command);
  for (const sub of subs) {
    const shellView = shieldQuotedMeta(sub);
    for (const detector of SHELL_DETECTORS) {
      for (const target of detector(shellView)) {
        const rel = toRel(resolveToken(target, base));
        if (isProtected(rel, ownApp)) {
          return {
            denied: true,
            reason: `Bash 写入被拦截：目标 "${target}" 解析到脚手架/其它 app 路径 (${rel || '.'})`,
          };
        }
      }
    }
    if (shellCtx) {
      for (const detector of SCRIPT_DETECTORS) {
        for (const target of detector(sub)) {
          const rel = toRel(resolveToken(target, base));
          if (isProtected(rel, ownApp)) {
            return {
              denied: true,
              reason: `Bash 写入被拦截：目标 "${target}" 解析到脚手架/其它 app 路径 (${rel || '.'})`,
            };
          }
        }
      }
    }
  }
  return { denied: false };
}

/** 单个文件路径是否受保护（含仓库根相对路径判定）。 */
function pathProtected(p, cwd, ownApp) {
  const rel0 = String(p).replace(/\\/g, '/');
  const lower = rel0.toLowerCase();
  // 仓库根相对路径从根解析，避免拼成 apps/beauty/packages… 或 apps/beauty/apps/industry。
  // 只对「带路径分隔符」的根相对路径（apps/…、packages/…、docs/…）强制从根解析；
  // 裸文件名（README.md / .dev.vars.local）按 cwd 解析——cwd 在自己 app 时是自己 app 的文件，
  // cwd 在仓库根时自然是根文件，由 isProtected 精确判定，不误拦自己 app 的同名文件。
  const hasSlash = lower.includes('/');
  const rootRelative =
    hasSlash &&
    !path.isAbsolute(normalizeAbs(p)) &&
    (/^apps\//.test(lower) ||
      ROOT_DIR_PREFIXES.some((d) => lower.startsWith(`${d}/`)));
  const abs = resolveToken(p, rootRelative ? REPO_ROOT : cwd);
  const rel = toRel(abs);
  return isProtected(rel, ownApp) ? rel : null;
}

/** write / edit / 生成媒体等带路径参数的工具：逐路径测受保护前缀。 */
function inspectFileTool(ti, cwd, ownApp) {
  const paths = [ti.path, ti.filePath, ti.file_path, ti.notebook_path, ti.notebookPath]
    .filter((p) => typeof p === 'string' && p);
  for (const p of paths) {
    const rel = pathProtected(p, cwd, ownApp);
    if (rel) return { denied: true, reason: `文件写入被拦截：${rel || '.'} 属于脚手架/其它 app` };
  }
  return { denied: false };
}

/**
 * OpenCode patch 工具：input.patchText 内是 `*** Add/Update/Delete File:`、
 * `*** Move to:` 等指令。逐目标解析成受保护路径判定；解析不到目标时退回路径参数兜底。
 */
function inspectPatchTool(ti, cwd, ownApp) {
  const text = [ti.patchText, ti.patch_text, ti.patch, ti.input]
    .find((v) => typeof v === 'string' && v);
  if (typeof text === 'string') {
    const targets = [];
    for (const m of text.matchAll(/^\*\*\* (?:Add|Update|Delete) File:\s*(.+)$/gm)) targets.push(m[1].trim());
    for (const m of text.matchAll(/^\*\*\* Move to:\s*(.+)$/gm)) targets.push(m[1].trim());
    // 兼容 git diff 形态：优先目标 b/ 侧；--- a/ 侧兜底删除文件。
    for (const m of text.matchAll(/^\+\+\+ (?:b\/)?(.+)$/gm)) {
      if (m[1].trim() !== '/dev/null') targets.push(m[1].trim());
    }
    for (const m of text.matchAll(/^--- a\/(.+)$/gm)) targets.push(m[1].trim());
    for (const target of targets) {
      const clean = target.replace(/^(['"`])|(['"`])$/g, '');
      const rel = pathProtected(clean, cwd, ownApp);
      if (rel) return { denied: true, reason: `补丁写入被拦截：${rel || '.'} 属于脚手架/其它 app` };
    }
    return { denied: false };
  }
  return inspectFileTool(ti, cwd, ownApp);
}

/** OpenCode MCP 工具名为 `<server>_<tool>`（归一化字符）；兼容旧式 mcp__ 前缀。 */
function isMcpTool(tool, mcpServers) {
  if (/^mcp__/.test(tool)) return true;
  const norm = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_');
  return mcpServers.some((server) => server && tool.startsWith(`${norm(server)}_`));
}

/** 归一化参数键名：小写、去 _ - . 空格，统一 file_path / filePath / file-path 等写法。 */
function normalizeKey(k) {
  return String(k).toLowerCase().replace(/[_\-. ]/g, '');
}

/** 这些键名的值视为路径候选；其余键（content/prompt/url/command 等正文或语义参数）一律不判，避免正文误报。 */
const MCP_PATH_KEYS = new Set([
  'path', 'paths', 'filepath', 'filepaths', 'filename', 'filenames', 'file', 'files',
  'dest', 'destination', 'output', 'outputpath', 'outfile', 'target',
  'dir', 'directory', 'notebookpath', 'location', 'locations', 'to',
  'uri', 'uris', 'url', 'urls',
]);

/**
 * 递归收集带路径键名的字符串值。键名沿数组继承（paths: ["a","b"] 两个都是路径候选）。
 * 正文键（content/prompt…）不进入候选，因此含空格的正文不再被当路径误拦。
 * 字符串值本身若是 JSON 对象/数组文本，解析后按内部键名递归（覆盖 JSON 字符串嵌路径）。
 */
function collectPathParams(v, out, depth = 0, inheritedKey = null) {
  if (depth > 6) return;
  if (typeof v === 'string') {
    const t = v.trim();
    // JSON 字符串：仅在 { } / [ ] 包裹且能解析时递归内部结构，避免误伤含花括号的正文。
    if (/^[\[{]/.test(t) && /[\]}]$/.test(t)) {
      let parsed;
      try { parsed = JSON.parse(t); } catch { /* 非 JSON，按普通字符串处理 */ }
      if (parsed && typeof parsed === 'object') {
        collectPathParams(parsed, out, depth + 1, null);
        return;
      }
    }
    if (inheritedKey && MCP_PATH_KEYS.has(normalizeKey(inheritedKey))) out.push(v);
    return;
  }
  if (Array.isArray(v)) {
    for (const x of v) collectPathParams(x, out, depth + 1, inheritedKey);
    return;
  }
  if (v && typeof v === 'object') {
    for (const [k, val] of Object.entries(v)) collectPathParams(val, out, depth + 1, k);
  }
}

/**
 * 把 file:// URI 解码成普通路径：file:///d:/x → d:/x；file://localhost/d:/x → d:/x；
 * /D:/x → D:/x；%20 等 percent-encoding 还原。非 file scheme 原样返回。
 */
function decodeFileUri(s) {
  const m = s.match(/^file:\/\/(?:localhost)?(\/.*)$/i);
  if (!m) return s;
  let p = m[1];
  // /D:/... → D:/...（Windows 盘符），POSIX /path 保持前导 /
  p = p.replace(/^\/([A-Za-z])(:)/, '$1$2');
  try { p = decodeURIComponent(p); } catch { /* 保留原样 */ }
  return p;
}

/**
 * MCP 工具兜底：插件按 mcp__* 或已配置 server 名识别 MCP 工具，但多数 MCP 工具参数里没有显式写信号。
 * 只对「路径型参数」（按 MCP_PATH_KEYS 判定）做路径落点检查；正文类参数一律跳过，避免误报。
 * 路径候选允许含空格（Windows 文件名），不再整条跳过；file:// URI 先解码再判定。
 */
function inspectMcpTool(ti, cwd, ownApp) {
  const candidates = [];
  collectPathParams(ti, candidates);
  for (const raw of candidates) {
    const s = decodeFileUri(raw.trim());
    if (!s) continue;
    // 占位符路径：$VAR/、${VAR}/、%VAR%/、~/ —— 变量值 hook 拿不到，
    // 按期后缀是"相对某根的仓库内路径"做符号化判定：后缀命中受保护路径即拦。
    const ph = s.match(/^(?:\$[A-Za-z_]\w*|\$\{[A-Za-z_]\w*\}|%[A-Za-z_]\w*%|~)[\\/](.+)$/);
    if (ph) {
      const suffix = ph[1].replace(/\\/g, '/');
      if (isProtected(suffix, ownApp)) {
        return { denied: true, reason: `MCP 写入被拦截：占位符路径 "${s}" 的后缀 ${suffix} 指向受保护路径` };
      }
      continue;
    }
    if (!/[\\/]/.test(s)) {
      // 裸文件名：pathProtected 会按 cwd 解析成 app 自己的文件而放行，但 MCP 工具
      // 可能以仓库根为基准，README.md / .dev.vars.* 等根文件会被漏掉。
      // 精准判定：命中根文件全集时，若 app 内真实存在同名文件则放行（如 package.json），
      // 否则按根文件拦截。ownApp 无法判定时 fail-closed 拦截。
      const lower = s.toLowerCase();
      const isRootFileName = ROOT_FILES.has(lower) || lower.startsWith('.dev.vars.');
      if (!isRootFileName) continue;
      let existsInApp = false;
      if (ownApp) {
        try { existsInApp = fs.existsSync(path.join(REPO_ROOT, 'apps', ownApp, s)); } catch { /* fail-closed */ }
      }
      if (!existsInApp) {
        return { denied: true, reason: `MCP 写入被拦截：根文件名 "${s}"（无 app 内同名文件）` };
      }
      continue;
    }
    const rel = pathProtected(s, cwd, ownApp);
    if (rel) return { denied: true, reason: `MCP 写入被拦截：参数 "${s}" 解析到脚手架/其它 app (${rel || '.'})` };
  }
  return { denied: false };
}

/**
 * 纯判定逻辑，供 OpenCode 插件与单测直接调用。
 * input: { cwd, tool, input, mcpServers? }；兼容旧字段 tool_name / tool_input。
 */
export function evaluate(input = {}) {
  const cwd = input.cwd || process.cwd();
  const tool = String(input.tool ?? input.tool_name ?? '');
  const ti = input.input ?? input.tool_input ?? {};
  const mcpServers = Array.isArray(input.mcpServers) ? input.mcpServers : [];
  const ownApp = detectOwnApp(cwd);
  try {
    if (/^(shell|bash)$/i.test(tool)) {
      const workdir = typeof ti.workdir === 'string' && ti.workdir ? resolveToken(ti.workdir, cwd) : cwd;
      return inspectBash(ti.command || '', workdir, ownApp);
    }
    if (/^patch$/i.test(tool) || /^apply_patch$/i.test(tool)) {
      return inspectPatchTool(ti, cwd, ownApp);
    }
    if (/^(write|edit|multi_edit|notebookedit|generate_image|generate_video)$/i.test(tool)) {
      return inspectFileTool(ti, cwd, ownApp);
    }
    if (isMcpTool(tool, mcpServers)) return inspectMcpTool(ti, cwd, ownApp);
  } catch {
    // fail-open：任何内部异常都放行，不卡死会话
  }
  return { denied: false };
}
