// Экранная клавиатура для планшета и телефона: что происходит с ответом при нажатии кнопки.

export type NumpadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '−' | '⌫';

/** Самый длинный ответ, который можно набрать (суммы в Анзане короче). */
export const MAX_ANSWER_LENGTH = 9;

/**
 * Новый текст ответа после нажатия кнопки.
 * «−» ставит или убирает минус в начале, «⌫» стирает последний символ.
 */
export function pressKey(value: string, key: NumpadKey): string {
  if (key === '⌫') return value.slice(0, -1);
  if (key === '−') return value.startsWith('−') ? value.slice(1) : `−${value}`;
  const digits = value.replace('−', '');
  if (digits.length >= MAX_ANSWER_LENGTH) return value;
  // Ведущий ноль заменяем: «0» + «7» → «7».
  if (digits === '0') return value.replace('0', key);
  return value + key;
}
