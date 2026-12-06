// Сохранение прогресса «Звёздной таблицы» в этом браузере.
// Формат описан в logic/mastery.js (emptyState).
import { emptyState } from './logic/mastery.js';

const KEY = 'multiplication:progress';

export function loadState(storage = globalThis.localStorage) {
  try {
    return { ...emptyState(), ...JSON.parse(storage.getItem(KEY)) };
  } catch {
    return emptyState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Хранилище недоступно (приватный режим) — просто не сохраняем.
  }
}
