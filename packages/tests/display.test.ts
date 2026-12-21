import { describe, expect, it } from 'vitest';
import { displayName, nameContainsCode } from '@app/src/lib/utils/display';

/**
 * 型号展示名只有一处实现：H1、图片 alt、结构化数据、目录表共用。
 * 回归点：name 等于 code 时曾渲染成「A1 A1」。
 */
describe('displayName', () => {
  it('name 与 code 相同时不重复（型号页 H1 的主 bug）', () => {
    expect(displayName('A1', 'A1')).toBe('A1');
  });

  it('name 已含 code 时原样返回', () => {
    expect(displayName('A1', 'Model A1')).toBe('Model A1');
    expect(displayName('A1', 'A1 pressure transmitter')).toBe('A1 pressure transmitter');
  });

  it('name 不含 code 时补前缀', () => {
    expect(displayName('A1', 'Pressure Transmitter')).toBe('A1 Pressure Transmitter');
    expect(displayName('A1', '压力变送器')).toBe('A1 压力变送器');
  });

  it('按词边界匹配，A1 不命中 A123', () => {
    expect(nameContainsCode('A1', 'A123')).toBe(false);
    expect(displayName('A1', 'A123')).toBe('A1 A123');
  });

  it('大小写不敏感，且正确转义正则元字符', () => {
    expect(displayName('a1', 'A1')).toBe('A1');
    expect(displayName('A.1', 'A.1 sensor')).toBe('A.1 sensor');
    expect(displayName('A.1', 'A21 sensor')).toBe('A.1 A21 sensor');
  });
});
