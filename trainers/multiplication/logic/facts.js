// Факты таблицы умножения.
//
// Факт — это пара множителей. 6 × 7 и 7 × 6 — ОДИН факт (от перестановки
// множителей произведение не меняется), поэтому у них общий ключ "6x7":
// меньший множитель всегда первый.

/** Основная таблица: 1–10. */
export const BASE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/** Таблица уровня «11 и 12»: 1–12. */
export const EXTENDED = [...BASE, 11, 12];

/** Ключ факта: factKey(7, 6) → "6x7". */
export function factKey(a, b) {
  return a <= b ? `${a}x${b}` : `${b}x${a}`;
}

/** Обратно из ключа: parseKey("6x7") → [6, 7]. */
export function parseKey(key) {
  return key.split('x').map(Number);
}

/**
 * Все факты таблицы без повторов.
 * allFacts(BASE) → 55 ключей ("1x1" ... "10x10").
 */
export function allFacts(numbers = BASE) {
  const keys = [];
  for (const a of numbers) {
    for (const b of numbers) {
      if (a <= b) keys.push(factKey(a, b));
    }
  }
  return keys;
}

/**
 * Факты, в которых есть хотя бы один множитель из выбранных таблиц.
 * factsOfTables([9]) → "1x9", "2x9", ... "9x10" (10 фактов).
 * Второй множитель берётся из 1–10, а если выбраны 11 или 12 — из 1–12.
 */
export function factsOfTables(tables, numbers = BASE) {
  const range = tables.some((t) => t > 10) ? EXTENDED : numbers;
  return allFacts(range).filter((key) => parseKey(key).some((n) => tables.includes(n)));
}

/** Перемешивает массив (новый массив, старый не меняется). random — для тестов. */
export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Превращает ключ факта в вопрос: в каком порядке показать множители.
 * Для обучения порядок случайный, чтобы ученик знал и 6 × 7, и 7 × 6.
 */
export function toQuestion(key, random = Math.random) {
  const [a, b] = parseKey(key);
  return random() < 0.5 ? { key, a, b } : { key, a: b, b: a };
}
