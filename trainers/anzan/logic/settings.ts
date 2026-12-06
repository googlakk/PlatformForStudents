// Настройки Анзана: какие числа показываем и как быстро.
// Здесь только данные и проверки — без страницы, поэтому всё легко тестировать.

/** Какие действия есть в примере: только «+», только «−» или вперемешку. */
export type Mode = 'plus' | 'minus' | 'mixed';

/** Цифра от 1 до 9. Ноль разрешён всегда, кроме первой цифры числа. */
export type Digit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface AnzanSettings {
  /** Действия в примере. */
  mode: Mode;
  /** Разрядность прибавляемых чисел: 1 — однозначные, 2 — двузначные… */
  digitsPlus: number;
  /** Разрядность вычитаемых чисел. */
  digitsMinus: number;
  /** Из каких цифр составлять прибавляемые числа. */
  allowedPlus: Digit[];
  /** Из каких цифр составлять вычитаемые числа. */
  allowedMinus: Digit[];
  /** Сколько чисел вспыхнет за один пример. */
  count: number;
  /** Сколько миллисекунд горит одно число. */
  intervalMs: number;
  /** Короткий сигнал при каждом новом числе. */
  sound: boolean;
  /** Озвучивать числа голосом (только для одного ученика и не слишком быстро). */
  voice: boolean;
}

export const ALL_DIGITS: Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Границы настроек. Их же показывает экран настроек. */
export const LIMITS = {
  digits: { min: 1, max: 6 },
  count: { min: 2, max: 30 },
  intervalMs: { min: 100, max: 9900, step: 100 },
} as const;

/** С этой скорости и медленнее числа можно озвучивать — голос успевает договорить. */
export const VOICE_MIN_INTERVAL_MS = 1100;
/** Числа длиннее трёх цифр голос произносит слишком долго. */
export const VOICE_MAX_DIGITS = 3;

/** Настройки для первого запуска: однозначные, только «+», 5 чисел по секунде. */
export const DEFAULT_SETTINGS: AnzanSettings = {
  mode: 'plus',
  digitsPlus: 1,
  digitsMinus: 1,
  allowedPlus: [...ALL_DIGITS],
  allowedMinus: [...ALL_DIGITS],
  count: 5,
  intervalMs: 1000,
  sound: true,
  voice: false,
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const isDigit = (value: unknown): value is Digit =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 9;

/** Уникальные цифры по порядку; пустой список превращается во «все цифры». */
function cleanDigits(value: unknown): Digit[] {
  if (!Array.isArray(value)) return [...ALL_DIGITS];
  const digits = [...new Set(value.filter(isDigit))].sort((a, b) => a - b);
  return digits.length > 0 ? digits : [...ALL_DIGITS];
}

function cleanInt(value: unknown, fallback: number, min: number, max: number): number {
  const number = Number(value);
  return Number.isFinite(number) ? clamp(Math.round(number), min, max) : fallback;
}

/**
 * Приводит любые настройки (например, сохранённые в браузере старой версией)
 * к правильному виду: числа в допустимых границах, списки цифр не пустые.
 */
export function normalizeSettings(raw: Partial<AnzanSettings> | null | undefined): AnzanSettings {
  const input = raw ?? {};
  const { digits, count, intervalMs } = LIMITS;
  const mode: Mode =
    input.mode === 'minus' || input.mode === 'mixed' ? input.mode : DEFAULT_SETTINGS.mode;
  const interval = cleanInt(
    input.intervalMs,
    DEFAULT_SETTINGS.intervalMs,
    intervalMs.min,
    intervalMs.max,
  );
  return {
    mode,
    digitsPlus: cleanInt(input.digitsPlus, DEFAULT_SETTINGS.digitsPlus, digits.min, digits.max),
    digitsMinus: cleanInt(input.digitsMinus, DEFAULT_SETTINGS.digitsMinus, digits.min, digits.max),
    allowedPlus: cleanDigits(input.allowedPlus),
    allowedMinus: cleanDigits(input.allowedMinus),
    count: cleanInt(input.count, DEFAULT_SETTINGS.count, count.min, count.max),
    // Скорость меняется шагами по 0,1 секунды.
    intervalMs: Math.round(interval / intervalMs.step) * intervalMs.step,
    sound: input.sound !== false,
    voice: input.voice === true,
  };
}

/** Самая длинная разрядность, которая встретится в примере. */
export function maxDigits(settings: AnzanSettings): number {
  if (settings.mode === 'plus') return settings.digitsPlus;
  // В режиме «только минус» первое число длиннее вычитаемых (см. generator.ts).
  if (settings.mode === 'minus') return settings.digitsMinus + 1;
  return Math.max(settings.digitsPlus, settings.digitsMinus);
}

/** Можно ли озвучивать числа при этих настройках. */
export function canSpeak(settings: AnzanSettings, players = 1): boolean {
  return (
    players === 1 &&
    settings.intervalMs >= VOICE_MIN_INTERVAL_MS &&
    maxDigits(settings) <= VOICE_MAX_DIGITS
  );
}

/** Скорость для людей: 1000 → «1 с», 700 → «0,7 с». */
export function formatInterval(ms: number): string {
  return `${(ms / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с`;
}

/** Слово в нужной форме: plural(5, ['число', 'числа', 'чисел']) → «чисел». */
export function plural(n: number, [one, few, many]: [string, string, string]): string {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return one;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}

const MODE_TEXT: Record<Mode, string> = { plus: '+', minus: '−', mixed: '±' };

/** Короткое описание настроек для экрана: «± · 2-значные · 7 чисел · 0,8 с». */
export function describeSettings(settings: AnzanSettings): string {
  const digits =
    settings.mode === 'plus'
      ? settings.digitsPlus
      : settings.mode === 'minus'
        ? settings.digitsMinus
        : settings.digitsPlus === settings.digitsMinus
          ? settings.digitsPlus
          : `${settings.digitsPlus}/${settings.digitsMinus}`;
  return `${MODE_TEXT[settings.mode]} · ${digits}-значные · ${settings.count} ${plural(settings.count, ['число', 'числа', 'чисел'])} · ${formatInterval(settings.intervalMs)}`;
}

// ---------------------------------------------------------------------
// Сложность игрока (режим класса) и быстрые правки прямо на экране игры
// ---------------------------------------------------------------------

/**
 * Сложность — та часть настроек, которая может быть своей у каждого игрока.
 * Скорость и количество чисел общие: числа вспыхивают у всех одновременно.
 */
export type Difficulty = Pick<
  AnzanSettings,
  'mode' | 'digitsPlus' | 'digitsMinus' | 'allowedPlus' | 'allowedMinus'
>;

/** Вырезает сложность из полных настроек. */
export function difficultyOf(settings: AnzanSettings): Difficulty {
  const { mode, digitsPlus, digitsMinus, allowedPlus, allowedMinus } = settings;
  return {
    mode,
    digitsPlus,
    digitsMinus,
    allowedPlus: [...allowedPlus],
    allowedMinus: [...allowedMinus],
  };
}

/** Общие настройки, к которым применена сложность игрока (null — «как у всех»). */
export function withDifficulty(
  settings: AnzanSettings,
  difficulty: Difficulty | null | undefined,
): AnzanSettings {
  return difficulty
    ? normalizeSettings({ ...settings, ...difficultyOf({ ...settings, ...difficulty }) })
    : settings;
}

/** Проверяет сохранённую сложность. Всё, что не похоже на сложность, — «как у всех» (null). */
export function normalizeDifficulty(raw: unknown): Difficulty | null {
  if (!raw || typeof raw !== 'object') return null;
  return difficultyOf(
    normalizeSettings({ ...DEFAULT_SETTINGS, ...(raw as Partial<AnzanSettings>) }),
  );
}

/** Одинаковы ли две сложности (тогда своя сложность не нужна). */
export function sameDifficulty(a: Difficulty, b: Difficulty): boolean {
  return (
    JSON.stringify(difficultyOf(a as AnzanSettings)) ===
    JSON.stringify(difficultyOf(b as AnzanSettings))
  );
}

/** Короткое описание сложности: «± · 2-значные». */
export function describeDifficulty(difficulty: Difficulty): string {
  return describeSettings({ ...DEFAULT_SETTINGS, ...difficulty })
    .split(' · ')
    .slice(0, 2)
    .join(' · ');
}

/**
 * Шаг стрелками на экране игры: count — на одно число, intervalMs — на 0,1 с.
 * direction: +1 больше, −1 меньше. Границы те же, что в настройках.
 */
export function stepSetting(
  settings: AnzanSettings,
  key: 'count' | 'intervalMs',
  direction: 1 | -1,
): AnzanSettings {
  const step = key === 'count' ? 1 : LIMITS.intervalMs.step;
  const { min, max } = LIMITS[key];
  return { ...settings, [key]: clamp(settings[key] + direction * step, min, max) };
}
