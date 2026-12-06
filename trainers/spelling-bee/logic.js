// Логика SpellingBee без работы со страницей.
// Здесь только «чистые» функции, поэтому их легко проверять тестами
// (см. tests/spelling-bee.test.js).
//
// Слово в программе — это объект { word, translation }:
//   word        — английское слово, как его надо написать ("necessary")
//   translation — перевод на русский ("необходимый"), может быть пустым

/** Приводит ответ к единому виду: без лишних пробелов и без учёта регистра. */
export function normalize(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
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
 * Собирает слова из выбранных раундов уровня без повторов.
 * (В исходных списках одно слово иногда стоит в двух раундах.)
 * @param {{ rounds: { id: string, words: { word: string, translation: string }[] }[] }} level
 * @param {string[]} roundIds — какие раунды взять; пустой список = все
 */
export function collectWords(level, roundIds = []) {
  const rounds =
    roundIds.length === 0 ? level.rounds : level.rounds.filter((r) => roundIds.includes(r.id));
  const seen = new Set();
  const result = [];
  for (const round of rounds) {
    for (const entry of round.words) {
      const key = normalize(entry.word);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(entry);
    }
  }
  return result;
}

/**
 * Слова для нового раунда: те, что не звучали в прошлом раунде (seen — их нормализованные написания).
 * Если свежих слов меньше, чем нужно для раунда, берём весь набор — раунд всё равно получится полным.
 * @param {{ word: string }[]} pool
 * @param {Set<string>} seen
 * @param {number} count
 */
export function freshWords(pool, seen, count) {
  const fresh = pool.filter((entry) => !seen.has(normalize(entry.word)));
  return fresh.length >= count ? fresh : pool;
}

/** Ищет слова по началу английского слова или по переводу. */
export function searchWords(words, query) {
  const q = normalize(query);
  if (q === '') return words;
  return words.filter(
    (w) => normalize(w.word).includes(q) || normalize(w.translation ?? '').includes(q),
  );
}

/**
 * Создаёт раунд: слова и счёт.
 * @param {{ word: string, translation?: string }[]} words
 * @param {object} [options]
 * @param {number} [options.count] — сколько слов взять (по умолчанию все)
 * @param {boolean} [options.random=true] — перемешать или идти по списку
 * @param {() => number} [options.rng=Math.random] — генератор случайных чисел (для тестов)
 */
export function createRound(
  words,
  { count = words.length, random = true, rng = Math.random } = {},
) {
  const ordered = random ? shuffle(words, rng) : [...words];
  const size = Math.min(Math.max(1, Math.floor(count) || words.length), words.length);
  return {
    words: ordered.slice(0, size),
    index: 0,
    results: [], // { word, translation, correct, answer? }
  };
}

/** Текущее слово раунда ({ word, translation }) или null, если слова закончились. */
export function currentWord(round) {
  return round.words[round.index] ?? null;
}

/** Записывает результат текущего слова и переходит к следующему. */
export function recordResult(round, correct, answer) {
  const entry = currentWord(round);
  if (entry === null) return;
  round.results.push({ ...entry, correct, answer });
  round.index += 1;
}

/** Отменяет последний ответ (если жюри нажало не ту кнопку). */
export function undoLast(round) {
  if (round.results.length === 0) return false;
  round.results.pop();
  round.index -= 1;
  return true;
}

/** Итог раунда. */
export function summary(round) {
  const correct = round.results.filter((r) => r.correct).length;
  const total = round.results.length;
  return {
    correct,
    total,
    percent: total === 0 ? 0 : Math.round((correct / total) * 100),
    mistakes: round.results.filter((r) => !r.correct),
  };
}
