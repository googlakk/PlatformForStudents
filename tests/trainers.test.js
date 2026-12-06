// Проверяем, что список тренажёров заполнен правильно.
// Эти тесты падают, если кто-то добавил тренажёр в src/trainers.js,
// но забыл создать папку (или наоборот, ошибся в id).
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { trainers } from '../src/trainers.js';

const root = resolve(import.meta.dirname, '..');

describe('список тренажёров (src/trainers.js)', () => {
  it('у каждого тренажёра уникальный id', () => {
    const ids = trainers.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(trainers.map((t) => [t.id, t]))('тренажёр "%s" заполнен правильно', (id, trainer) => {
    expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(trainer.title).toBeTruthy();
    expect(trainer.description).toBeTruthy();
    expect(trainer.icon).toBeTruthy();
    expect(existsSync(resolve(root, 'trainers', id, 'index.html'))).toBe(true);
  });
});

describe('уровни Spelling Bee на главной', () => {
  it('совпадают с настоящими списками слов', async () => {
    const { levels } = await import('../trainers/spelling-bee/words/levels.js');
    const { collectWords } = await import('../trainers/spelling-bee/logic.js');
    const bee = trainers.find((t) => t.id === 'spelling-bee');
    expect(bee.levels.map((l) => [l.id, l.total])).toEqual(
      levels.map((l) => [l.id, collectWords(l).length]),
    );
  });
});

describe('Так табыш', () => {
  it('уровень на главной совпадает со словами, и у каждого слова есть озвучка', async () => {
    const { readFileSync } = await import('node:fs');
    const { levels } = await import('../trainers/tak-tabysh/words/levels.js');
    const { collectWords } = await import('../trainers/spelling-bee/logic.js');
    const tabysh = trainers.find((t) => t.id === 'tak-tabysh');
    expect(tabysh.levels.map((l) => [l.id, l.total])).toEqual(
      levels.map((l) => [l.id, collectWords(l).length]),
    );
    const manifest = JSON.parse(
      readFileSync(resolve(root, 'public/audio/tak-tabysh/manifest.json'), 'utf8'),
    );
    for (const { word, translation } of levels.flatMap((l) => collectWords(l))) {
      expect(translation, word).toBeTruthy();
      const file = manifest.files[word.toLowerCase()];
      expect(file, `нет озвучки для «${word}»`).toBeTruthy();
      expect(existsSync(resolve(root, 'public/audio/tak-tabysh', file))).toBe(true);
    }
  });
});
