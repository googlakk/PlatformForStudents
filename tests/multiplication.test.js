// Логика «Звёздной таблицы»: факты, уровни звёзд, приёмы, тест класса и Excel.
import { describe, it, expect } from 'vitest';
import {
  BASE,
  EXTENDED,
  allFacts,
  factKey,
  factsOfTables,
  parseKey,
} from '../trainers/multiplication/logic/facts.js';
import {
  LEVEL,
  UNLOCK_CELLS,
  buildDailySet,
  emptyState,
  isExtendedUnlocked,
  levelOf,
  litCells,
  planToday,
  recordFactAnswer,
} from '../trainers/multiplication/logic/mastery.js';
import { hintFor, ruleForTable } from '../trainers/multiplication/logic/strategies.js';
import {
  buildTest,
  classReport,
  score,
  weakTables,
} from '../trainers/multiplication/logic/class-test.js';
import { reportFileName, reportSheets } from '../trainers/multiplication/logic/report-excel.js';
import { homePreview } from '../trainers/multiplication/preview.js';
import { memoryStorage } from './memory-storage.js';

const day = (text) => new Date(`${text}T12:00:00`);
const ok = (ms) => ({ correct: true, ms });

describe('факты', () => {
  it('6 × 7 и 7 × 6 — один факт', () => {
    expect(factKey(7, 6)).toBe('6x7');
    expect(parseKey('6x7')).toEqual([6, 7]);
  });

  it('в таблице 1–10 — 55 фактов, в 1–12 — 78', () => {
    expect(allFacts(BASE)).toHaveLength(55);
    expect(allFacts(EXTENDED)).toHaveLength(78);
  });

  it('факты выбранных таблиц', () => {
    const keys = factsOfTables([9]);
    expect(keys).toHaveLength(10);
    expect(keys.every((key) => parseKey(key).includes(9))).toBe(true);
    expect(factsOfTables([12])).toContain('12x12');
  });
});

describe('уровни звёзд', () => {
  it('быстрый верный ответ — «бегло», два дня подряд до 3 с — «освоено»', () => {
    const state = emptyState();
    recordFactAnswer(state, '6x7', ok(2500), day('2026-12-01'));
    expect(levelOf(state, '6x7')).toBe(LEVEL.FLUENT);
    recordFactAnswer(state, '6x7', ok(2500), day('2026-12-02'));
    expect(levelOf(state, '6x7')).toBe(LEVEL.MASTERED);
  });

  it('медленный верный ответ — «учу»', () => {
    const state = emptyState();
    recordFactAnswer(state, '6x7', ok(9000), day('2026-12-01'));
    expect(levelOf(state, '6x7')).toBe(LEVEL.LEARNING);
  });

  it('ошибка опускает на одну ступень, но не ниже «учу»', () => {
    const state = emptyState();
    recordFactAnswer(state, '6x7', ok(2500), day('2026-12-01'));
    recordFactAnswer(state, '6x7', ok(2500), day('2026-12-02'));
    recordFactAnswer(state, '6x7', { correct: false, ms: 4000 }, day('2026-12-03'));
    expect(levelOf(state, '6x7')).toBe(LEVEL.FLUENT);
    recordFactAnswer(state, '6x7', { correct: false, ms: 4000 }, day('2026-12-03'));
    recordFactAnswer(state, '6x7', { correct: false, ms: 4000 }, day('2026-12-03'));
    expect(levelOf(state, '6x7')).toBe(LEVEL.LEARNING);
  });

  it('уровень «11 и 12» открывается при 80 горящих клетках', () => {
    const state = emptyState();
    for (const key of allFacts(BASE)) recordFactAnswer(state, key, ok(2000), day('2026-12-01'));
    expect(litCells(state)).toBe(100);
    expect(isExtendedUnlocked(state)).toBe(true);
    expect(isExtendedUnlocked(emptyState())).toBe(false);
    expect(UNLOCK_CELLS).toBe(80);
  });
});

describe('тренировка дня', () => {
  it('новичок получает 20 разных фактов, сначала лёгкие таблицы', () => {
    const set = buildDailySet(emptyState(), allFacts(BASE), { random: () => 0.5 });
    expect(new Set(set).size).toBe(20);
    expect(planToday(emptyState(), allFacts(BASE)).fresh[0]).toBe('1x1');
  });

  it('слабые факты попадают в набор первыми, новых не больше трёх', () => {
    const state = emptyState();
    const keys = allFacts(BASE);
    for (const key of keys.slice(0, 30)) recordFactAnswer(state, key, ok(2000), day('2026-12-01'));
    recordFactAnswer(state, '6x7', { correct: false, ms: 9000 }, day('2026-12-01'));
    const set = buildDailySet(state, keys, { today: day('2026-12-02') });
    expect(set).toContain('6x7');
    const fresh = set.filter((key) => !state.facts[key]);
    expect(fresh.length).toBeLessThanOrEqual(3);
  });
});

describe('приёмы-подсказки', () => {
  it('каждая подсказка приводит к верному ответу (1–12)', () => {
    for (const a of EXTENDED) {
      for (const b of EXTENDED) {
        const hint = hintFor(a, b);
        expect(
          hint.lines.at(-1).endsWith(`= ${a * b}`),
          `${a} × ${b}: ${hint.lines.join(' ')}`,
        ).toBe(true);
      }
    }
  });

  it('6 × 7 — через квадрат 6 × 6', () => {
    expect(hintFor(6, 7).title).toBe('Опора на квадрат');
  });

  it('у каждой таблицы есть приём', () => {
    for (const k of EXTENDED) expect(ruleForTable(k).title).toBeTruthy();
  });
});

describe('тест класса', () => {
  const config = { tables: [7, 8], count: 10, seconds: 6, reversePairs: false, showResult: false };
  const answer = (a, b, correct, ms = 2000) => ({
    key: factKey(a, b),
    a,
    b,
    given: correct ? a * b : 0,
    correct,
    ms,
    timedOut: false,
  });

  it('в тесте только выбранные таблицы, без повторов', () => {
    const questions = buildTest(config);
    expect(questions).toHaveLength(10);
    expect(new Set(questions.map((q) => q.key)).size).toBe(10);
    expect(questions.every((q) => [7, 8].includes(q.a))).toBe(true); // без обратных пар таблица идёт первой
  });

  it('«все» — столько вопросов, сколько фактов', () => {
    expect(buildTest({ ...config, count: 'all' })).toHaveLength(factsOfTables([7, 8]).length);
  });

  it('баллы и слабые таблицы', () => {
    const answers = [
      answer(7, 3, true),
      answer(7, 6, false),
      answer(7, 9, false),
      answer(8, 2, true),
      answer(8, 4, true),
    ];
    expect(score(answers)).toMatchObject({ right: 3, total: 5, percent: 60, avgMs: 2000 });
    expect(weakTables(answers, [7, 8])).toEqual([7]);
  });

  it('отчёт: статусы, среднее, самый трудный факт', () => {
    const cls = {
      name: '3 «Б»',
      pupils: [
        { id: 'p1', name: 'Айбек' },
        { id: 'p2', name: 'Элина' },
        { id: 'p3', name: 'Тимур' },
      ],
    };
    const test = {
      config,
      createdAt: '2026-12-02T08:00:00Z',
      results: {
        p1: { status: 'done', answers: [answer(7, 8, false), answer(7, 3, true)] },
        p2: { status: 'done', answers: [answer(7, 8, false), answer(7, 3, true)] },
        p3: { status: 'absent' },
      },
    };
    const report = classReport(test, cls);
    expect(report.pupils.map((p) => p.status)).toEqual(['done', 'done', 'absent']);
    expect(report.average).toBe(50);
    expect(report.hardest).toEqual({ key: '7x8', percent: 0 });

    const sheets = reportSheets(test, cls, report);
    expect(sheets.map((s) => s.sheet)).toEqual(['Итоги', 'Ответы', 'Факты']);
    expect(sheets[1].data).toHaveLength(1 + 4); // заголовок + 4 ответа
    expect(reportFileName(cls, test)).toBe('Таблица умножения — 3 Б — 2026-12-02.xlsx');
  });

  it('если все ответили верно, «самого трудного факта» нет', () => {
    const cls = { pupils: [{ id: 'p1', name: 'А' }] };
    const test = {
      config,
      results: { p1: { status: 'done', answers: [answer(7, 8, true), answer(7, 8, true)] } },
    };
    expect(classReport(test, cls).hardest).toBeNull();
  });
});

describe('карточка на главной', () => {
  it('100 клеток и подпись', () => {
    const storage = memoryStorage();
    const empty = homePreview(storage);
    expect(empty.cells).toHaveLength(100);
    expect(empty.lit).toBe(0);
    const state = emptyState();
    recordFactAnswer(state, '6x7', ok(2000), day('2026-12-01'));
    storage.setItem('multiplication:progress', JSON.stringify(state));
    expect(homePreview(storage).note).toBe('2 из 100 фактов горят');
  });
});

describe('знакомство с картой', () => {
  it('показывается, пока ученик его не видел', async () => {
    const { tourSeen } = await import('../trainers/multiplication/ui/tour.js');
    const storage = memoryStorage();
    expect(tourSeen(storage)).toBe(false);
    storage.setItem('multiplication:tour-seen', '1');
    expect(tourSeen(storage)).toBe(true);
  });
});
