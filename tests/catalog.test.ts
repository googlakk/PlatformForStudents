// Тесты главной: «Продолжить» и разделы каталога.
import { describe, it, expect } from 'vitest';
import { groupBySubject, pickContinue, tagText } from '../src/catalog.ts';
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

describe('кнопки каталога', () => {
  type Start = { start?: { text: string; query?: string } };
  const withStart = trainers as ReadonlyArray<Start & { id: string }>;

  it('«Звёздная таблица» открывает главную тренажёра, а не тренировку дня', () => {
    const table = withStart.find((x) => x.id === 'multiplication');
    expect(table?.start?.query).toBeUndefined();
  });

  it('ни одна главная кнопка не запускает тренировку дня сразу', () => {
    for (const trainer of withStart) {
      expect(trainer.start?.query ?? '').not.toContain('mode=daily');
    }
  });
});
