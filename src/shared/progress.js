// Прогресс ученика: серия дней с занятиями и выученные слова по уровням.
//
// Аккаунтов пока нет, поэтому всё хранится только в этом браузере
// (localStorage). На другом компьютере прогресс начнётся с нуля.
//
// Формат:
//   {
//     days: ["2026-11-30", ...],               — дни, когда ученик занимался
//     levels: { kids: { title, total, learned: ["apple", ...] } },
//     answers: { "2026-11-30": [верных, всего], ... } — ответы тренировки по дням
//   }

const KEY = 'platform:progress';

/** Пустой прогресс. */
export function emptyProgress() {
  return { days: [], levels: {}, answers: {} };
}

/** Цель дня на главной: сколько слов написать за день. */
export const DAILY_GOAL = 20;

/** Дата в виде "2026-11-30" по местному времени ученика. */
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Отмечает, что сегодня ученик занимался. */
export function markDay(progress, date = new Date()) {
  const key = dayKey(date);
  if (!progress.days.includes(key)) progress.days = [...progress.days, key].sort().slice(-400);
  return progress;
}

/** Все дни с занятиями: отмеченные дни и дни, в которые есть ответы. */
function studiedDays(progress) {
  return new Set([...progress.days, ...Object.keys(progress.answers ?? {})]);
}

/** Занимался ли ученик в этот день. */
export function studiedOn(progress, date = new Date()) {
  return studiedDays(progress).has(dayKey(date));
}

/**
 * Сколько дней подряд ученик занимается, считая сегодня.
 * Если сегодня ещё не занимался, серия считается со вчерашнего дня.
 */
export function streak(progress, today = new Date()) {
  const days = studiedDays(progress);
  const day = new Date(today);
  if (!days.has(dayKey(day))) day.setDate(day.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(day))) {
    count += 1;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

/** Дни текущей недели (Пн–Вс): { label, done, today }. */
export function week(progress, today = new Date()) {
  const labels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const studied = studiedDays(progress);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return labels.map((label, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return {
      label,
      done: studied.has(dayKey(day)),
      today: dayKey(day) === dayKey(today),
    };
  });
}

/** Выучено ли уже слово этого уровня. */
export function isLearned(progress, levelId, word) {
  return progress.levels[levelId]?.learned?.includes(word.toLowerCase()) ?? false;
}

/** Запоминает правильно написанное слово уровня. */
export function markLearned(progress, level, word) {
  const entry = progress.levels[level.id] ?? { learned: [] };
  const key = word.toLowerCase();
  progress.levels[level.id] = {
    title: level.title,
    total: level.total,
    learned: entry.learned.includes(key) ? entry.learned : [...entry.learned, key],
  };
  return progress;
}

/** Забывает слово, выученное по ошибке (жюри отменило ответ). */
export function unmarkLearned(progress, levelId, word) {
  const entry = progress.levels[levelId];
  if (!entry) return progress;
  entry.learned = entry.learned.filter((w) => w !== word.toLowerCase());
  return progress;
}

/**
 * Запоминает ответ: верный или нет. Хранит последние 60 дней.
 * Ответ — это и есть «занимался сегодня»: именно он продолжает серию дней.
 * (Раньше день отмечался при старте раунда, и серия росла без единого слова.)
 */
export function recordAnswer(progress, correct, date = new Date()) {
  markDay(progress, date);
  const key = dayKey(date);
  const answers = { ...progress.answers };
  const [right, total] = answers[key] ?? [0, 0];
  answers[key] = [right + (correct ? 1 : 0), total + 1];
  const keep = Object.keys(answers).sort().slice(-60);
  progress.answers = Object.fromEntries(keep.map((k) => [k, answers[k]]));
  return progress;
}

/**
 * Отменяет ответ, записанный recordAnswer (жюри нажало не ту кнопку).
 * Если за день не осталось ответов, день снова становится «не занимался».
 */
export function unrecordAnswer(progress, correct, date = new Date()) {
  const key = dayKey(date);
  const [right, total] = progress.answers[key] ?? [0, 0];
  if (total <= 1) {
    progress.answers = Object.fromEntries(
      Object.entries(progress.answers).filter(([day]) => day !== key),
    );
    progress.days = progress.days.filter((d) => d !== key);
  } else {
    progress.answers = { ...progress.answers, [key]: [right - (correct ? 1 : 0), total - 1] };
  }
  return progress;
}

/** Сколько слов ученик написал сегодня (верно и неверно). */
export function wordsToday(progress, today = new Date()) {
  return progress.answers[dayKey(today)]?.[1] ?? 0;
}

/** Точность за последние 7 дней, 0–100. null — если ответов не было. */
export function weekAccuracy(progress, today = new Date()) {
  let right = 0;
  let total = 0;
  const day = new Date(today);
  for (let i = 0; i < 7; i += 1) {
    const [r, t] = progress.answers[dayKey(day)] ?? [0, 0];
    right += r;
    total += t;
    day.setDate(day.getDate() - 1);
  }
  return total === 0 ? null : Math.round((right / total) * 100);
}

/** Сколько слов выучено на всех уровнях вместе. */
export function learnedTotal(progress) {
  return Object.values(progress.levels).reduce((sum, entry) => sum + entry.learned.length, 0);
}

/** Доля выученных слов уровня, 0–100. */
export function levelPercent(progress, levelId) {
  const entry = progress.levels[levelId];
  if (!entry || !entry.total) return 0;
  return Math.min(100, Math.round((entry.learned.length / entry.total) * 100));
}

/** Приводит сохранённые данные к нужному виду: испорченное поле заменяется пустым. */
function clean(saved) {
  const base = emptyProgress();
  if (!saved || typeof saved !== 'object') return base;
  const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const isObject = (o) => o && typeof o === 'object' && !Array.isArray(o);
  return {
    ...base,
    ...saved,
    days: Array.isArray(saved.days) ? [...new Set(saved.days.filter(isDay))].sort() : base.days,
    levels: isObject(saved.levels) ? saved.levels : base.levels,
    answers: isObject(saved.answers) ? saved.answers : base.answers,
  };
}

/** Читает прогресс из браузера. */
export function loadProgress(storage = globalThis.localStorage) {
  try {
    // Старые сохранения без поля answers тоже читаются: пустое поле берётся из emptyProgress().
    return clean(JSON.parse(storage.getItem(KEY)));
  } catch {
    return emptyProgress();
  }
}

/** Сохраняет прогресс в браузере. */
export function saveProgress(progress, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Хранилище недоступно (например, приватный режим) — просто не сохраняем.
  }
}
