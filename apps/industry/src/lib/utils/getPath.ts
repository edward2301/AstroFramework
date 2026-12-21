/** 按点路径读取嵌套对象的值（字典键 / 字段标签用） */
export function getPath(obj: unknown, key: string): unknown {
  return key.split('.').reduce<any>((acc, part) => acc?.[part], obj);
}
