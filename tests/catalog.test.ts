// Тесты главной: «Продолжить», разделы каталога и орбиты планет на звёздной карте.
import { describe, it, expect } from 'vitest';
import { groupBySubject, pickContinue, tagText } from '../src/catalog.ts';
import { orbitFor, positionAt, MAX_ORBITS } from '../src/orbits.ts';
import { lastTrainer, rememberTrainer } from '../src/shared/recent.ts';
import { trainers, subjects } from '../src/trainers.js';
import { memoryStorage } from './memory-storage.js';

const t = (id: string, subject?: string) => ({ id, subject, title: id, description: '', icon: '' });

describe('«Продолжить»', () => {
  it('последний открытый тренажёр, иначе первый', () => {
    const list = [t('a'), t('b')];
    expect(pickContinue(list, 'b').id).toBe('b');
    expect(pickContinue(list, null).id).toBe('a');
    expect(pickContinue(list, 'deleted').id).toBe('a');
  });

  it('запоминает тренажёр в браузере', () => {
    const storage = memoryStorage();
    expect(lastTrainer(storage)).toBeNull();
    rememberTrainer('anzan', storage);
    expect(lastTrainer(storage)).toBe('anzan');
  });
});

describe('разделы каталога', () => {
  it('раскладывает по порядку разделов, без раздела — в «Другое», пустые скрывает', () => {
    const sections = groupBySubject(
      [t('m1', 'math'), t('x'), t('e1', 'english'), t('m2', 'math'), t('q', 'unknown')],
      [
        { id: 'english', title: 'Английский' },
        { id: 'history', title: 'История' },
        { id: 'math', title: 'Математика' },
      ],
    );
    expect(sections.map((s) => [s.subject.id, s.trainers.map((tr) => tr.id)])).toEqual([
      ['english', ['e1']],
      ['math', ['m1', 'm2']],
      ['other', ['x', 'q']],
    ]);
  });

  it('у каждого настоящего тренажёра есть раздел из списка', () => {
    const ids = subjects.map((s) => s.id);
    for (const trainer of trainers) expect(ids).toContain(trainer.subject);
  });

  it('подпись карточки', () => {
    expect(tagText({ ...t('a'), number: '03', tag: 'Математика' })).toBe(
      'Тренажёр №03 · Математика',
    );
  });
});

describe('орбиты', () => {
  it('планеты на разных орбитах, дальние медленнее', () => {
    const orbits = [0, 1, 2].map((i) => orbitFor(i, 3));
    expect(orbits.map((o) => o.ring)).toEqual([0, 1, 2]);
    expect(orbits[1]!.rx).toBeGreaterThan(orbits[0]!.rx);
    expect(orbits[2]!.period).toBeGreaterThan(orbits[1]!.period);
  });

  it('больше трёх планет — делят орбиты и стоят на противоположных сторонах', () => {
    const a = orbitFor(0, 6);
    const b = orbitFor(MAX_ORBITS, 6);
    expect(b.ring).toBe(a.ring);
    expect(Math.abs(b.phase - a.phase)).toBeCloseTo(Math.PI);
  });

  it('за один период планета возвращается на место и не вылетает за сцену', () => {
    for (let i = 0; i < 6; i += 1) {
      const orbit = orbitFor(i, 6);
      const start = positionAt(orbit, 0);
      const lap = positionAt(orbit, orbit.period);
      expect(lap.x).toBeCloseTo(start.x);
      expect(lap.y).toBeCloseTo(start.y);
      for (let time = 0; time < orbit.period; time += 3) {
        const p = positionAt(orbit, time);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
        expect(p.depth).toBeGreaterThanOrEqual(0);
        expect(p.depth).toBeLessThanOrEqual(1);
        expect(p.front).toBe(p.y > 0);
      }
    }
  });
});
