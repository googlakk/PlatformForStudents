// Тестирование класса учителем: состав теста, подсчёт баллов и отчёт.
// Здесь только расчёты, без страницы — поэтому всё легко проверить тестами
// (tests/multiplication-class-test.test.js).
import { parseKey, shuffle, toQuestion } from './facts.js';
import { DEFAULT_MULTIPLIERS, isOutdated, testFacts } from './test-settings.ts';

/** Настройки теста по умолчанию. */
export const DEFAULT_CONFIG = {
  tables: [2, 3, 4, 5, 6, 7, 8, 9],
  multipliers: [...DEFAULT_MULTIPLIERS], // на что умножаем: без лёгких × 1 и × 10
  count: 20, // число или 'all'
  seconds: 6, // 0 — без ограничения времени
  reversePairs: true, // показывать и 7 × 6, и 6 × 7
  showResult: false, // показать ученику результат после теста
};

/** Ниже этого процента таблица считается «слабой». */
export const WEAK_PERCENT = 70;

/** Сколько фактов попадёт в тест с такими настройками ({ tables, multipliers }). */
export function poolSize(config) {
  return testFacts(config).length;
}

/** Вопросы теста для одного ученика (у каждого свой случайный порядок). */
export function buildTest(config, random = Math.random) {
  const keys = shuffle(testFacts(config), random);
  const count = config.count === 'all' ? keys.length : Math.min(config.count, keys.length);
  return keys.slice(0, count).map((key) => {
    if (config.reversePairs) return toQuestion(key, random);
    // Без обратных пар множитель из выбранной таблицы всегда стоит первым: 7 × 3, а не 3 × 7.
    const [a, b] = parseKey(key);
    return config.tables.includes(b) && !config.tables.includes(a)
      ? { key, a: b, b: a }
      : { key, a, b };
  });
}

/** Итог по ответам одного ученика: { right, total, percent, avgMs }. */
export function score(answers) {
  const right = answers.filter((answer) => answer.correct).length;
  const total = answers.length;
  const answered = answers.filter((answer) => !answer.timedOut);
  const avgMs = answered.length
    ? answered.reduce((sum, answer) => sum + answer.ms, 0) / answered.length
    : null;
  return { right, total, percent: total ? Math.round((right / total) * 100) : 0, avgMs };
}

/** Таблицы, в которых ученик ответил верно меньше чем на 70% (из выбранных в тесте). */
export function weakTables(answers, tables) {
  return tables.filter((table) => {
    const own = answers.filter((answer) => answer.a === table || answer.b === table);
    if (own.length < 2) return false;
    const right = own.filter((answer) => answer.correct).length;
    return (right / own.length) * 100 < WEAK_PERCENT;
  });
}

/**
 * Отчёт по классу.
 * test — { config, results }, cls — { pupils: [{ id, name }] }.
 */
export function classReport(test, cls) {
  const pupils = cls.pupils.map((pupil) => {
    const result = test.results?.[pupil.id];
    if (!result) return { ...pupil, status: 'waiting' };
    if (result.status === 'absent') return { ...pupil, status: 'absent' };
    return {
      ...pupil,
      status: 'done',
      // Проходил по старым настройкам (учитель потом изменил тест).
      outdated: isOutdated(test, result),
      // Учитель отправил на перепрохождение: старый результат пока в отчёте.
      retake: Boolean(result.retake),
      ...score(result.answers),
      weak: weakTables(result.answers, test.config.tables),
      answers: result.answers,
      finishedAt: result.finishedAt,
    };
  });

  const done = pupils.filter((pupil) => pupil.status === 'done');
  const facts = {};
  for (const pupil of done) {
    for (const answer of pupil.answers) {
      const stat = (facts[answer.key] ??= { right: 0, total: 0 });
      stat.total += 1;
      if (answer.correct) stat.right += 1;
    }
  }
  const factPercent = Object.fromEntries(
    Object.entries(facts).map(([key, stat]) => [key, Math.round((stat.right / stat.total) * 100)]),
  );
  const hardest = Object.entries(factPercent)
    .filter(([key, percent]) => facts[key].total >= 2 && percent < 100)
    .sort((x, y) => x[1] - y[1] || facts[y[0]].total - facts[x[0]].total)[0];
  const timed = done.filter((pupil) => pupil.avgMs !== null);

  return {
    pupils,
    done: done.length,
    absent: pupils.filter((pupil) => pupil.status === 'absent').length,
    waiting: pupils.filter((pupil) => pupil.status === 'waiting').length,
    retakes: done.filter((pupil) => pupil.retake).length,
    outdated: done.filter((pupil) => pupil.outdated).length,
    average: done.length
      ? Math.round(done.reduce((sum, p) => sum + p.percent, 0) / done.length)
      : null,
    avgMs: timed.length ? timed.reduce((sum, p) => sum + p.avgMs, 0) / timed.length : null,
    needHelp: done.filter((pupil) => pupil.percent < WEAK_PERCENT).length,
    hardest: hardest ? { key: hardest[0], percent: hardest[1] } : null,
    factPercent,
  };
}

/**
 * Кто проходит тест следующим.
 * Учитель может выбрать любого ученика в очереди: ждущего, отсутствовавшего
 * или уже прошедшего (тогда это повторная попытка). Иначе — первый ждущий,
 * а когда ждущих нет — первый, кого отправили на перепрохождение.
 * @template {{ id: string, status: string, retake?: boolean }} P
 * @param {P[]} pupils
 * @param {string | null} [pickedId]
 * @returns {P | null}
 */
export function pickNext(pupils, pickedId = null) {
  return (
    pupils.find((pupil) => pupil.id === pickedId) ??
    pupils.find((pupil) => pupil.status === 'waiting') ??
    pupils.find((pupil) => pupil.status === 'done' && pupil.retake) ??
    null
  );
}

/**
 * Результаты теста с новой попыткой ученика.
 * Новая попытка заменяет прежнюю: в отчёте и Excel всегда последний результат.
 * version — версия настроек теста, по которой ученик прошёл тест (test.version).
 */
export function withResult(results, pupilId, answers, finishedAt, version = 1) {
  return {
    ...results,
    [pupilId]: {
      status: 'done',
      version,
      answers: answers.map((answer) => ({ ...answer, retry: undefined })),
      finishedAt,
    },
  };
}

/** Секунды для отчёта: 3450 мс → «3,5». */
export function seconds(ms) {
  return ms === null || ms === undefined ? '—' : (ms / 1000).toFixed(1).replace('.', ',');
}
