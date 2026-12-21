/**
 * 型号展示名：全站唯一规则。
 *
 * 型号数据里 `name` 常常就是型号本体（如 `name: "A1"`），与 `code` 相同；
 * 也有写成 `"Model A1"` 的。直接拼 `${code} ${name}` 会产出「A1 A1」，
 * 所以先判 name 是否已含 code，再决定是否需要补前缀。
 *
 * 按词边界匹配（大小写不敏感），避免 A1 误命中 A123。
 * H1、图片 alt、结构化数据、目录表必须共用本函数，否则同一页会出现两种标题。
 */
export function nameContainsCode(code: string, name: string): boolean {
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(name);
}

/** 展示名：name 已含 code 时直接用 name，否则补成「code name」 */
export function displayName(code: string, name: string): string {
  return nameContainsCode(code, name) ? name : `${code} ${name}`;
}
