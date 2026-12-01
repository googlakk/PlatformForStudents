// Прогресс ученика: серия дней с занятиями и выученные слова по уровням.
//
// Аккаунтов пока нет, поэтому всё хранится только в этом браузере
// (localStorage). На другом компьютере прогресс начнётся с нуля.
//
// Формат:
//   {
//     days: ["2026-11-30", ...],               — дни, когда ученик занимался
//     levels: { kids: { title, total, learned: ["apple", ...] } }
//   }

const KEY = 'platform:progress';

/** Пустой прогресс. */
export function emptyProgress() {
  return { days: [], levels: {} };
}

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

/**
 * Сколько дней подряд ученик занимается, считая сегодня.
 * Если сегодня ещё не занимался, серия считается со вчерашнего дня.
 */
export function streak(progress, today = new Date()) {
  const days = new Set(progress.days);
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
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return labels.map((label, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return {
      label,
      done: progress.days.includes(dayKey(day)),
      today: dayKey(day) === dayKey(today),
    };
  });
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

/** Доля выученных слов уровня, 0–100. */
export function levelPercent(progress, levelId) {
  const entry = progress.levels[levelId];
  if (!entry || !entry.total) return 0;
  return Math.min(100, Math.round((entry.learned.length / entry.total) * 100));
}

/** Читает прогресс из браузера. */
export function loadProgress(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    return { ...emptyProgress(), ...saved };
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
