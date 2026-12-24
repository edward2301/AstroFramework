import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * validate-content.mjs 顶层执行且失败时直接 process.exit(1)，不能 import 单测。
 * 这里用临时夹具做集成断言：把脚本连同 src/public 复制进仓库内的临时目录
 * （脚本相对 import 的 TS 模块依赖仓库 node_modules，夹具必须留在仓库树内），
 * 改写夹具里的配置/内容后以子进程运行，检查输出与退出码。
 */
const REPO = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const tmpRoot = fs.mkdtempSync(path.join(REPO, '.validate-config-'));
afterAll(() => fs.rmSync(tmpRoot, { recursive: true, force: true }), 60000);

// 夹具按当前 APP 复制对应 app 的内容树；run.mjs test --all 会为每个 app 注入 APP 跑一遍。
const APP = process.env.APP ?? 'industry';
const APP_DIR = `apps/${APP}`;
const CONFIG_REL = `${APP_DIR}/content/config/vertical.json`;
const SCRIPT_REL = 'packages/tooling/validate-content.mjs';

function fixture(name: string): string {
  const dir = path.join(tmpRoot, name);
  fs.mkdirSync(path.join(dir, 'packages/tooling'), { recursive: true });
  fs.copyFileSync(path.join(REPO, SCRIPT_REL), path.join(dir, SCRIPT_REL));
  // 脚本经 getAppContext() 解析路径；把助手也复制进夹具，使 REPO_ROOT 落在夹具目录。
  fs.mkdirSync(path.join(dir, 'packages/tooling/shared'), { recursive: true });
  fs.copyFileSync(
    path.join(REPO, 'packages/tooling/shared/app-context.mjs'),
    path.join(dir, 'packages/tooling/shared/app-context.mjs')
  );
  fs.copyFileSync(
    path.join(REPO, 'packages/tooling/shared/industry-loader.mjs'),
    path.join(dir, 'packages/tooling/shared/industry-loader.mjs')
  );
  fs.mkdirSync(path.join(dir, APP_DIR), { recursive: true });
  // 只读的 src / public 用符号链接复用（validate-content 只读它们，测试也不改写）；
  // 仅复制会被用例改写的内容目录，避免每个夹具重复搬运图片/PDF 等大文件。
  for (const sub of ['src', 'public']) {
    fs.symlinkSync(path.join(REPO, APP_DIR, sub), path.join(dir, APP_DIR, sub), 'junction');
  }
  for (const sub of ['content/data', 'content/config', 'content/pages']) {
    fs.cpSync(path.join(REPO, APP_DIR, sub), path.join(dir, APP_DIR, sub), { recursive: true });
  }
  // site 已通过 contentDir 读自己内容树的 config/pages，夹具内建同名 app 内容树即可。
  const nm = path.join(dir, 'node_modules', '@astro-framework');
  fs.mkdirSync(nm, { recursive: true });
  fs.symlinkSync(path.join(REPO, 'node_modules', '@astro-framework', 'content'), path.join(nm, 'content'), 'junction');
  fs.symlinkSync(path.join(REPO, 'node_modules', '@astro-framework', 'core'), path.join(nm, 'core'), 'junction');
  return dir;
}

function editJson(dir: string, rel: string, mutate: (data: any) => void): void {
  const full = path.join(dir, rel);
  const data = JSON.parse(fs.readFileSync(full, 'utf8'));
  mutate(data);
  fs.writeFileSync(full, `${JSON.stringify(data, null, 2)}\n`);
}

function runValidate(dir: string, strict = false): { status: number | null; output: string } {
  const env = { ...process.env };
  delete env.REQUIRE_REAL_CONTENT;
  if (strict) env.REQUIRE_REAL_CONTENT = '1';
  const res = spawnSync(process.execPath, [SCRIPT_REL], {
    cwd: dir,
    env,
    encoding: 'utf8',
  });
  if (res.error) throw res.error;
  return { status: res.status, output: `${res.stdout ?? ''}${res.stderr ?? ''}` };
}

/** 脚本按「警告 / 错误」分节输出；确认消息落在哪一侧，而不是只看退出码 */
function section(output: string, label: '警告' | '错误'): string {
  const rest = output.slice(output.indexOf(`\n${label}（`));
  if (!rest.startsWith(`\n${label}（`)) return '';
  const after = rest.slice(1);
  const end = after.search(/\n(?:警告（|错误（|\[校验\])/);
  return end === -1 ? rest : rest.slice(0, end + 1);
}

describe('validate-content 配置软校验', () => {
  it('owns 词未出现时默认告警，严格模式升级为错误', () => {
    const dir = fixture('owns-missing');
    editJson(dir, CONFIG_REL, (c) => {
      c.seo.keywordOwnership.home.owns.push('__NEVER_USED_OWN__');
    });

    const normal = runValidate(dir);
    expect(normal.status).toBe(0);
    expect(section(normal.output, '警告')).toContain('owns 词「__NEVER_USED_OWN__」');

    const strict = runValidate(dir, true);
    expect(strict.status).toBe(1);
    expect(section(strict.output, '错误')).toContain('owns 词「__NEVER_USED_OWN__」');
  });

  it('owns 词在任一页文案中出现即不报；含 ?/& 的查询串词跳过', () => {
    const dir = fixture('owns-skip');
    editJson(dir, CONFIG_REL, (c) => {
      // OEM 出现在 home/about 的 SEO 文案里，但由 faq 声明——全站消费，不限声明页
      c.seo.keywordOwnership.faq.owns.push('OEM', '?probe=never', '&probe2=never');
    });

    const { status, output } = runValidate(dir);
    expect(status).toBe(0);
    expect(section(output, '警告')).not.toContain('faq 声明的 owns 词');
  });

  it('维度 id 未出现在任何型号 specs 时默认告警，严格模式升级为错误', () => {
    const dir = fixture('alias-missing');
    editJson(dir, CONFIG_REL, (c) => {
      c.conditions.dimensions[0].id = '__NO_SUCH_DIM__';
    });

    const normal = runValidate(dir);
    expect(normal.status).toBe(0);
    expect(normal.output).toContain('维度 __NO_SUCH_DIM__ 的 id 未出现在任何型号 specs');

    const strict = runValidate(dir, true);
    expect(strict.status).toBe(1);
    // 不依赖 section() 截取：stdout/stderr 拼接顺序在 Windows/Linux 上不同，
    // 直接查整体输出即可判定升级是否生效，且跨平台稳定。
    expect(strict.output).toContain('维度 __NO_SUCH_DIM__ 的 id 未出现在任何型号 specs');
  });

  it('参数单源 specs 校验：featured 数不符即阻断（Stage C 集成）', () => {
    const dir = fixture('specs-check');
    // 参数单源后 specs 是唯一事实源；这里验证 validate-content 对 specs 的集成校验。
    const normal = runValidate(dir);
    expect(normal.status).toBe(0);

    // 制造 featured 数错误：把首个 featured 改为 false，使 featured != keyParamCount。
    editJson(dir, `${APP_DIR}/content/data/models/a1.json`, (m) => {
      const first = m.specs.find((s: { featured: boolean }) => s.featured);
      if (first) first.featured = false;
    });
    const bad = runValidate(dir);
    expect(bad.status).toBe(1);
    expect(section(bad.output, '错误')).toMatch(/specs featured 数/);
    expect(section(bad.output, '错误')).toContain('a1.json');
  });

  it('参数单源 specs 校验：id 缺字典标签默认告警，严格模式升级为错误', () => {
    const dir = fixture('specs-label');
    const dictPath = `${APP_DIR}/content/dict/domain.json`;
    // 夹具未复制 dict，先补入真实字典再删一个 id 的标签。
    fs.mkdirSync(path.join(dir, APP_DIR, 'content/dict'), { recursive: true });
    fs.copyFileSync(
      path.join(REPO, APP_DIR, 'content/dict/domain.json'),
      path.join(dir, dictPath)
    );
    const cfg = JSON.parse(fs.readFileSync(path.join(REPO, CONFIG_REL), 'utf8'));
    const firstSpecId = cfg.schema.model.specs[0].id;
    editJson(dir, dictPath, (d) => {
      for (const lang of Object.keys(d)) delete d[lang]?.model?.spec?.[firstSpecId];
    });
    const normal = runValidate(dir);
    expect(normal.status).toBe(0);
    expect(section(normal.output, '警告')).toMatch(/model\.spec 缺少标签/);
    const strict = runValidate(dir, true);
    expect(strict.status).toBe(1);
    expect(section(strict.output, '错误')).toMatch(/model\.spec 缺少标签/);
  });

  it('requiredTranslation 未知集合直接 fail，不再静默跳过', () => {
    const dir = fixture('unknown-collection');
    editJson(dir, CONFIG_REL, (c) => {
      const rt = c.schema.requiredTranslation;
      rt.categorie = rt.categories;
      delete rt.categories;
    });

    const { status, output } = runValidate(dir);
    expect(status).toBe(1);
    expect(section(output, '错误')).toContain('未知集合「categorie」');
  });

  it('requiredTranslation 已知集合仍执行原有译文字段校验', () => {
    const dir = fixture('known-collection');
    editJson(dir, `${APP_DIR}/content/data/categories/category-a.json`, (c) => {
      c.locales.zh.name = '';
    });

    const { status, output } = runValidate(dir);
    expect(status).toBe(1);
    expect(section(output, '错误')).toContain('中文译文缺少字段 name');
  });

  it('specs 参数放到错误规格组时阻断（id → group 精确映射）', () => {
    const dir = fixture('spec-group-mismatch');
    editJson(dir, CONFIG_REL, (c) => {
      c.schema.model.specs[0].group = '__SHIFTED__';
      c.schema.model.specGroups.push('__SHIFTED__'); // 配置自身仍闭环，只制造内容映射错误
    });
    const { status, output } = runValidate(dir);
    expect(status).toBe(1);
    expect(section(output, '错误')).toMatch(/group 应为 __SHIFTED__/);
  });

  it('行业配置同一参数 id 重复声明时阻断', () => {
    const dir = fixture('spec-id-duplicate');
    editJson(dir, CONFIG_REL, (c) => {
      c.schema.model.specs.push({ ...c.schema.model.specs[0] });
    });
    const { status, output } = runValidate(dir);
    expect(status).toBe(1);
    expect(section(output, '错误')).toMatch(/id 重复/);
  });

  it('行业配置参数引用未登记的 group 时阻断', () => {
    const dir = fixture('spec-group-unregistered');
    editJson(dir, CONFIG_REL, (c) => {
      c.schema.model.specs[0].group = '__NO_GROUP__';
    });
    const { status, output } = runValidate(dir);
    expect(status).toBe(1);
    expect(section(output, '错误')).toMatch(/未在 schema.model.specGroups 中登记/);
  });

  it('品类对比列引用未登记的参数 id 时阻断', () => {
    const dir = fixture('comparison-unknown-id');
    editJson(dir, `${APP_DIR}/content/data/categories/category-a.json`, (c) => {
      c.comparisonParams[0] = '__UNKNOWN_PARAM__';
    });
    const { status, output } = runValidate(dir);
    expect(status).toBe(1);
    expect(section(output, '错误')).toMatch(/对比表列 __UNKNOWN_PARAM__ 未在行业配置/);
  });

  it('已发布页面正文含 TODO 默认告警，严格模式升级为错误', () => {
    const dir = fixture('published-body-todo');
    const rel = `${APP_DIR}/content/pages/about.json`;
    editJson(dir, rel, (p) => {
      p.content.en.current = 'TODO 正文待确认';
    });
    const relaxed = runValidate(dir);
    expect(relaxed.status).toBe(0);
    expect(section(relaxed.output, '警告')).toMatch(/已发布页面正文含占位词/);
    const strict = runValidate(dir, true);
    expect(strict.status).toBe(1);
    expect(section(strict.output, '错误')).toMatch(/已发布页面正文含占位词/);
  });

  it('draft 页面正文含 TODO 不触发已发布页占位词告警', () => {
    const dir = fixture('draft-body-todo');
    const rel = `${APP_DIR}/content/pages/about.json`;
    editJson(dir, rel, (p) => {
      p.draft = true;
      p.content.en.current = 'TODO 正文待确认';
    });
    const { status, output } = runValidate(dir);
    expect(status).toBe(0);
    expect(output).not.toMatch(/已发布页面正文含占位词/);
  });
});
