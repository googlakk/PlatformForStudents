import { describe, it, expect } from 'vitest';
import { MODES, buildChain, walk, show } from '../trainers/memory-mee/logic.js';

/** Предсказуемый генератор случайных чисел, чтобы тест не «моргал». */
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('цепочки Memory mee', () => {
  for (const mode of Object.keys(MODES)) {
    for (const digits of [1, 2]) {
      it(`режим ${mode}, ${digits}-значные: целые числа ≥ 0, ответ сходится`, () => {
        for (let seed = 1; seed <= 60; seed += 1) {
          for (const count of [3, 5, 8, 12]) {
            const rng = seeded(seed * 31 + count);
            const { seq, sum } = buildChain({ op: mode, count, digits }, rng);
            const steps = walk(seq);
            for (const { total } of steps) {
              expect(Number.isInteger(total)).toBe(true);
              expect(total).toBeGreaterThanOrEqual(0);
            }
            expect(steps.at(-1).total).toBe(sum);
            expect(seq.length).toBeLessThanOrEqual(count);
            for (const step of seq.slice(1)) expect(MODES[mode].ops).toContain(step.op);
          }
        }
      });
    }
  }

  it('режимы с обязательным действием его содержат', () => {
    for (const mode of ['mul', 'div', 'all']) {
      const need = [...MODES[mode].need];
      let hits = 0;
      for (let seed = 1; seed <= 40; seed += 1) {
        const { seq } = buildChain({ op: mode, count: 6, digits: 1 }, seeded(seed));
        if (need.some((op) => seq.some((s) => s.op === op))) hits += 1;
      }
      expect(hits).toBeGreaterThanOrEqual(38);
    }
  });

  it('показывает первое число без действия, остальные — с ним', () => {
    expect(show({ op: '', n: 7 }, 0)).toBe('7');
    expect(show({ op: '×', n: 3 }, 2)).toBe('×3');
  });
});
