/**
 * 旧路径回潮禁用表（tooling 守卫共用注册处）。
 *
 * 两张表形状相同（{re, msg}）但用途/扫描域不同，故分别具名导出、不合并：
 * - DOC_BANNED_TOKENS：check-doc-sync 逐行扫描文档全文（含「已数据化/删除线」豁免）
 * - SKILL_BANNED_PATHS：check-skills 只扫反引号 token、锚定开头
 * 新增旧路径约束时改这里，两个守卫同时生效。
 */

/** 文档全文禁用 token（check-doc-sync.mjs 使用） */
export const DOC_BANNED_TOKENS = [
  { re: /ACTIVE_ID/, msg: 'ACTIVE_ID 已删除；换行业改 config/load.ts 的静态 import' },
  { re: /sectionContent\(/, msg: 'sectionContent() 已删除；用 sectionSources.ts + 配置 sections' },
  { re: /entries\/\*\.ts|entries\/<[^>]+>\.ts/, msg: '页面条目已迁 JSON（entries/*.json）' },
  { re: /types\.ts 是配置结构唯一定义/, msg: 'IndustryConfig 的 owner 是 config-schema.ts' },
  { re: /models\.applications|models\.relatedCases/, msg: '型号上的 applications / relatedCases 字段已移除；关系由 applications.recommended / cases.config 单向声明' },
  { re: /@astro-framework\/content\/pages/, msg: '@astro-framework/content 只导出 ./schema；页面条目用相对路径导入 apps/<id>/content/pages/*.json' },
  { re: /共享骨架文件缺失/, msg: '共享骨架文件对账检查已移除；该报错不存在' },
  { re: /\.claude\b/, msg: '协作层已迁至 OpenCode（.opencode/ 与 opencode.json），不要回潮 .claude' },
  { re: /\bCLAUDE\.md\b/i, msg: 'AI 入口已改为 AGENTS.md，不要回潮 CLAUDE.md' },
];

/** 技能反引号路径禁用前缀（check-skills.mjs 使用，锚定 token 开头） */
export const SKILL_BANNED_PATHS = [
  { re: /^\.claude(?:\/|$)/, msg: '协作层已迁至 OpenCode（.opencode/ 与 opencode.json），不要回潮 .claude' },
  { re: /^CLAUDE\.md$/i, msg: 'AI 入口已改为 AGENTS.md，不要回潮 CLAUDE.md' },
  { re: /^entries\//, msg: '页面条目已迁到各 app 内容树的 pages/，不再用 entries/' },
  { re: /^src\//, msg: '源码在 apps/<id>/src/（默认 site），不再有根级 src/' },
  { re: /^scripts\//, msg: '脚本在 packages/tooling/，不再有根级 scripts/' },
  { re: /^deploy\//, msg: '部署手册在 ops/deploy/，不再有根级 deploy/' },
  { re: /^tests\//, msg: '测试在 packages/tests/，不再有根级 tests/' },
  { re: /^public\//, msg: '静态资产在 apps/<id>/public/（默认 site），不再有根级 public/' },
  { re: /^migrations\//, msg: 'migration 在 ops/migrations/，不再有根级 migrations/' },
  { re: /^data\/pages\/entries\//, msg: '页面条目已迁到各 app 内容树的 pages/' },
  { re: /^@astro-framework\/content\/pages/, msg: '@astro-framework/content 只导出 ./schema；页面条目用相对路径导入 apps/<id>/content/pages/*.json' },
];
