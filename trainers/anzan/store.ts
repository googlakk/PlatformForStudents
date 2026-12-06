// Сохранение в браузере (localStorage): последние настройки, статистика и имена игроков.
// Аккаунтов пока нет, поэтому на другом компьютере всё начнётся с нуля.
import {
  type AnzanSettings,
  type Difficulty,
  DEFAULT_SETTINGS,
  normalizeDifficulty,
  normalizeSettings,
} from './logic/settings.ts';
import { CLASS_PLAYERS } from './logic/round.ts';
import { SERIES_LENGTHS } from './logic/series.ts';

const KEY = 'platform:anzan';

export interface SoloStats {
  /** Сколько примеров решено всего. */
  rounds: number;
  /** Из них верно. */
  correct: number;
  /** Лучшая серия верных ответов подряд. */
  bestStreak: number;
}

export interface AnzanState {
  settings: AnzanSettings;
  stats: SoloStats;
  /** Имена игроков режима класса, чтобы не вводить их каждый урок. */
  playerNames: string[];
  playerCount: number;
  /** Своя сложность игроков режима класса; null — «как у всех». */
  playerLevels: (Difficulty | null)[];
  /** Сколько примеров в серии (1 — без серии). */
  seriesLength: number;
}

export function emptyState(): AnzanState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    stats: { rounds: 0, correct: 0, bestStreak: 0 },
    playerNames: [],
    playerCount: 2,
    playerLevels: [],
    seriesLength: 1,
  };
}

/** Минимальный интерфейс хранилища: localStorage или заглушка в тестах. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

const count = (value: unknown): number =>
  Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0;

export function loadState(
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): AnzanState {
  const state = emptyState();
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null') as Partial<AnzanState> | null;
    if (!saved || typeof saved !== 'object') return state;
    state.settings = normalizeSettings(saved.settings);
    state.stats = {
      rounds: count(saved.stats?.rounds),
      correct: count(saved.stats?.correct),
      bestStreak: count(saved.stats?.bestStreak),
    };
    if (Array.isArray(saved.playerNames)) {
      state.playerNames = saved.playerNames
        .filter((n) => typeof n === 'string')
        .slice(0, CLASS_PLAYERS.max);
    }
    if (Number.isInteger(saved.playerCount)) {
      state.playerCount = Math.min(
        CLASS_PLAYERS.max,
        Math.max(CLASS_PLAYERS.min, saved.playerCount as number),
      );
    }
    if (Array.isArray(saved.playerLevels)) {
      state.playerLevels = saved.playerLevels.slice(0, CLASS_PLAYERS.max).map(normalizeDifficulty);
    }
    if ((SERIES_LENGTHS as readonly unknown[]).includes(saved.seriesLength)) {
      state.seriesLength = saved.seriesLength as number;
    }
  } catch {
    // Испорченная запись — начинаем с чистого листа.
  }
  return state;
}

export function saveState(
  state: AnzanState,
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): void {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
  } catch {
    // Хранилище недоступно (например, приватный режим) — просто не сохраняем.
  }
}
