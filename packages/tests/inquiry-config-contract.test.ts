import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  INQUIRY_RUNTIME_CONFIG,
  REQUIRED_INQUIRY_SECRETS,
  TURNSTILE_ACTION,
  missingInquiryBuildVars,
} from '../tooling/shared/inquiry-config.mjs';
import { REQUIRED_SECRETS } from '../tooling/check-secrets.mjs';
import { assertInquiryBuildConfig } from '../tooling/build-guard.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

describe('询盘运行配置契约', () => {
  it('清单中的必需键都声明在 handler 的 Env 接口中', () => {
    const source = fs.readFileSync(path.join(REPO, 'packages/inquiry/src/handler.ts'), 'utf8');
    const sf = ts.createSourceFile('handler.ts', source, ts.ScriptTarget.Latest, true);
    let envKeys: string[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isInterfaceDeclaration(node) && node.name.text === 'Env') {
        envKeys = node.members
          .map((member) => (member.name && ts.isIdentifier(member.name) ? member.name.text : ''))
          .filter(Boolean);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);

    expect(envKeys).toEqual(expect.arrayContaining([...REQUIRED_INQUIRY_SECRETS]));
  });

  it('发布门禁直接复用清单，没有第二份手写数组', () => {
    expect(REQUIRED_SECRETS).toBe(REQUIRED_INQUIRY_SECRETS);
    expect(REQUIRED_INQUIRY_SECRETS).toContain('RATE_LIMIT_HMAC_SECRET');
    expect(REQUIRED_INQUIRY_SECRETS).toContain('TURNSTILE_EXPECTED_HOSTNAME');
    expect(REQUIRED_INQUIRY_SECRETS).toContain('TURNSTILE_EXPECTED_ACTION');
  });

  it('两个 app 的 Turnstile widget action 与清单一致', () => {
    for (const app of ['industry', 'beauty']) {
      const source = fs.readFileSync(
        path.join(REPO, 'apps', app, 'src/components/pages/QuoteBody.astro'),
        'utf8'
      );
      const action = source.match(/data-action="([^"]+)"/)?.[1];
      expect(action, app).toBe(TURNSTILE_ACTION);
      expect(action, app).toBe(INQUIRY_RUNTIME_CONFIG.turnstileAction);
    }
  });

  it('发布构建要求的公开变量在清单中有声明', () => {
    expect(INQUIRY_RUNTIME_CONFIG.requiredBuildVars).toEqual(['PUBLIC_TURNSTILE_SITE_KEY']);
  });

  it('构建期变量缺失检测：缺失或空白返回键名，齐全返回空数组', () => {
    expect(missingInquiryBuildVars({})).toEqual(['PUBLIC_TURNSTILE_SITE_KEY']);
    expect(missingInquiryBuildVars({ PUBLIC_TURNSTILE_SITE_KEY: '   ' })).toEqual([
      'PUBLIC_TURNSTILE_SITE_KEY',
    ]);
    expect(missingInquiryBuildVars({ PUBLIC_TURNSTILE_SITE_KEY: '0xABC' })).toEqual([]);
  });

  it('严格构建（CF_PAGES=1 或 REQUIRE_INQUIRY_READY=1）缺 site key 即抛错，非严格不阻断', () => {
    expect(() => assertInquiryBuildConfig({})).not.toThrow();
    expect(() => assertInquiryBuildConfig({ CF_PAGES: '1' })).toThrow(/PUBLIC_TURNSTILE_SITE_KEY/);
    expect(() => assertInquiryBuildConfig({ REQUIRE_INQUIRY_READY: '1' })).toThrow(
      /PUBLIC_TURNSTILE_SITE_KEY/
    );
    expect(() =>
      assertInquiryBuildConfig({ CF_PAGES: '1', PUBLIC_TURNSTILE_SITE_KEY: '0xABC' })
    ).not.toThrow();
  });
});
