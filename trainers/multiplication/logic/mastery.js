// Насколько хорошо ученик знает каждый факт — «яркость звезды».
//
// Уровни (LEVEL):
//   0 «новый»   — ещё ни разу не отвечал;
//   1 «учу»     — отвечал, но медленно или с ошибками;
//   2 «бегло»   — последний верный ответ быстрее 6 секунд;
//   3 «освоено» — верно быстрее 3 секунд в два разных дня.
//
// Повторение по интервалам (система коробок Лейтнера):
// у каждого факта есть «коробка» 0–5. Быстрый верный ответ двигает факт
// в следующую коробку, ошибка возвращает в нулевую. Чем дальше коробка,
// тем реже факт попадается: через 0, 1, 2, 4, 8 и 16 дней.
import { dayKey } from '../../../src/shared/progress.js';
import { BASE, parseKey, shuffle } from './facts.js';

export const LEVEL = { NEW: 0, LEARNING: 1, FLUENT: 2, MASTERED: 3 };
export const LEVEL_TITLES = ['Новые', 'Учу', 'Бегло', 'Освоено'];

export const FLUENT_MS = 6000;
export const MASTERED_MS = 3000;
/** Через сколько дней повторить факт из коробки 0, 1, 2... */
export const INTERVALS = [0, 1, 2, 4, 8, 16];
/** Сколько клеток 10 × 10 нужно довести до «бегло», чтобы открылся уровень «11 и 12». */
export const UNLOCK_CELLS = 80;

/** Порядок, в котором даём новые факты: от лёгких таблиц к трудным. */
const EASY_ORDER = [1, 10, 2, 5, 11, 3, 4, 9, 6, 12, 8, 7];

/** Пустой прогресс тренажёра. */
export function emptyState() {
  return { facts: {} };
}

/** Запись о факте (или пустая, если ученик его ещё не видел). */
export function factInfo(state, key) {
  return (
    state.facts[key] ?? { level: LEVEL.NEW, box: 0, due: null, seen: 0, right: 0, fastDays: [] }
  );
}

/** Уровень факта 0–3. */
export function levelOf(state, key) {
  return factInfo(state, key).level;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Записывает ответ ученика.
 *   correct  — верно ли;
 *   ms       — за сколько миллисекунд ответил;
 *   timedOut — не успел в режиме «Проверка» (без штрафа к уровню).
 * Возвращает новый уровень факта.
 */
export function recordFactAnswer(state, key, { correct, ms, timedOut = false }, date = new Date()) {
  const info = { ...factInfo(state, key) };
  const today = dayKey(date);
  info.seen += 1;
  info.lastMs = ms;

  if (correct) {
    info.right += 1;
    if (ms <= MASTERED_MS && !info.fastDays.includes(today)) {
      info.fastDays = [...info.fastDays, today].slice(-5);
    }
    if (ms <= FLUENT_MS) info.box = Math.min(info.box + 1, INTERVALS.length - 1);

    if (ms <= MASTERED_MS && info.fastDays.length >= 2) info.level = LEVEL.MASTERED;
    else if (ms <= FLUENT_MS) info.level = Math.max(info.level, LEVEL.FLUENT);
    else info.level = Math.max(LEVEL.LEARNING, info.level - 1);
  } else {
    info.box = 0;
    // Ошибка не гасит звезду полностью: уровень падает на одну ступень, но не ниже «учу».
    // Если просто не успел в «Проверке» — уровень не трогаем.
    info.level = timedOut
      ? Math.max(LEVEL.LEARNING, info.level)
      : Math.max(LEVEL.LEARNING, info.level - 1);
  }

  info.due = dayKey(addDays(date, INTERVALS[info.box]));
  state.facts[key] = info;
  return info.level;
}

/** Сложность таблицы: чем меньше число, тем раньше её даём. */
function difficulty(key) {
  const [a, b] = parseKey(key);
  return Math.max(EASY_ORDER.indexOf(a), EASY_ORDER.indexOf(b)) * 100 + a * b;
}

/**
 * Что повторить сегодня. keys — какие факты сейчас доступны ученику.
 * Возвращает { review, weak, fresh } — списки ключей.
 */
export function planToday(state, keys, today = new Date()) {
  const todayKey = dayKey(today);
  const seen = keys.filter((key) => factInfo(state, key).seen > 0);
  const review = seen
    .filter((key) => factInfo(state, key).due <= todayKey && levelOf(state, key) >= LEVEL.FLUENT)
    .sort((x, y) => factInfo(state, x).due.localeCompare(factInfo(state, y).due));
  const weak = seen
    .filter((key) => levelOf(state, key) === LEVEL.LEARNING)
    .sort((x, y) => factInfo(state, x).box - factInfo(state, y).box);
  const fresh = keys
    .filter((key) => factInfo(state, key).seen === 0)
    .sort((x, y) => difficulty(x) - difficulty(y));
  return { review, weak, fresh };
}

/**
 * Набор вопросов «Тренировки дня».
 * Сначала слабые и те, что пора повторить, потом 3 новых, остальное — повторение пройденного.
 */
export function buildDailySet(
  state,
  keys,
  { size = 20, newLimit = 3, today = new Date(), random = Math.random } = {},
) {
  const { review, weak, fresh } = planToday(state, keys, today);
  const picked = new Set();
  const take = (list, limit) => {
    for (const key of list) {
      if (picked.size >= limit) break;
      picked.add(key);
    }
  };
  const freshCount = Math.min(newLimit, fresh.length);
  take(weak, size - freshCount);
  take(review, size - freshCount);
  take(fresh.slice(0, freshCount), size);
  // Если всё повторено, добираем самые «слабые» из пройденного.
  const rest = keys
    .filter((key) => factInfo(state, key).seen > 0)
    .sort(
      (x, y) =>
        factInfo(state, x).box - factInfo(state, y).box || levelOf(state, x) - levelOf(state, y),
    );
  take(rest, size);
  take(fresh, size); // совсем новый ученик: только новые факты
  return shuffle([...picked], random);
}

/**
 * Сколько клеток таблицы на каждом уровне.
 * Считаем клетки сетки (6 × 7 и 7 × 6 — две клетки), как их видит ученик на карте.
 */
export function cellCounts(state, numbers = BASE) {
  const counts = [0, 0, 0, 0];
  for (const a of numbers) {
    for (const b of numbers) counts[levelOf(state, a <= b ? `${a}x${b}` : `${b}x${a}`)] += 1;
  }
  return counts;
}

/** Сколько клеток 10 × 10 горят «бегло» или «освоено». */
export function litCells(state) {
  const counts = cellCounts(state, BASE);
  return counts[LEVEL.FLUENT] + counts[LEVEL.MASTERED];
}

/** Открыт ли уровень «11 и 12». */
export function isExtendedUnlocked(state) {
  return litCells(state) >= UNLOCK_CELLS;
}
