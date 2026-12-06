// Расписание показа: отсчёт «На старт / Внимание / Марш!», потом числа по одному.
//
// Это чистый расчёт «что и когда показать», без таймеров и страницы.
// Таймеры запускает ui/flash.ts, а здесь всё легко проверить тестами.

export const COUNTDOWN = ['На старт', 'Внимание', 'Марш!'] as const;
/** Сколько горит каждое слово отсчёта. */
export const COUNTDOWN_STEP_MS = 900;

/** Шаг расписания: в момент `at` (мс от начала) показать то, что в `show`. */
export type Step =
  | { at: number; show: 'countdown'; text: string }
  | { at: number; show: 'number'; index: number }
  | { at: number; show: 'blank' }
  | { at: number; show: 'done' };

/**
 * Короткая пауза перед следующим числом, чтобы два одинаковых числа подряд
 * (например, 5 и 5) были видны как два, а не как одно.
 */
export function blankMs(intervalMs: number): number {
  return Math.min(150, Math.round(intervalMs * 0.2));
}

/** Полное расписание примера из `count` чисел. */
export function buildTimeline(count: number, intervalMs: number, withCountdown = true): Step[] {
  const steps: Step[] = [];
  let at = 0;
  if (withCountdown) {
    for (const text of COUNTDOWN) {
      steps.push({ at, show: 'countdown', text });
      at += COUNTDOWN_STEP_MS;
    }
  }
  const gap = blankMs(intervalMs);
  for (let index = 0; index < count; index += 1) {
    steps.push({ at, show: 'number', index });
    steps.push({ at: at + intervalMs - gap, show: 'blank' });
    at += intervalMs;
  }
  steps.push({ at, show: 'done' });
  return steps;
}
