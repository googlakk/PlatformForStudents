import { describe, it, expect } from 'vitest';
import {
  normalize,
  isCorrect,
  shuffle,
  compareLetters,
  collectWords,
  searchWords,
  createRound,
  currentWord,
  recordResult,
  undoLast,
  summary,
  freshWords,
} from '../trainers/spelling-bee/logic.js';
import { levels } from '../trainers/spelling-bee/words/levels.js';

const w = (word, translation = '') => ({ word, translation });

describe('проверка ответа', () => {
  it('не обращает внимания на регистр и лишние пробелы', () => {
    expect(normalize('  Apple ')).toBe('apple');
    expect(isCorrect(' APPLE', 'apple')).toBe(true);
    expect(isCorrect('polar  bear', 'polar bear')).toBe(true);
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
    const round = createRound([w('one'), w('two'), w('three')], { count: 2 });
    expect(round.words).toHaveLength(2);

    recordResult(round, true);
    recordResult(round, false, 'tow');
    expect(currentWord(round)).toBeNull();

    const { correct, total, percent, mistakes } = summary(round);
    expect([correct, total, percent]).toEqual([1, 2, 50]);
    expect(mistakes[0].answer).toBe('tow');
  });

  it('без перемешивания идёт по списку', () => {
    const round = createRound([w('one'), w('two')], { random: false });
    expect(currentWord(round).word).toBe('one');
  });

  it('не берёт больше слов, чем есть', () => {
    expect(createRound([w('one')], { count: 50 }).words).toHaveLength(1);
  });

  it('отменяет последний ответ жюри', () => {
    const round = createRound([w('one'), w('two')], { random: false });
    recordResult(round, false);
    expect(undoLast(round)).toBe(true);
    expect(currentWord(round).word).toBe('one');
    expect(round.results).toHaveLength(0);
    expect(undoLast(round)).toBe(false);
  });
});

describe('выбор слов', () => {
  const level = {
    rounds: [
      { id: 'r1', words: [w('cat', 'кошка'), w('dog', 'собака')] },
      { id: 'r2', words: [w('Dog', 'собака'), w('owl', 'сова')] },
    ],
  };

  it('собирает раунды без повторов', () => {
    expect(collectWords(level).map((x) => x.word)).toEqual(['cat', 'dog', 'owl']);
    expect(collectWords(level, ['r2']).map((x) => x.word)).toEqual(['Dog', 'owl']);
  });

  it('ищет по слову и по переводу', () => {
    const words = collectWords(level);
    expect(searchWords(words, 'ow').map((x) => x.word)).toEqual(['owl']);
    expect(searchWords(words, 'КОШ').map((x) => x.word)).toEqual(['cat']);
    expect(searchWords(words, '')).toHaveLength(3);
  });
});

describe('списки слов', () => {
  it('есть четыре уровня олимпиады', () => {
    expect(levels.map((l) => l.id)).toEqual(['kids', 'junior', 'senior', 'champion']);
  });

  for (const level of levels) {
    describe(`уровень «${level.title}»`, () => {
      it('раунды не пустые и с уникальными id', () => {
        expect(level.rounds.length).toBeGreaterThan(0);
        expect(new Set(level.rounds.map((r) => r.id)).size).toBe(level.rounds.length);
        for (const round of level.rounds) expect(round.words.length).toBeGreaterThan(0);
      });

      it('слова записаны аккуратно: только буквы, без лишних пробелов', () => {
        for (const round of level.rounds) {
          for (const { word, translation } of round.words) {
            expect(word).toMatch(/^[A-Za-zÀ-ÿ]+(?:[ '-][A-Za-zÀ-ÿ]+)*$/);
            expect(typeof translation).toBe('string');
          }
        }
      });

      it('внутри одного раунда слова не повторяются', () => {
        for (const round of level.rounds) {
          const lower = round.words.map((x) => x.word.toLowerCase());
          expect(new Set(lower).size).toBe(lower.length);
        }
      });
    });
  }
});

describe('слова нового раунда', () => {
  const pool = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => w(x));

  it('не повторяет слова прошлого раунда, если хватает других', () => {
    const result = freshWords(pool, new Set(['a', 'b']), 3);
    expect(result.map((e) => e.word)).toEqual(['c', 'd', 'e', 'f']);
  });

  it('берёт весь набор, если свежих слов мало', () => {
    expect(freshWords(pool, new Set(['a', 'b', 'c', 'd']), 3)).toHaveLength(6);
  });

  it('не зависит от регистра и пробелов', () => {
    const result = freshWords([w('Apple'), w('pear'), w('plum')], new Set(['apple']), 2);
    expect(result.map((e) => e.word)).toEqual(['pear', 'plum']);
  });
});
