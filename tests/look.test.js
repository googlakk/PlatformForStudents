import { describe, it, expect } from 'vitest';

describe('вид оформления', () => {
  it('читает сохранённый вид и игнорирует незнакомый', async () => {
    // look.js строит меню при импорте, поэтому подставляем минимальный document
    globalThis.document = { querySelector: () => null };
    const { savedLook, looks } = await import('../src/shared/look.js');
    const storage = (value) => ({ getItem: () => value });
    expect(looks.map((l) => l.id)).toEqual(['', 'vitrina', 'tetrad']);
    expect(savedLook(storage('tetrad'))).toBe('tetrad');
    expect(savedLook(storage('vitrina'))).toBe('vitrina');
    expect(savedLook(storage('neon'))).toBe('');
    expect(savedLook(storage(null))).toBe('');
    expect(
      savedLook({
        getItem: () => {
          throw new Error('нет доступа');
        },
      }),
    ).toBe('');
  });
});
