// Тесты Анзана (тренажёр №03): генератор примеров, настройки, счёт, расписание показа, сохранение.
import { describe, it, expect } from 'vitest';
import {
  generateExample,
  randomNumber,
  runningTotals,
  smallestNumber,
  formatNumber,
  exampleLine,
  type Random,
} from '../trainers/anzan/logic/generator.ts';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  canSpeak,
  describeSettings,
  formatInterval,
  maxDigits,
  describeDifficulty,
  difficultyOf,
  normalizeDifficulty,
  sameDifficulty,
  stepSetting,
  withDifficulty,
  LIMITS,
  type AnzanSettings,
  type Digit,
} from '../trainers/anzan/logic/settings.ts';
import {
  checkAnswer,
  makePlayers,
  parseAnswer,
  places,
  scoreRound,
  POINTS_PER_CORRECT,
  CLASS_PLAYERS,
  everyoneAnswered,
} from '../trainers/anzan/logic/round.ts';
import { summarizeSeries, formatDuration } from '../trainers/anzan/logic/series.ts';
import { pressKey } from '../trainers/anzan/logic/numpad.ts';
import { buildTimeline, blankMs, COUNTDOWN_STEP_MS } from '../trainers/anzan/logic/timeline.ts';
import { loadState, saveState, emptyState } from '../trainers/anzan/store.ts';
import { memoryStorage } from './memory-storage.js';

/** Предсказуемый генератор случайных чисел (mulberry32), чтобы тесты всегда шли одинаково. */
function seeded(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const settings = (patch: Partial<AnzanSettings>): AnzanSettings =>
  normalizeSettings({ ...DEFAULT_SETTINGS, ...patch });

const digitsOf = (n: number) => String(Math.abs(n)).split('').map(Number);

describe('randomNumber', () => {
  it('даёт число нужной разрядности из разрешённых цифр (0 — только не первой)', () => {
    const random = seeded(1);
    const allowed: Digit[] = [3, 7];
    for (let i = 0; i < 500; i += 1) {
      const n = randomNumber(3, allowed, random);
      expect(String(n)).toHaveLength(3);
      const [first, ...rest] = digitsOf(n);
      expect(allowed).toContain(first);
      for (const d of rest) expect([0, 3, 7]).toContain(d);
    }
  });

  it('smallestNumber — самое маленькое возможное число', () => {
    expect(smallestNumber(1, [4, 9])).toBe(4);
    expect(smallestNumber(3, [2, 5])).toBe(200);
  });
});

describe('generateExample', () => {
  it('«+»: нужное количество положительных чисел, ответ — их сумма', () => {
    const s = settings({ mode: 'plus', digitsPlus: 2, count: 8 });
    const random = seeded(2);
    for (let i = 0; i < 200; i += 1) {
      const { numbers, answer } = generateExample(s, random);
      expect(numbers).toHaveLength(8);
      for (const n of numbers) expect(n).toBeGreaterThanOrEqual(10);
      expect(answer).toBe(numbers.reduce((a, b) => a + b, 0));
    }
  });

  it('«−»: первое число — запас, дальше только вычитание, ответ не меньше нуля', () => {
    const s = settings({ mode: 'minus', digitsMinus: 2, count: 6, allowedMinus: [1, 2, 3] });
    const random = seeded(3);
    for (let i = 0; i < 300; i += 1) {
      const { numbers, answer } = generateExample(s, random);
      expect(numbers).toHaveLength(6);
      const [start, ...rest] = numbers;
      expect(start).toBeGreaterThan(0);
      for (const n of rest) {
        expect(n).toBeLessThan(0);
        expect(String(Math.abs(n))).toHaveLength(2);
        for (const d of digitsOf(n)) expect([0, 1, 2, 3]).toContain(d);
      }
      expect(answer).toBeGreaterThanOrEqual(10); // остаток — тоже двузначное число
      expect(Math.min(...runningTotals(numbers))).toBeGreaterThanOrEqual(0);
    }
  });

  it('«±»: промежуточная сумма никогда не уходит в минус', () => {
    const cases: Partial<AnzanSettings>[] = [
      { digitsPlus: 1, digitsMinus: 1 },
      { digitsPlus: 1, digitsMinus: 2 }, // вычитаемые длиннее прибавляемых — самый трудный случай
      { digitsPlus: 3, digitsMinus: 2, allowedMinus: [9] },
      { digitsPlus: 2, digitsMinus: 2, allowedPlus: [1], allowedMinus: [8, 9] },
    ];
    for (const [k, patch] of cases.entries()) {
      const s = settings({ mode: 'mixed', count: 15, ...patch });
      const random = seeded(10 + k);
      let minusSeen = 0;
      for (let i = 0; i < 300; i += 1) {
        const { numbers } = generateExample(s, random);
        expect(numbers).toHaveLength(15);
        expect(numbers[0]).toBeGreaterThan(0);
        expect(Math.min(...runningTotals(numbers))).toBeGreaterThanOrEqual(0);
        minusSeen += numbers.filter((n) => n < 0).length;
      }
      expect(minusSeen).toBeGreaterThan(0); // вычитание действительно встречается
    }
  });

  it('одинаковое зерно — одинаковый пример (для повторяемости)', () => {
    const s = settings({ mode: 'mixed', count: 10 });
    expect(generateExample(s, seeded(42))).toEqual(generateExample(s, seeded(42)));
  });
});

describe('настройки', () => {
  it('исправляют сломанные значения', () => {
    const s = normalizeSettings({
      mode: 'divide' as never,
      digitsPlus: 99,
      digitsMinus: 0,
      allowedPlus: [],
      allowedMinus: [5, 5, 0, 12, 3] as Digit[],
      count: 1,
      intervalMs: 1234,
    });
    expect(s.mode).toBe('plus');
    expect(s.digitsPlus).toBe(6);
    expect(s.digitsMinus).toBe(1);
    expect(s.allowedPlus).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(s.allowedMinus).toEqual([3, 5]);
    expect(s.count).toBe(2);
    expect(s.intervalMs).toBe(1200);
    expect(s.voice).toBe(false);
  });

  it('пустые настройки → настройки по умолчанию', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('озвучка — только один игрок, не быстрее 1,1 с и не длиннее трёх цифр', () => {
    const slow = settings({ intervalMs: 1500, digitsPlus: 3 });
    expect(canSpeak(slow)).toBe(true);
    expect(canSpeak(slow, 2)).toBe(false);
    expect(canSpeak(settings({ intervalMs: 1000 }))).toBe(false);
    expect(canSpeak(settings({ intervalMs: 1500, digitsPlus: 4 }))).toBe(false);
    // «только минус»: первое число на разряд длиннее
    expect(maxDigits(settings({ mode: 'minus', digitsMinus: 3 }))).toBe(4);
  });

  it('описание для экрана', () => {
    expect(formatInterval(700)).toBe('0,7 с');
    expect(
      describeSettings(
        settings({ mode: 'mixed', digitsPlus: 2, digitsMinus: 2, count: 7, intervalMs: 800 }),
      ),
    ).toBe('± · 2-значные · 7 чисел · 0,8 с');
    expect(describeSettings(settings({ count: 3 }))).toContain('3 числа');
  });
});

describe('ответы и очки', () => {
  const example = { numbers: [7, 3, -5], answer: 5 };

  it('ответ разбирается с пробелами и знаком «−»', () => {
    expect(parseAnswer(' 1 250 ')).toBe(1250);
    expect(parseAnswer('−3')).toBe(-3);
    expect(parseAnswer('')).toBeNull();
    expect(parseAnswer('5a')).toBeNull();
    expect(checkAnswer(example, '5')).toEqual({ given: 5, correct: true });
    expect(checkAnswer(example, '6').correct).toBe(false);
  });

  it('очки начисляются только за верный ответ, серия сбрасывается при ошибке', () => {
    let players = makePlayers(3, ['Айбек', '  ']);
    expect(players.map((p) => p.name)).toEqual(['Айбек', 'Игрок 2', 'Игрок 3']);
    players = scoreRound(players, [
      { given: 5, correct: true },
      { given: 4, correct: false },
      { given: 5, correct: true },
    ]);
    players = scoreRound(players, [
      { given: 5, correct: true },
      { given: 5, correct: true },
      { given: null, correct: false },
    ]);
    expect(players.map((p) => p.points)).toEqual([
      2 * POINTS_PER_CORRECT,
      POINTS_PER_CORRECT,
      POINTS_PER_CORRECT,
    ]);
    expect(players.map((p) => p.streak)).toEqual([2, 1, 0]);
    expect(places(players)).toEqual([1, 2, 2]);
  });

  it('формат чисел на экране', () => {
    expect(formatNumber(-15)).toBe('−15');
    expect(formatNumber(8)).toBe('8');
    expect(exampleLine({ numbers: [7, 3, -5], answer: 5 })).toBe('7 + 3 − 5 = 5');
  });
});

describe('расписание показа', () => {
  it('отсчёт, затем каждое число с короткой паузой перед следующим', () => {
    const steps = buildTimeline(3, 1000);
    const start = 3 * COUNTDOWN_STEP_MS;
    expect(steps.slice(0, 3).map((s) => s.show)).toEqual(['countdown', 'countdown', 'countdown']);
    expect(steps.filter((s) => s.show === 'number').map((s) => s.at)).toEqual([
      start,
      start + 1000,
      start + 2000,
    ]);
    expect(steps.at(-1)).toEqual({ at: start + 3000, show: 'done' });
    expect(blankMs(1000)).toBe(150);
    expect(blankMs(100)).toBe(20);
    // шаги идут по времени
    const times = steps.map((s) => s.at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('без отсчёта числа начинаются сразу', () => {
    expect(buildTimeline(2, 500, false)[0]).toEqual({ at: 0, show: 'number', index: 0 });
  });
});

describe('сохранение', () => {
  it('сохраняет и читает состояние', () => {
    const storage = memoryStorage();
    const state = emptyState();
    state.settings = settings({ mode: 'mixed', count: 9 });
    state.stats = { rounds: 4, correct: 3, bestStreak: 2 };
    state.playerNames = ['Айбек', 'Нурай'];
    state.playerCount = 4;
    saveState(state, storage);
    expect(loadState(storage)).toEqual(state);
  });

  it('испорченная запись не ломает тренажёр', () => {
    const storage = memoryStorage();
    storage.setItem('platform:anzan', '{oops');
    expect(loadState(storage)).toEqual(emptyState());
    storage.setItem('platform:anzan', JSON.stringify({ stats: { rounds: -1 }, playerCount: 99 }));
    const state = loadState(storage);
    expect(state.stats.rounds).toBe(0);
    expect(state.playerCount).toBe(CLASS_PLAYERS.max);
  });

  it('сохраняет сложность игроков и длину серии, мусор отбрасывает', () => {
    const storage = memoryStorage();
    storage.setItem(
      'platform:anzan',
      JSON.stringify({
        playerLevels: [null, { mode: 'mixed', digitsPlus: 3, count: 99 }, 'oops'],
        seriesLength: 10,
        playerNames: Array.from({ length: 15 }, (_, i) => `И${i}`),
      }),
    );
    const state = loadState(storage);
    expect(state.playerLevels[0]).toBeNull();
    expect(state.playerLevels[1]).toMatchObject({ mode: 'mixed', digitsPlus: 3 });
    expect(state.playerLevels[1]).not.toHaveProperty('count'); // скорость и количество — общие
    expect(state.playerLevels[2]).toBeNull();
    expect(state.seriesLength).toBe(10);
    expect(state.playerNames).toHaveLength(CLASS_PLAYERS.max);
    storage.setItem('platform:anzan', JSON.stringify({ seriesLength: 7 }));
    expect(loadState(storage).seriesLength).toBe(1); // такой длины нет в списке
  });
});

describe('режим класса: 10 игроков и своя сложность', () => {
  it('до 10 игроков', () => {
    expect(CLASS_PLAYERS.max).toBe(10);
    expect(makePlayers(10)).toHaveLength(10);
  });

  it('сложность игрока меняет действие и разрядность, но не скорость и количество', () => {
    const shared = settings({ mode: 'plus', digitsPlus: 1, count: 7, intervalMs: 600 });
    const strong = difficultyOf(settings({ mode: 'mixed', digitsPlus: 3, digitsMinus: 2 }));
    const merged = withDifficulty(shared, strong);
    expect(merged).toMatchObject({
      mode: 'mixed',
      digitsPlus: 3,
      digitsMinus: 2,
      count: 7,
      intervalMs: 600,
    });
    expect(withDifficulty(shared, null)).toBe(shared);
    // пример сильного игрока — трёхзначные, той же длины
    const example = generateExample(merged, seeded(5));
    expect(example.numbers).toHaveLength(7);
    expect(String(example.numbers[0])).toHaveLength(3);
  });

  it('проверка и описание сложности', () => {
    expect(normalizeDifficulty(null)).toBeNull();
    expect(normalizeDifficulty({ digitsPlus: 42 })?.digitsPlus).toBe(LIMITS.digits.max);
    const a = difficultyOf(settings({ digitsPlus: 2 }));
    expect(sameDifficulty(a, difficultyOf(settings({ digitsPlus: 2, count: 20 })))).toBe(true);
    expect(sameDifficulty(a, difficultyOf(settings({ digitsPlus: 3 })))).toBe(false);
    expect(
      describeDifficulty(difficultyOf(settings({ mode: 'mixed', digitsPlus: 2, digitsMinus: 1 }))),
    ).toBe('± · 2/1-значные');
  });

  it('ответы открываются сами, только когда подтвердили все', () => {
    expect(everyoneAnswered([true, true, true])).toBe(true);
    expect(everyoneAnswered([true, false, true])).toBe(false);
    expect(everyoneAnswered([])).toBe(false);
  });
});

describe('быстрые настройки на экране игры', () => {
  it('шаг количества — 1, скорости — 0,1 с, не выходя за границы', () => {
    const s = settings({ count: 5, intervalMs: 1000 });
    expect(stepSetting(s, 'count', 1).count).toBe(6);
    expect(stepSetting(s, 'intervalMs', -1).intervalMs).toBe(900);
    expect(stepSetting(settings({ count: LIMITS.count.min }), 'count', -1).count).toBe(
      LIMITS.count.min,
    );
    expect(
      stepSetting(settings({ intervalMs: LIMITS.intervalMs.min }), 'intervalMs', -1).intervalMs,
    ).toBe(LIMITS.intervalMs.min);
    expect(s.count).toBe(5); // старые настройки не меняются
  });
});

describe('экранная клавиатура', () => {
  it('цифры, минус, стереть', () => {
    let value = '';
    for (const key of ['1', '2', '⌫', '5'] as const) value = pressKey(value, key);
    expect(value).toBe('15');
    expect(pressKey('15', '−')).toBe('−15');
    expect(pressKey('−15', '−')).toBe('15');
    expect(pressKey('0', '7')).toBe('7');
    expect(pressKey('', '⌫')).toBe('');
    expect(pressKey('123456789', '1')).toBe('123456789');
    // набранное понимает проверка ответа
    expect(parseAnswer(pressKey('3', '−'))).toBe(-3);
  });
});

describe('серия с итогом', () => {
  const example = { numbers: [2, 3], answer: 5 };
  it('считает верные, процент и время', () => {
    const summary = summarizeSeries(
      [
        { example, verdict: { given: 5, correct: true }, answerMs: 2000 },
        { example, verdict: { given: 4, correct: false }, answerMs: 4000 },
        { example, verdict: { given: 5, correct: true }, answerMs: 3000 },
      ],
      65_000,
    );
    expect(summary).toEqual({
      total: 3,
      correct: 2,
      percent: 67,
      totalMs: 65_000,
      averageAnswerMs: 3000,
    });
    expect(summarizeSeries([], 0).percent).toBe(0);
  });

  it('время для людей', () => {
    expect(formatDuration(3200)).toBe('3,2 с');
    expect(formatDuration(42_000)).toBe('42 с');
    expect(formatDuration(125_000)).toBe('2 мин 05 с');
  });
});
