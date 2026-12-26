import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../tooling/hooks/guard-scaffold-write.mjs';

// 仓库根与 hook 脚本（相对本测试文件）
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOOK = path.join(REPO_ROOT, 'packages/tooling/hooks/guard-scaffold-write.mjs');
const BEAUTY = path.join(REPO_ROOT, 'apps/beauty').replace(/\\/g, '/');
const INDUSTRY = path.join(REPO_ROOT, 'apps/industry').replace(/\\/g, '/');
// 仓库根（正斜杠）与仓库根相对的 file URI，供路径断言跨平台使用（本地 Windows / CI Linux）
const REPO_POSIX = REPO_ROOT.replace(/\\/g, '/');
const fileUri = (rel: string) =>
  `file://${REPO_POSIX.startsWith('/') ? '' : '/'}${REPO_POSIX}/${rel}`;

/** 直接调用 hook 的纯判定函数，避免 150+ 次子进程启动；CLI 契约由下方单一用例覆盖。 */
function denied(cwd: string, tool_name: string, tool_input: Record<string, unknown>): boolean {
  return evaluate({ cwd, tool_name, tool_input }).denied;
}

it('CLI 入口：stdin JSON → stdout deny / fail-open 退出码 0', () => {
  const run = (input: object) =>
    spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8' });
  const blocked = run({ cwd: BEAUTY, tool_name: 'Bash', tool_input: { command: 'echo x > ../../package.json' } });
  expect(blocked.status).toBe(0);
  expect(JSON.parse(blocked.stdout).hookSpecificOutput.permissionDecision).toBe('deny');
  const allowed = run({ cwd: BEAUTY, tool_name: 'Bash', tool_input: { command: 'echo x > src/x' } });
  expect(allowed.status).toBe(0);
  expect(allowed.stdout.trim()).toBe('');
});

describe('guard-scaffold-write：写信号拦截', () => {
  it('拦截 Bash 写脚手架/对方 app/根文件', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../packages/core/x.ts' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'sed -i "s/a/b/" ../../apps/industry/content/x.json' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../package.json' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../README.md' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../CLAUDE.md' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../.claude/skills/x/SKILL.md' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../docs/x.md' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../.gitignore' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../.dev.vars.local' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../ops/x.md' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../templates/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../.vscode/x.json' })).toBe(true);
  });

  it('覆盖各类写命令形态', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'printf x > ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x | tee ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'touch ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'mkdir -p ../../packages/newdir' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'rm -rf ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'cp -t ../../packages src/own.txt' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'python -c "open(\'../../packages/x\',\'w\')"' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'python -c "from pathlib import Path; Path(\'../../packages/x\').write_text(\'x\')"' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'node -e "fs.writeFileSync(\'../../packages/x\',\'\')"' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'git apply ../../packages/p.patch' })).toBe(true);
  });

  it('覆盖 dd / install / rsync / truncate / git checkout 等写命令', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'dd if=x of=../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'install src ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'install -t ../../packages src' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'rsync a ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'truncate -s 0 ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'git checkout -- ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'git restore ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'git clean -f ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'unzip a.zip -d ../../packages' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'tar -xf a.tar -C ../../packages' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'ln -s evil ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'powershell -c "Set-Content ../../packages/x x"' })).toBe(true);
  }, 60000);

  it('新增写命令对自己 app 不误拦', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'dd if=x of=src/x' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'rsync a src/x' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'truncate -s 0 src/x' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'git checkout -- src/x' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'unzip a.zip -d src' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'tar -xf a.tar -C src' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'ln -s ../../packages src/link' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'powershell -c "Set-Content src/x x"' })).toBe(false);
  });

  it('覆盖 curl / wget 写文件', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'curl -o ../../packages/x http://a' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'curl --output=../../apps/industry/x http://a' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'wget -O ../../packages/x http://a' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'wget --output-document ../../docs/x http://a' })).toBe(true);
    // 只读与自己 app 内写入不误拦
    expect(denied(BEAUTY, 'Bash', { command: 'curl http://a' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'curl -o src/x.txt http://a' })).toBe(false);
  });

  it('MCP 工具参数中的受保护路径被拦截', () => {
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '../../packages/core/x.ts', content: 'x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__fs__write', { path: `${REPO_POSIX}/packages/x`, content: 'x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '../../apps/industry/x', content: 'x' })).toBe(true);
    // 自己 app 内路径与含斜杠的自然语言参数不误拦
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: 'src/x.ts', content: 'x' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__anything__tool', { command: 'git status', explanation: 'a/b' })).toBe(false);
  });

  it('MCP 路径参数含空格正常拦截，正文参数含路径不误报', () => {
    // 文件名含空格不再是放行漏洞
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '../../packages/my file.ts', content: 'x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: 'src/my file.ts', content: 'x' })).toBe(false);
    // content / prompt 是正文，不是路径参数：含路径也不误报
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: 'src/x.ts', content: '../../packages/x' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { prompt: 'write to ../../packages/x please' })).toBe(false);
    // 其它路径型键名（dest / paths 数组）仍正常拦截
    expect(denied(BEAUTY, 'mcp__fs__write', { dest: '../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__fs__write', { paths: ['../../packages/x'] })).toBe(true);
  });

  it('MCP file URI 解码后按真实路径判定', () => {
    // file:/// 与 file://localhost/ 形式，含 %20；uri/url/path 键都能拦
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { uri: fileUri('packages/x') })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { uri: fileUri('packages/x').replace('file://', 'file://localhost') })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { uri: fileUri('packages/my%20file.ts') })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: fileUri('packages/x') })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { url: fileUri('packages/x') })).toBe(true);
    // 自己 app、非 file scheme、仓库外路径不误拦
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { uri: fileUri('apps/beauty/src/x') })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { url: 'https://example.com/packages/x' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { uri: fileUri('../outside') })).toBe(false);
  });

  it('MCP 参数值为 JSON 字符串时解析其内嵌路径', () => {
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: '{"path":"../../packages/x"}' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: '{"path": "../../packages/x"}' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: '{"path":"README.md"}' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: `{"uri":"${fileUri('packages/x')}"}` })).toBe(true);
    // 嵌套对象与数组内的路径键
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: '{"opts":{"path":"../../packages/x"}}' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: '{"paths":["../../packages/x"]}' })).toBe(true);
    // 自己 app、正文键、非 JSON 花括号文本不误报
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: '{"path":"src/x.ts"}' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { content: '{"note":"go to ../../packages/x"}' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { input: 'use {path: ../../packages/x} in code' })).toBe(false);
  });

  it('MCP 占位符路径按后缀符号化判定', () => {
    // 占位符后缀命中受保护路径 → 拦（变量值 hook 拿不到，按后缀当仓库内路径判）
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '$HOME/packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '${workspace}/packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '%USERPROFILE%/packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '~/packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '$REPO_ROOT/packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '${ROOT}/README.md' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '${workspace}/apps/industry/x' })).toBe(true);
    // 后缀非受保护路径 / 自己 app → 放行，不过度误拦
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '$HOME/notes.txt' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '~/src/x.ts' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '${workspace}/apps/beauty/src/x' })).toBe(false);
    // 对照：真实相对路径仍正常拦截
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '../../packages/x' })).toBe(true);
  });

  it('MCP 裸文件名：根文件拦截，app 内同名文件放行', () => {
    // app 内不存在的根文件名 → 拦截
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: 'README.md', content: 'x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '.dev.vars.local', content: 'x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '.gitignore', content: 'x' })).toBe(true);
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: '.nvmrc', content: 'x' })).toBe(true);
    // app 内真实存在的同名文件 → 放行
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: 'package.json', content: 'x' })).toBe(false);
    // 非根文件名的裸文件名与自然语言参数 → 放行
    expect(denied(BEAUTY, 'mcp__filesystem__write_file', { path: 'x.ts', content: 'x' })).toBe(false);
    expect(denied(BEAUTY, 'mcp__anything__tool', { path: 'hello world.md', content: 'x' })).toBe(false);
    // 根目录会话（ownApp 无法判定）fail-closed 拦截
    expect(denied(REPO_ROOT.replace(/\\/g, '/'), 'mcp__filesystem__write_file', { path: 'README.md', content: 'x' })).toBe(true);
  });

  it('MCP 边界回归：自己 app 正常操作与正文参数不误拦', () => {
    const M = 'mcp__filesystem__write_file';
    // 自己 app 的各种路径形态
    expect(denied(BEAUTY, M, { path: 'src/x.ts' })).toBe(false);
    expect(denied(BEAUTY, M, { path: `${REPO_POSIX}/apps/beauty/src/x.ts` })).toBe(false);
    expect(denied(BEAUTY, M, { paths: ['src/a.ts', 'src/b.ts'] })).toBe(false);
    expect(denied(BEAUTY, M, { path: 'package.json' })).toBe(false); // app 内存在
    expect(denied(BEAUTY, M, { path: 'myfile.ts' })).toBe(false);    // 非根文件名
    // 正文/非路径键即便含受保护路径也不判
    expect(denied(BEAUTY, M, { path: 'src/x.ts', content: 'const p = "../../packages/x"' })).toBe(false);
    expect(denied(BEAUTY, M, { prompt: 'read ../../packages/x and summarize' })).toBe(false);
    expect(denied(BEAUTY, M, { description: 'see docs/foo for details' })).toBe(false);
    expect(denied(BEAUTY, M, { note: '../../packages/x' })).toBe(false);
    // 非 file scheme 的 URL、自己 app 的 file URI
    expect(denied(BEAUTY, M, { url: 'https://example.com/docs/packages/x' })).toBe(false);
    expect(denied(BEAUTY, M, { uri: fileUri('apps/beauty/src/x') })).toBe(false);
    // JSON 内嵌自己 app path / 正文 content
    expect(denied(BEAUTY, M, { input: '{"path":"src/x.ts"}' })).toBe(false);
    expect(denied(BEAUTY, M, { input: '{"content":"../../packages/x"}' })).toBe(false);
    // 占位符后缀指向自己 app / 非受保护路径
    expect(denied(BEAUTY, M, { path: '$HOME/apps/beauty/src/x' })).toBe(false);
    expect(denied(BEAUTY, M, { path: '${ROOT}/APPS/BEAUTY/src/x' })).toBe(false);
    // 退化路径值放行
    for (const v of ['', '.', '..', '/', 'D:/']) {
      expect(denied(BEAUTY, M, { path: v })).toBe(false);
    }
    // 混合参数：正常 path + 正文里正好有受保护路径样式，不误拦
    expect(denied(BEAUTY, M, { path: 'src/x.ts', content: 'ok', extra: '../../packages/x' })).toBe(false);
  }, 60000);

  it('MCP 边界回归：已知脆弱点的当前行为（非硬锁）', () => {
    const M = 'mcp__filesystem__write_file';
    // 脆弱点1：app 内不存在的 .dev.vars.* 会被当根文件拦——包括运营首次在自己 app 创建。
    // 当前两 app 均无该文件，拦是对的；但"先有文件才放行"是鸡生蛋边界，固定现状避免回归时误判。
    expect(denied(BEAUTY, M, { path: '.dev.vars.local' })).toBe(true);
    expect(denied(BEAUTY, M, { path: '.dev.vars.production' })).toBe(true);
    // 脆弱点2：占位符后缀含 .. 时，符号化判定按 isProtected 的 "../ 放行"语义放过。
    // 若工具把占位符展开成 apps/beauty，实际落点仍在自己 app，放行合理；固定现状。
    expect(denied(BEAUTY, M, { path: '$HOME/../beauty/src/x' })).toBe(false);
    // 嵌套在未知键下的路径键仍按路径判定（collectPathParams 递归所有对象）
    expect(denied(BEAUTY, M, { config: { path: '../../packages/x' } })).toBe(true);
  });

  it('拦截 Edit/Write/NotebookEdit 的脚手架路径', () => {
    expect(denied(BEAUTY, 'Write', { file_path: '../../packages/core/x.ts' })).toBe(true);
    expect(denied(BEAUTY, 'Edit', { file_path: 'apps/industry/src/x.js' })).toBe(true);
    expect(denied(BEAUTY, 'Write', { file_path: 'packages/core/x.ts' })).toBe(true);
    expect(denied(BEAUTY, 'NotebookEdit', { notebook_path: '../../packages/x.ipynb' })).toBe(true);
    expect(denied(BEAUTY, 'Edit', { file_path: '../../CLAUDE.md' })).toBe(true);
    expect(denied(BEAUTY, 'Write', { file_path: '../../.claude/skills/x/SKILL.md' })).toBe(true);
  });

  it('对方 app 方向正确', () => {
    expect(denied(INDUSTRY, 'Bash', { command: 'echo x > ../beauty/x' })).toBe(true);
    expect(denied(INDUSTRY, 'Bash', { command: 'echo x > ../../packages/x' })).toBe(true);
  });
});

describe('guard-scaffold-write：深度检查修复的绕过', () => {
  it('H1 引号内的 |/; 不再切开命令导致绕过', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'echo "a|b" > ../../packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: "echo 'x;y' > ../../packages/x" })).toBe(true);
  });

  it('H2 大小写不敏感（Windows）', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../Packages/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../APPS/INDUSTRY/x' })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../../PACKAGE.JSON' })).toBe(true);
  });

  it('M1 pushd 被识别为目录切换', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'pushd ../../packages && echo x > f.js' })).toBe(true);
  });

  it('M2 引号内的写信号不再移位 cd 基准', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'echo "a>b"; cd ../../packages && echo x > f.js' })).toBe(true);
  });

  it('转义反斜杠后的引号按真实闭合处理（不得绕过）', () => {
    // \\" = 转义反斜杠 + 真实闭合引号，尾部写命令必须被执行检测
    expect(denied(BEAUTY, 'Bash', { command: 'echo "a\\\\"; echo x > ../../packages/x' })).toBe(true);
  });

  it('引号内的 cd 不被当成目录切换（不误报）', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'echo "x; cd ../../packages" > src/own.txt' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'echo "x && cd ../../packages" > src/own.txt' })).toBe(false);
  });

  it('裸文件名按 cwd 解析（自己 app 不误报，仓库根才拦截）', () => {
    expect(denied(BEAUTY, 'Write', { file_path: 'README.md' })).toBe(false);
    expect(denied(BEAUTY, 'Write', { file_path: '.dev.vars.local' })).toBe(false);
    expect(denied(REPO_ROOT.replace(/\\/g, '/'), 'Bash', { command: 'echo x > README.md' })).toBe(true);
  });
});

describe('guard-scaffold-write：仓库外补丁内容检测', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-patch-'));
  const writePatch = (name: string, target: string) => {
    const p = path.join(tmp, name).replace(/\\/g, '/');
    fs.writeFileSync(p, `diff --git a/${target} b/${target}\n--- a/${target}\n+++ b/${target}\n@@ -1 +1 @@\n-a\n+b\n`);
    return p;
  };
  const github = writePatch('github.patch', '.github/workflows/release.yml');
  const own = writePatch('own.patch', 'src/x.ts');
  const pkg = writePatch('pkg.patch', 'packages/core/x.ts');

  it('git apply 仓库外补丁：内容改受保护路径则拦，改自己 app 放行', () => {
    expect(denied(BEAUTY, 'Bash', { command: `git apply ${github}` })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: `git apply ${pkg}` })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: `git apply ${own}` })).toBe(false);
  });

  it('patch 命令与 stdin 重定向同样检测', () => {
    expect(denied(BEAUTY, 'Bash', { command: `patch -p1 < ${github}` })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: `git apply < ${github}` })).toBe(true);
  });

  it('只读标志与不存在的补丁 fail-open', () => {
    expect(denied(BEAUTY, 'Bash', { command: `git apply --check ${github}` })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: `patch --dry-run < ${github}` })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: `git apply ${tmp}/nope.patch` })).toBe(false);
  });

  it('heredoc 内联补丁按 diff 目标判定', () => {
    const inline = (target: string) =>
      `git apply <<'EOF'\ndiff --git a/${target} b/${target}\n--- a/${target}\n+++ b/${target}\n@@ -1 +1 @@\n-a\n+b\nEOF`;
    expect(denied(BEAUTY, 'Bash', { command: inline('packages/core/x.ts') })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: inline('src/x.ts') })).toBe(false);
  });

  it('管道左侧补丁文件按 diff 目标判定', () => {
    expect(denied(BEAUTY, 'Bash', { command: `cat ${github} | git apply` })).toBe(true);
    expect(denied(BEAUTY, 'Bash', { command: `cat ${own} | git apply` })).toBe(false);
  });
});

describe('guard-scaffold-write：放行与容错', () => {
  it('自己 app 内的写放行（含同名文件）', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > src/own.txt' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > README.md' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'echo x > ../BEAUTY/x' })).toBe(false);
    expect(denied(BEAUTY, 'Edit', { file_path: 'src/styles/tokens.css' })).toBe(false);
    expect(denied(INDUSTRY, 'Bash', { command: 'echo x > src/x' })).toBe(false);
  });

  it('读命令放行', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'cat ../../packages/core/x.ts' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'git diff ../../packages/core/x.ts' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'npm run build' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: "grep -r 'foo > ../../packages/x' src" })).toBe(false);
  });

  it('只读标志与合法命令不误拦', () => {
    expect(denied(BEAUTY, 'Bash', { command: 'git apply --check ../../packages/p.patch' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'echo "path > ../../packages/x" > src/own.txt' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'sed -i "s/x/y/" own.txt && cat ../../packages/tooling/run.mjs' })).toBe(false);
    expect(denied(BEAUTY, 'Bash', { command: 'cp ../../packages/tooling/run.mjs dest' })).toBe(false);
  });

  it('malformed / 空输入 fail-open', () => {
    expect(denied(BEAUTY, 'Edit', { file_path: '' })).toBe(false);
    expect(denied(BEAUTY, '', {})).toBe(false);
  });
});
