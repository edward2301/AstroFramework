/**
 * 字典模板格式化与函数合成（框架固定）。
 *
 * 运营在 JSON 里只填字符串；这里在加载期把命名占位模板合成为同签名函数，
 * 组件里的 t(locale).home.lead(c, m) 等调用一行不用改。
 */

type FieldSpec = {
  readonly params: readonly string[];
  readonly source?: string;
  readonly unitKeys?: readonly [string, string];
};

/** 按 {name} 替换命名占位；未提供的占位符原样保留，便于发现漏填 */
export function format(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : all
  );
}

/** 把描述符声明的函数字段从模板合成为函数，直接改写字典对象 */
export function materialize(
  dict: Record<string, any>,
  locale: string,
  fields: Record<string, FieldSpec>
): void {
  for (const [path, spec] of Object.entries(fields)) {
    const segments = path.split('.');
    const last = segments.pop()!;
    const owner = segments.reduce<any>((acc, key) => acc?.[key], dict);
    if (!owner) throw new Error(`[dict] ${locale}:${path} 的父级不存在`);

    const template = owner[spec.source ?? last];
    if (typeof template !== 'string') {
      throw new Error(`[dict] ${locale}:${path} 缺少模板 ${spec.source ?? last}`);
    }

    owner[last] = (...args: (string | number)[]) => {
      const vars: Record<string, string | number> = Object.fromEntries(
        spec.params.map((param, i) => [param, args[i]])
      );
      if (spec.unitKeys && template.includes('{unit}')) {
        vars.unit = String(args[0]) === '1' ? owner[spec.unitKeys[0]] : owner[spec.unitKeys[1]];
      }
      return format(template, vars);
    };
  }
}
