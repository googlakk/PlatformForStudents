// Тест учителя: повторная попытка ученика заменяет прежний результат.
import { describe, it, expect } from 'vitest';
import { classReport, pickNext, withResult } from '../trainers/multiplication/logic/class-test.js';

const cls = {
  pupils: [
    { id: 'a', name: 'Айбек' },
    { id: 'b', name: 'Бегимай' },
    { id: 'c', name: 'Чынара' },
  ],
};
const config = { tables: [2], count: 2, seconds: 6 };
const answer = (correct: boolean) => ({ key: '2x3', a: 2, b: 3, correct, ms: 2000 });

describe('кто следующий в очереди', () => {
  it('без выбора — первый ждущий', () => {
    const test = { config, results: { a: { status: 'done', answers: [answer(true)] } } };
    expect(pickNext(classReport(test, cls).pupils)?.id).toBe('b');
  });

  it('учитель может выбрать ученика, который уже прошёл тест', () => {
    const test = { config, results: { a: { status: 'done', answers: [answer(true)] } } };
    const next = pickNext(classReport(test, cls).pupils, 'a');
    expect(next?.id).toBe('a');
    expect(next?.status).toBe('done');
  });

  it('все прошли и никто не выбран — следующего нет', () => {
    const done = { status: 'done', answers: [answer(true)] };
    const test = { config, results: { a: done, b: done, c: done } };
    expect(pickNext(classReport(test, cls).pupils)).toBeNull();
  });
});

describe('пройти заново', () => {
  it('новая попытка заменяет старую в отчёте', () => {
    let results = withResult({}, 'a', [answer(false), answer(false)], '2026-12-03T08:00:00Z');
    expect(classReport({ config, results }, cls).pupils[0]).toMatchObject({ percent: 0 });

    results = withResult(results, 'a', [answer(true), answer(true)], '2026-12-03T08:10:00Z');
    const report = classReport({ config, results }, cls);
    expect(report.pupils[0]).toMatchObject({
      status: 'done',
      percent: 100,
      finishedAt: '2026-12-03T08:10:00Z',
    });
    expect(report.done).toBe(1);
  });

  it('результаты других учеников не трогает', () => {
    const before = withResult({}, 'b', [answer(true)], 't1');
    const after = withResult(before, 'a', [answer(false)], 't2');
    expect(after.b).toEqual(before.b);
  });
});
