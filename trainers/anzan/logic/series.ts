// Серия: N примеров подряд, в конце — итог: сколько верно и за какое время.
import type { Example } from './generator.ts';
import type { Verdict } from './round.ts';

/** Длины серии на выбор. 1 — без серии: примеры идут, пока ученик не остановится. */
export const SERIES_LENGTHS = [1, 5, 10, 20] as const;

export interface SeriesAnswer {
  example: Example;
  verdict: Verdict;
  /** Сколько миллисекунд ученик думал над ответом (от вопроса «Сколько получилось?» до проверки). */
  answerMs: number;
}

export interface SeriesSummary {
  total: number;
  correct: number;
  /** Процент верных, целое число. */
  percent: number;
  /** Вся серия: от первого отсчёта до последнего ответа. */
  totalMs: number;
  /** Среднее время на ответ. */
  averageAnswerMs: number;
}

export function summarizeSeries(answers: readonly SeriesAnswer[], totalMs: number): SeriesSummary {
  const total = answers.length;
  const correct = answers.filter((a) => a.verdict.correct).length;
  const answerSum = answers.reduce((sum, a) => sum + a.answerMs, 0);
  return {
    total,
    correct,
    percent: total > 0 ? Math.round((correct / total) * 100) : 0,
    totalMs: Math.max(0, totalMs),
    averageAnswerMs: total > 0 ? Math.round(answerSum / total) : 0,
  };
}

/** Время для людей: 42 000 → «42 с», 125 000 → «2 мин 05 с», 3 200 → «3,2 с». */
export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 10_000) {
    return `${(Math.round(safe / 100) / 10).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с`;
  }
  const seconds = Math.round(safe / 1000);
  if (seconds < 60) return `${seconds} с`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} мин ${String(seconds % 60).padStart(2, '0')} с`;
}
