// Генератор примеров для Анзана.
//
// Пример — это ряд чисел, которые по очереди вспыхивают на экране:
//   [7, 3, -5, 8]  →  ученик считает в уме 7 + 3 − 5 + 8 = 13.
//
// Главное правило: промежуточная сумма никогда не уходит ниже нуля.
// Так учат считать на абакусе (соробане): отрицательных чисел там нет.
import type { AnzanSettings, Digit } from './settings.ts';

/** Источник случайности: число от 0 (включительно) до 1. В тестах подменяем своим. */
export type Random = () => number;

export interface Example {
  /** Числа в порядке показа. Вычитаемые — со знаком минус. */
  numbers: number[];
  /** Правильный ответ — сумма всех чисел. */
  answer: number;
}

/** Случайный элемент списка. */
function pick<T>(items: readonly T[], random: Random): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error('Пустой список: не из чего выбирать');
  return item;
}

/**
 * Случайное число из `digits` цифр.
 * Первая цифра — из разрешённых, остальные — из разрешённых или 0
 * (как в исходном memoreMee: 0 нужен, чтобы получались числа вроде 50 и 305).
 */
export function randomNumber(digits: number, allowed: readonly Digit[], random: Random): number {
  const rest: number[] = [0, ...allowed];
  let text = String(pick(allowed, random));
  for (let i = 1; i < digits; i += 1) text += String(pick(rest, random));
  return Number(text);
}

/** Самое маленькое число из `digits` цифр, которое может получиться: 1 → 3, 2 → 30 (если меньшая цифра 3). */
export function smallestNumber(digits: number, allowed: readonly Digit[]): number {
  return Math.min(...allowed) * 10 ** (digits - 1);
}

/** Сколько раз пробуем подобрать вычитаемое, которое не уводит сумму в минус. */
const ATTEMPTS = 40;

/** Вычитаемое не больше `limit`. Если подобрать не удалось — самое маленькое возможное. */
function subtrahend(settings: AnzanSettings, limit: number, random: Random): number {
  for (let i = 0; i < ATTEMPTS; i += 1) {
    const number = randomNumber(settings.digitsMinus, settings.allowedMinus, random);
    if (number <= limit) return number;
  }
  return smallestNumber(settings.digitsMinus, settings.allowedMinus);
}

/** Только «+»: все числа прибавляются. */
function plusOnly(settings: AnzanSettings, random: Random): number[] {
  return Array.from({ length: settings.count }, () =>
    randomNumber(settings.digitsPlus, settings.allowedPlus, random),
  );
}

/**
 * Только «−»: первое число — «запас», из которого всё вычитается.
 * Сначала выбираем вычитаемые, потом запас = их сумма + ещё одно число.
 * Поэтому ответ никогда не бывает отрицательным.
 * (В memoreMee запас считался как «99…9 × количество» — ответ почти всегда был огромным.)
 */
function minusOnly(settings: AnzanSettings, random: Random): number[] {
  const minus = Array.from({ length: settings.count - 1 }, () =>
    randomNumber(settings.digitsMinus, settings.allowedMinus, random),
  );
  const rest = randomNumber(settings.digitsMinus, settings.allowedMinus, random);
  const start = minus.reduce((sum, n) => sum + n, rest);
  return [start, ...minus.map((n) => -n)];
}

/** «±»: первое число прибавляется, дальше «+» или «−» случайно, но сумма не ниже нуля. */
function mixed(settings: AnzanSettings, random: Random): number[] {
  const first = randomNumber(settings.digitsPlus, settings.allowedPlus, random);
  const numbers = [first];
  let sum = first;
  const minSubtrahend = smallestNumber(settings.digitsMinus, settings.allowedMinus);
  for (let i = 1; i < settings.count; i += 1) {
    const wantMinus = random() < 0.5;
    if (wantMinus && sum >= minSubtrahend) {
      const number = subtrahend(settings, sum, random);
      numbers.push(-number);
      sum -= number;
    } else {
      const number = randomNumber(settings.digitsPlus, settings.allowedPlus, random);
      numbers.push(number);
      sum += number;
    }
  }
  return numbers;
}

/** Новый пример по настройкам. */
export function generateExample(settings: AnzanSettings, random: Random = Math.random): Example {
  const numbers =
    settings.mode === 'plus'
      ? plusOnly(settings, random)
      : settings.mode === 'minus'
        ? minusOnly(settings, random)
        : mixed(settings, random);
  return { numbers, answer: numbers.reduce((sum, n) => sum + n, 0) };
}

/** Промежуточные суммы: [7, 3, -5] → [7, 10, 5]. Пригодится, чтобы показать ученику, где он сбился. */
export function runningTotals(numbers: readonly number[]): number[] {
  let sum = 0;
  return numbers.map((n) => (sum += n));
}

/** Число так, как его видит ученик: −5 вместо -5, +3 после первого числа не пишем. */
export function formatNumber(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : String(n);
}

/** Пример в одну строку: «7 + 3 − 5 = 5». */
export function exampleLine(example: Example): string {
  const parts = example.numbers.map((n, i) =>
    i === 0 ? formatNumber(n) : n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`,
  );
  return `${parts.join(' ')} = ${example.answer}`;
}
