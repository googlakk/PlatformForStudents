import { describe, it, expect } from 'vitest';
import {
  normalize,
  isCorrect,
  shuffle,
  compareLetters,
  createRound,
  currentWord,
  recordResult,
  summary,
} from '../trainers/spelling-bee/logic.js';
import { levels } from '../trainers/spelling-bee/words/levels.js';

describe('проверка ответа', () => {
  it('не обращает внимания на регистр и пробелы по краям', () => {
    expect(normalize('  Apple ')).toBe('apple');
    expect(isCorrect(' APPLE', 'apple')).toBe(true);
  });

  it('находит ошибку в слове', () => {
    expect(isCorrect('aple', 'apple')).toBe(false);
  });

  it('подсвечивает неправильные буквы', () => {
    const result = compareLetters('aplle', 'apple');
    expect(result.map((r) => r.ok)).toEqual([true, true, false, true, true]);
  });
});

describe('раунд', () => {
  it('перемешивание не теряет и не дублирует слова', () => {
    const words = ['a', 'b', 'c', 'd', 'e'];
    expect(shuffle(words).sort()).toEqual(words);
  });

  it('берёт нужное количество слов и считает итог', () => {
    const round = createRound(['one', 'two', 'three'], 2);
    expect(round.words).toHaveLength(2);

    recordResult(round, true);
    recordResult(round, false);
    expect(currentWord(round)).toBeNull();

    const { correct, total, mistakes } = summary(round);
    expect(correct).toBe(1);
    expect(total).toBe(2);
    expect(mistakes).toHaveLength(1);
  });
});

describe('списки слов', () => {
  it.each(levels.map((l) => [l.id, l]))('уровень "%s": слова без дублей и пробелов', (_, level) => {
    expect(level.words.length).toBeGreaterThan(0);
    const lower = level.words.map((w) => w.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
    for (const word of level.words) {
      expect(word).toMatch(/^[A-Za-z'-]+$/);
    }
  });
});
