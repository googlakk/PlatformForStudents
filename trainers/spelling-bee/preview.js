// Прогресс Spelling Bee для карточки на главной: сколько слов выучено из всех уровней.
import { loadProgress } from '../../src/shared/progress.js';
import { trainers } from '../../src/trainers.js';

/** Возвращает { note, percent } для карточки каталога. */
export function homePreview(storage = globalThis.localStorage) {
  const progress = loadProgress(storage);
  const bee = trainers.find((t) => t.id === 'spelling-bee');
  // Только уровни Spelling Bee: слова других тренажёров (например, «Так табыш») сюда не входят.
  const learned = (bee?.levels ?? []).reduce(
    (sum, level) => sum + (progress.levels[level.id]?.learned?.length ?? 0),
    0,
  );
  // Слова в уровнях частично повторяются, поэтому долю считаем по сумме уровней,
  // а в подписи показываем число уникальных слов из карточки (facts).
  const total = (bee?.levels ?? []).reduce((sum, level) => sum + level.total, 0);
  const words = bee?.facts?.[0]?.value ?? String(total);
  return {
    note: learned > 0 ? `${learned} слов выучено` : `${words} слов олимпиады`,
    percent: total > 0 ? Math.round((learned / total) * 100) : 0,
  };
}
