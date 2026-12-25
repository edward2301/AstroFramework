/**
 * 把 @astro-framework/<appId> 及其子路径解析为已登记的 app id。
 *
 * app 包可能暴露子路径（如 /internal）；只看完整包名会漏掉 app 之间的越界引用。
 */
export function appForPackageSpecifier(specifier, appIds) {
  const match = /^@astro-framework\/([^/]+)(?:\/|$)/.exec(specifier);
  return match && appIds.has(match[1]) ? match[1] : null;
}
