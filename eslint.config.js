import eslintPluginAstro from 'eslint-plugin-astro';
import tseslint from 'typescript-eslint';
import globals from 'globals';

/**
 * 项目 ESLint 配置：覆盖 .astro、TS 与 MJS/JS 源码。
 * - .astro：eslint-plugin-astro 的 flat/recommended（astro-eslint-parser + TS parser）；
 * - TS/MJS/JS：typescript-eslint recommended + Node/Browser globals；
 * - 统一启用 @typescript-eslint/no-unused-vars（未使用导入/变量，`_` 前缀豁免）；
 * - 生成物与临时夹具目录不纳入。
 */
const unusedVars = [
  'error',
  {
    argsIgnorePattern: '^_',
    varsIgnorePattern: '^_',
    caughtErrorsIgnorePattern: '^_',
    ignoreRestSiblings: true,
  },
];

const codeFiles = ['**/*.{ts,mts,cts,mjs,cjs,js}'];

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.astro/**',
      '**/.validate-config-*/**',
      '**/test-results/**',
      'packages/tooling/app-templates/**',
    ],
  },
  ...eslintPluginAstro.configs['flat/recommended'],
  ...tseslint.configs.recommended.map((config) => ({ ...config, files: codeFiles })),
  {
    files: codeFiles,
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': unusedVars,
      // 业务视图里大量动态内容结构（sections / dict / any 视图）沿用 any，不为 lint 做类型重写
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['**/*.astro', '**/*.astro/**'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-unused-vars': unusedVars,
      // 内联交互脚本沿用 var（ES5 风格），避免为 lint 批量改写浏览器脚本
      'no-var': 'off',
    },
  },
];
