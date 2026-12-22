// Прогресс «Так табыш» для карточки на главной: сколько слов выучено.
import { loadProgress } from '../../src/shared/progress.js';
import { trainers } from '../../src/trainers.js';

/** Возвращает { note, percent } для карточки каталога. */
export function homePreview(storage = globalThis.localStorage) {
  const progress = loadProgress(storage);
  const levels = trainers.find((t) => t.id === 'tak-tabysh')?.levels ?? [];
  const total = levels.reduce((sum, level) => sum + level.total, 0);
  const learned = levels.reduce(
    (sum, level) => sum + (progress.levels[level.id]?.learned?.length ?? 0),
    0,
  );
  return {
    note: learned > 0 ? `${learned} из ${total} слов выучено` : `${total} кыргызских слов`,
    percent: total > 0 ? Math.round((learned / total) * 100) : 0,
  };
}
