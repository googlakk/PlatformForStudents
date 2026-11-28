// Логика SpellingBee без работы со страницей.
// Здесь только «чистые» функции, поэтому их легко проверять тестами
// (см. tests/spelling-bee.test.js).

/** Приводит ответ к единому виду: без пробелов по краям и без учёта регистра. */
export function normalize(text) {
  return text.trim().toLowerCase();
}

/** Правильно ли написано слово. */
export function isCorrect(answer, word) {
  return normalize(answer) === normalize(word);
}

/**
 * Перемешивает массив (алгоритм Фишера — Йетса) и возвращает новый массив.
 * @param {Array} items
 * @param {() => number} [random=Math.random] — можно подменить в тестах
 */
export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Сравнивает ответ с правильным словом по буквам.
 * Возвращает массив { letter, ok } для каждой буквы правильного слова —
 * так на экране можно подсветить, где ошибка.
 */
export function compareLetters(answer, word) {
  const a = normalize(answer);
  return [...word].map((letter, index) => ({
    letter,
    ok: a[index] === letter.toLowerCase(),
  }));
}

/**
 * Создаёт раунд: перемешанные слова и счёт.
 * @param {string[]} words
 * @param {number} [count] — сколько слов взять (по умолчанию все)
 */
export function createRound(words, count = words.length, random = Math.random) {
  return {
    words: shuffle(words, random).slice(0, count),
    index: 0,
    results: [], // { word, correct, answer? }
  };
}

/** Текущее слово раунда или null, если слова закончились. */
export function currentWord(round) {
  return round.words[round.index] ?? null;
}

/** Записывает результат текущего слова и переходит к следующему. */
export function recordResult(round, correct, answer) {
  round.results.push({ word: currentWord(round), correct, answer });
  round.index += 1;
}

/** Итог раунда. */
export function summary(round) {
  const correct = round.results.filter((r) => r.correct).length;
  return {
    correct,
    total: round.results.length,
    mistakes: round.results.filter((r) => !r.correct),
  };
}
