// Тест учителя: подбор примеров («На что умножаем»), редактирование и перепрохождение.
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MULTIPLIERS,
  askRetake,
  cancelRetake,
  editTest,
  isOutdated,
  multipliersText,
  questionsChanged,
  testFacts,
  type ClassTest,
  type TestConfig,
} from '../trainers/multiplication/logic/test-settings.ts';
import {
  DEFAULT_CONFIG,
  buildTest,
  classReport,
  pickNext,
  poolSize,
  withResult,
} from '../trainers/multiplication/logic/class-test.js';
import { factsOfTables } from '../trainers/multiplication/logic/facts.js';

const base: TestConfig = {
  tables: [4],
  multipliers: [...DEFAULT_MULTIPLIERS],
  count: 'all',
  seconds: 6,
  reversePairs: true,
  showResult: false,
};

describe('какие примеры попадают в тест', () => {
  it('по умолчанию нет лёгких × 1 и × 10', () => {
    expect(DEFAULT_CONFIG.multipliers).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    const keys = testFacts(base);
    expect(keys).toHaveLength(8);
    expect(keys).not.toContain('1x4');
    expect(keys).not.toContain('4x10');
  });

  it('в вопросах теста нет × 1 и × 10, даже с обратными парами', () => {
    const config = { ...base, tables: [2, 3, 4, 5, 6, 7, 8, 9] };
    const questions = buildTest(config);
    expect(questions.length).toBe(poolSize(config));
    for (const q of questions) {
      expect([q.a, q.b]).not.toContain(1);
      expect([q.a, q.b]).not.toContain(10);
    }
  });

  it('× 1 появляется, только если учитель сам его включил', () => {
    expect(testFacts({ tables: [4], multipliers: [1, 2] })).toEqual(['1x4', '2x4']);
    expect(testFacts({ tables: [1], multipliers: [2, 3] })).toEqual(['1x2', '1x3']);
  });

  it('6 × 7 и 7 × 6 — один пример', () => {
    expect(testFacts({ tables: [6, 7], multipliers: [6, 7] }).sort()).toEqual([
      '6x6',
      '6x7',
      '7x7',
    ]);
  });

  it('таблицы 11 и 12 умножаются на выбранные множители', () => {
    expect(testFacts({ tables: [12], multipliers: [2, 3] })).toEqual(['2x12', '3x12']);
  });

  it('старый тест без «На что умножаем» не меняется: второй множитель 1–10', () => {
    expect(testFacts({ tables: [9] })).toEqual(factsOfTables([9]));
    expect(multipliersText({ tables: [9] })).toBe('1–10');
  });

  it('подпись множителей', () => {
    expect(multipliersText(base)).toBe('2–9');
    expect(multipliersText({ tables: [4], multipliers: [7, 2, 3] })).toBe('2, 3, 7');
  });
});

describe('редактирование теста', () => {
  const answer = { key: '2x4', a: 2, b: 4, correct: true, ms: 2000 };
  const test: ClassTest = {
    config: base,
    results: withResult({}, 'a', [answer], '2026-12-08T10:00:00Z', 1),
  };

  it('смена «показывать результат» не делает результаты устаревшими', () => {
    const edited = editTest(test, { ...base, showResult: true });
    expect(edited.version).toBe(1);
    expect(isOutdated(edited, edited.results?.a)).toBe(false);
  });

  it('смена вопросов: результаты остаются, но помечаются «по старым настройкам»', () => {
    const edited = editTest(test, { ...base, tables: [4, 7] });
    expect(edited.version).toBe(2);
    expect(edited.results?.a?.status).toBe('done');
    expect(isOutdated(edited, edited.results?.a)).toBe(true);
    const cls = { pupils: [{ id: 'a', name: 'Айбек' }] };
    expect(classReport(edited, cls)).toMatchObject({ done: 1, outdated: 1 });
  });

  it('после перепрохождения пометка снимается', () => {
    const edited = editTest(test, { ...base, seconds: 3 });
    const results = withResult(
      edited.results,
      'a',
      [answer],
      '2026-12-08T11:00:00Z',
      edited.version,
    );
    expect(isOutdated({ ...edited, results }, results.a)).toBe(false);
  });

  it('старый тест с явными 1–10 — те же вопросы', () => {
    const legacy = { ...base, tables: [9], multipliers: undefined };
    expect(
      questionsChanged(legacy, { ...legacy, multipliers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }),
    ).toBe(false);
    expect(questionsChanged(legacy, { ...legacy, multipliers: [2, 3] })).toBe(true);
  });
});

describe('перепройти всем классом', () => {
  const cls = {
    pupils: [
      { id: 'a', name: 'Айбек' },
      { id: 'b', name: 'Бегимай' },
      { id: 'c', name: 'Чынара' },
    ],
  };
  const answer = { key: '2x4', a: 2, b: 4, correct: true, ms: 2000 };
  let results = withResult({}, 'a', [answer], '2026-12-08T10:00:00Z');
  results = withResult(results, 'b', [answer], '2026-12-08T10:05:00Z');

  it('прежний результат в отчёте, пока ученик не пройдёт заново', () => {
    const asked = askRetake(results, ['a', 'b', 'c']);
    expect(asked.c).toBeUndefined(); // ещё не проходил — и так в очереди
    const report = classReport({ config: base, results: asked }, cls);
    expect(report).toMatchObject({ done: 2, retakes: 2 });
  });

  it('очередь: сначала ждущие, потом те, кто проходит заново', () => {
    const asked = askRetake(results, ['a', 'b']);
    const pupils = classReport({ config: base, results: asked }, cls).pupils;
    expect(pickNext(pupils)?.id).toBe('c');
    const withC = withResult(asked, 'c', [answer], '2026-12-08T10:10:00Z');
    expect(pickNext(classReport({ config: base, results: withC }, cls).pupils)?.id).toBe('a');
  });

  it('новая попытка снимает отметку «пройдёт заново»', () => {
    const asked = askRetake(results, ['a']);
    const again = withResult(asked, 'a', [answer], '2026-12-08T11:00:00Z');
    expect(again.a?.retake).toBeUndefined();
  });

  it('учитель может отменить перепрохождение', () => {
    const asked = askRetake(results, ['a']);
    expect(cancelRetake(asked, 'a').a?.retake).toBeUndefined();
  });
});
