/**
 * 组织配置适配层。
 *
 * 组织事实在 config/organization.json（运营直接改 JSON）；
 * 本文件补回计算字段 availableLanguage，并保留 organizationFor() 的回落逻辑。
 */
import raw from '../../content/config/organization.json' with { type: 'json' };
import { LOCALES, LOCALE_META, type Locale } from '@astro-framework/core';

export const ORGANIZATION = {
  ...raw,
  contactPoint: {
    ...raw.contactPoint,
    // 语言表来自单一事实源 routing.ts，不进 JSON
    availableLanguage: LOCALES.map((l) => LOCALE_META[l].htmlLang),
  },
};

/** 取某语言下的组织信息，用于页面显示与结构化数据 */
export function organizationFor(locale: Locale) {
  const tr = (
    ORGANIZATION.locales as Partial<Record<Locale, (typeof ORGANIZATION.locales)['zh']>>
  )[locale];

  return {
    name: ORGANIZATION.name,
    legalName: ORGANIZATION.legalName,
    logo: ORGANIZATION.logo,
    foundingDate: ORGANIZATION.foundingDate,
    certifications: ORGANIZATION.certifications,
    qualityFacts: tr?.qualityFacts ?? ORGANIZATION.qualityFacts,
    description: tr?.description ?? ORGANIZATION.description,
    address: tr?.address ?? ORGANIZATION.address,
    contactPoint: ORGANIZATION.contactPoint,
    sameAs: ORGANIZATION.sameAs,
  };
}
