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
