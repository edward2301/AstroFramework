#!/usr/bin/env node
/**
 * 框架统一版本检查（单仓库所有 workspace 共用根 package.json 的版本号）。
 *
 * 检查：
 *  1. 根 package.json 的 version 是合法 semver；
 *  2. 所有 apps/* 与 packages/* 的 package.json version 与根一致；
 *  3. package-lock.json 的根版本与各 workspace 条目版本一致；
 *  4. CHANGELOG.md 存在当前版本标题（## [x.y.z] 或 ## x.y.z）。
 *
 * 发布时一次性更新根 package、所有 workspace package 与 lockfile。
 * 退出码 1 = 有漂移；可与单测共用 checkVersion({ repoRoot })。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function readJson(abs, label, issues) {
  if (!fs.existsSync(abs)) {
    issues.push(`${label}: 文件不存在`);
    return undefined;
  }
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (error) {
    issues.push(`${label}: JSON 解析失败（${error instanceof Error ? error.message : String(error)}）`);
    return undefined;
  }
}

function listWorkspaceDirs(repoRoot, group) {
  const dir = path.join(repoRoot, group);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .filter((name) => {
      const pkg = path.join(dir, name, 'package.json');
      if (!fs.existsSync(pkg)) return false;
      return true;
    })
    .map((name) => `${group}/${name}`);
}

/**
 * @param {{ repoRoot?: string }} [options]
 * @returns {string[]} 问题列表；空数组表示通过
 */
export function checkVersion({ repoRoot = REPO_ROOT } = {}) {
  const issues = [];
  const rootRel = 'package.json';
  const rootPkg = readJson(path.join(repoRoot, rootRel), rootRel, issues);
  if (!rootPkg) return issues;
  const version = rootPkg.version;
  if (typeof version !== 'string' || !SEMVER.test(version)) {
    issues.push(`${rootRel}: version「${String(version ?? '')}」不是合法 semver`);
    return issues;
  }

  const workspaceRels = [
    ...listWorkspaceDirs(repoRoot, 'apps'),
    ...listWorkspaceDirs(repoRoot, 'packages'),
  ];

  // 2) workspace package.json 版本一致
  for (const rel of workspaceRels) {
    const file = `${rel}/package.json`;
    const pkg = readJson(path.join(repoRoot, file), file, issues);
    if (!pkg) continue;
    if (pkg.version !== version) {
      issues.push(`${file}: version「${String(pkg.version ?? '')}」与根 package.json「${version}」不一致`);
    }
  }

  // 3) package-lock 根与 workspace 版本一致
  const lockRel = 'package-lock.json';
  const lock = readJson(path.join(repoRoot, lockRel), lockRel, issues);
  if (lock) {
    if (lock.version !== version) {
      issues.push(`${lockRel}: 根 version「${String(lock.version ?? '')}」与根 package.json「${version}」不一致`);
    }
    const rootEntry = lock.packages?.[''];
    if (!rootEntry) {
      issues.push(`${lockRel}: packages[""] 条目不存在`);
    } else if (rootEntry.version !== version) {
      issues.push(
        `${lockRel}: packages[""].version「${String(rootEntry.version ?? '')}」与根 package.json「${version}」不一致`
      );
    }
    for (const rel of workspaceRels) {
      const entry = lock.packages?.[rel];
      if (!entry) {
        issues.push(`${lockRel}: 缺少 workspace 条目 packages["${rel}"]`);
      } else if (entry.version !== version) {
        issues.push(
          `${lockRel}: packages["${rel}"].version「${String(entry.version ?? '')}」与根 package.json「${version}」不一致`
        );
      }
    }
  }

  // 4) CHANGELOG 存在当前版本标题
  const changelogRel = 'CHANGELOG.md';
  const changelogAbs = path.join(repoRoot, changelogRel);
  if (!fs.existsSync(changelogAbs)) {
    issues.push(`${changelogRel}: 文件不存在（需包含当前版本 ${version} 的标题）`);
  } else {
    const text = fs.readFileSync(changelogAbs, 'utf8');
    const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const heading = new RegExp(`^##\\s+\\[?${escaped}\\]?(?:\\s|$)`, 'm');
    if (!heading.test(text)) {
      issues.push(`${changelogRel}: 缺少当前版本标题（应为「## [${version}]」）`);
    }
  }

  return issues;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const issues = checkVersion();
  if (issues.length) {
    for (const issue of issues) console.error(`✗ ${issue}`);
    console.error(`\n[check:version] 发现 ${issues.length} 个版本不一致问题`);
    process.exit(1);
  }
  const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  console.log(`[check:version] 通过（统一版本 ${rootPkg.version}）`);
}
