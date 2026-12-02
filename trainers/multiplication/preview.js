// Маленькая звёздная карта для карточки тренажёра на главной странице платформы.
// Главная импортирует этот файл (src/main.js), поэтому здесь только чтение прогресса — без экранов.
import { BASE, factKey } from './logic/facts.js';
import { levelOf, litCells } from './logic/mastery.js';
import { loadState } from './store.js';

/** Возвращает { note, percent, cells }: подпись, доля горящих фактов и уровни 100 клеток 10 × 10 (0–3). */
export function homePreview(storage = globalThis.localStorage) {
  const state = loadState(storage);
  const cells = [];
  for (const a of BASE) {
    for (const b of BASE) cells.push(levelOf(state, factKey(a, b)));
  }
  const lit = litCells(state);
  return {
    note: lit > 0 ? `${lit} из 100 фактов горят` : 'Пока не горит ни одна звезда',
    lit,
    percent: lit, // клеток ровно 100, поэтому число горящих = процент
    cells,
  };
}
