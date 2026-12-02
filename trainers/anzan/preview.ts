// Прогресс Анзана для карточки на главной: сколько примеров решено и сколько верно.
import { plural } from './logic/settings.ts';
import { loadState, type KeyValueStorage } from './store.ts';

export function homePreview(storage: KeyValueStorage | undefined = globalThis.localStorage): {
  note: string;
  percent: number | null;
} {
  const { rounds, correct } = loadState(storage).stats;
  if (rounds === 0) return { note: 'Ещё не решено ни одного примера', percent: null };
  const percent = Math.round((correct / rounds) * 100);
  return {
    note: `${rounds} ${plural(rounds, ['пример', 'примера', 'примеров'])} · ${percent}% верно`,
    percent,
  };
}
