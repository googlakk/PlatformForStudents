import { describe, it, expect } from 'vitest';
import {
  emptyProgress,
  dayKey,
  markDay,
  streak,
  week,
  markLearned,
  levelPercent,
  loadProgress,
  saveProgress,
  recordAnswer,
  unrecordAnswer,
  unmarkLearned,
  isLearned,
  studiedOn,
  wordsToday,
  weekAccuracy,
  learnedTotal,
} from '../src/shared/progress.js';

const date = (text) => new Date(`${text}T12:00:00`);

describe('серия дней', () => {
  it('считает дни подряд, включая сегодня', () => {
    const p = emptyProgress();
    for (const d of ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']) markDay(p, date(d));
    expect(streak(p, date('2026-11-30'))).toBe(4);
  });

  it('если сегодня ещё не занимался, серия идёт со вчера', () => {
    const p = markDay(emptyProgress(), date('2026-11-29'));
    expect(streak(p, date('2026-11-30'))).toBe(1);
  });

  it('пропуск дня обрывает серию', () => {
    const p = emptyProgress();
    markDay(p, date('2026-11-27'));
    markDay(p, date('2026-11-30'));
    expect(streak(p, date('2026-11-30'))).toBe(1);
  });

  it('один день не записывается дважды', () => {
    const p = markDay(markDay(emptyProgress(), date('2026-11-30')), date('2026-11-30'));
    expect(p.days).toEqual(['2026-11-30']);
  });

  it('неделя начинается с понедельника', () => {
    const p = markDay(emptyProgress(), date('2026-11-30'));
    const days = week(p, date('2026-11-30')); // 30.11.2026 — понедельник
    expect(days[0]).toEqual({ label: 'Пн', done: true, today: true });
    expect(days.filter((d) => d.done)).toHaveLength(1);
    expect(dayKey(date('2026-11-30'))).toBe('2026-11-30');
  });
});

describe('выученные слова', () => {
  const level = { id: 'kids', title: 'Kids', total: 4 };

  it('считает процент без повторов и без учёта регистра', () => {
    const p = emptyProgress();
    markLearned(p, level, 'Apple');
    markLearned(p, level, 'apple');
    markLearned(p, level, 'pear');
    expect(p.levels.kids.learned).toEqual(['apple', 'pear']);
    expect(levelPercent(p, 'kids')).toBe(50);
    expect(levelPercent(p, 'senior')).toBe(0);
  });

  it('сохраняется и читается из хранилища', () => {
    const data = {};
    const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v) };
    const p = markLearned(emptyProgress(), level, 'apple');
    saveProgress(p, storage);
    expect(loadProgress(storage)).toEqual(p);
    expect(loadProgress({ getItem: () => '{broken' })).toEqual(emptyProgress());
  });
});

describe('ответы за день и точность', () => {
  it('считает слова за сегодня', () => {
    const p = emptyProgress();
    recordAnswer(p, true, date('2026-11-30'));
    recordAnswer(p, false, date('2026-11-30'));
    recordAnswer(p, true, date('2026-11-29'));
    expect(wordsToday(p, date('2026-11-30'))).toBe(2);
    expect(wordsToday(p, date('2026-12-01'))).toBe(0);
  });

  it('точность за неделю — доля верных ответов за 7 дней', () => {
    const p = emptyProgress();
    expect(weekAccuracy(p, date('2026-11-30'))).toBeNull();
    for (const ok of [true, true, true, false]) recordAnswer(p, ok, date('2026-11-28'));
    recordAnswer(p, false, date('2026-11-01')); // старше недели — не считается
    expect(weekAccuracy(p, date('2026-11-30'))).toBe(75);
  });

  it('хранит не больше 60 дней ответов', () => {
    const p = emptyProgress();
    const day = date('2026-01-01');
    for (let i = 0; i < 70; i += 1) {
      recordAnswer(p, true, day);
      day.setDate(day.getDate() + 1);
    }
    expect(Object.keys(p.answers)).toHaveLength(60);
  });

  it('старое сохранение без answers читается', () => {
    const storage = { getItem: () => JSON.stringify({ days: [], levels: {} }) };
    expect(loadProgress(storage).answers).toEqual({});
  });

  it('learnedTotal складывает слова всех уровней', () => {
    const p = emptyProgress();
    markLearned(p, { id: 'kids', title: 'Kids', total: 10 }, 'apple');
    markLearned(p, { id: 'junior', title: 'Junior', total: 10 }, 'zebra');
    expect(learnedTotal(p)).toBe(2);
  });
});

describe('серия растёт от ответа, а не от старта раунда', () => {
  it('ответ отмечает день и продолжает серию', () => {
    const p = emptyProgress();
    recordAnswer(p, true, date('2026-11-29'));
    recordAnswer(p, false, date('2026-11-30'));
    expect(streak(p, date('2026-11-30'))).toBe(2);
    expect(studiedOn(p, date('2026-11-30'))).toBe(true);
  });

  it('день только с ответами (без отметки) тоже считается', () => {
    const p = { ...emptyProgress(), answers: { '2026-11-29': [1, 1], '2026-11-30': [0, 2] } };
    expect(streak(p, date('2026-11-30'))).toBe(2);
    expect(week(p, date('2026-11-30'))[0].done).toBe(true);
  });

  it('отмена единственного ответа дня снимает отметку дня', () => {
    const p = recordAnswer(emptyProgress(), true, date('2026-11-30'));
    unrecordAnswer(p, true, date('2026-11-30'));
    expect(p.days).toEqual([]);
    expect(wordsToday(p, date('2026-11-30'))).toBe(0);
    expect(streak(p, date('2026-11-30'))).toBe(0);
  });

  it('отмена одного из нескольких ответов уменьшает счётчики', () => {
    const p = emptyProgress();
    recordAnswer(p, true, date('2026-11-30'));
    recordAnswer(p, false, date('2026-11-30'));
    unrecordAnswer(p, false, date('2026-11-30'));
    expect(p.answers['2026-11-30']).toEqual([1, 1]);
    expect(p.days).toEqual(['2026-11-30']);
  });

  it('isLearned видит выученное слово, а unmarkLearned его забывает', () => {
    const p = emptyProgress();
    const level = { id: 'kids', title: 'Kids', total: 4 };
    expect(isLearned(p, 'kids', 'apple')).toBe(false);
    markLearned(p, level, 'Apple');
    expect(isLearned(p, 'kids', 'APPLE')).toBe(true);
    unmarkLearned(p, 'kids', 'APPLE');
    expect(p.levels.kids.learned).toEqual([]);
  });

  it('испорченное сохранение не ломает чтение', () => {
    const storage = {
      getItem: () => JSON.stringify({ days: 'oops', levels: [], answers: null }),
    };
    expect(loadProgress(storage)).toEqual(emptyProgress());
  });
});
