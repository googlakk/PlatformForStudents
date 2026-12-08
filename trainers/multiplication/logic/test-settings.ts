// Настройки теста учителя: какие примеры попадут в тест и что меняется,
// когда учитель редактирует уже начатый тест.
// Здесь только расчёты, без страницы — всё проверяется тестами
// (tests/multiplication-test-settings.test.ts).
import { BASE, factKey, factsOfTables } from './facts.js';

/** Из чего учитель выбирает второй множитель («На что умножаем»). */
export const MULTIPLIER_CHOICES: readonly number[] = BASE;

/**
 * Второй множитель по умолчанию: 2–9.
 * × 1 и × 10 слишком лёгкие и портят анализ, поэтому выключены,
 * пока учитель сам их не включит.
 */
export const DEFAULT_MULTIPLIERS: readonly number[] = [2, 3, 4, 5, 6, 7, 8, 9];

/** Настройки одного теста учителя. */
export interface TestConfig {
  /** Какие таблицы проверяем: × 7, × 8… */
  tables: number[];
  /**
   * На что умножаем (второй множитель).
   * Нет поля — старый тест, созданный до этой настройки: тогда второй множитель
   * берётся из всей таблицы 1–10 (как было раньше), чтобы старые отчёты не изменились.
   */
  multipliers?: number[];
  /** Вопросов на ученика: число или 'all'. */
  count: number | 'all';
  /** Секунд на вопрос, 0 — без ограничения. */
  seconds: number;
  /** Показывать и 7 × 6, и 6 × 7. */
  reversePairs: boolean;
  /** Показать ученику результат после теста. */
  showResult: boolean;
}

/** Результат ученика в тесте (только поля, нужные здесь). */
export interface PupilResult {
  status: 'done' | 'absent';
  /** По какой версии настроек проходил тест. Нет поля — по первой. */
  version?: number;
  /** Учитель отправил ученика на перепрохождение; старый результат пока остаётся. */
  retake?: boolean;
  [field: string]: unknown;
}

/** Тест учителя (только поля, нужные здесь). */
export interface ClassTest {
  config: TestConfig;
  /** Версия настроек: растёт, когда учитель меняет то, что влияет на вопросы. */
  version?: number;
  results?: Record<string, PupilResult>;
  [field: string]: unknown;
}

/**
 * Все примеры теста без повторов (6 × 7 и 7 × 6 — один пример).
 * В тест попадает пример, где один множитель — из выбранных таблиц,
 * а второй — из «На что умножаем».
 * testFacts({ tables: [4], multipliers: [2, 3] }) → ["2x4", "3x4"], без 1 × 4 и 4 × 10.
 */
export function testFacts(config: Pick<TestConfig, 'tables' | 'multipliers'>): string[] {
  const { tables, multipliers } = config;
  if (!multipliers) return factsOfTables(tables);
  const keys = new Set<string>();
  for (const table of [...tables].sort((a, b) => a - b)) {
    for (const multiplier of [...multipliers].sort((a, b) => a - b)) {
      keys.add(factKey(table, multiplier));
    }
  }
  return [...keys];
}

/** Подпись для экранов и Excel: «2–9» или «2, 3, 7». Старый тест — «1–10». */
export function multipliersText(config: Pick<TestConfig, 'tables' | 'multipliers'>): string {
  const list = config.multipliers ?? (config.tables.some((t) => t > 10) ? [1, 12] : [1, 10]);
  if (!config.multipliers) return `${list[0]}–${list[1]}`;
  const sorted = [...list].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const solid =
    first !== undefined &&
    last !== undefined &&
    sorted.length > 2 &&
    last - first + 1 === sorted.length;
  return solid ? `${first}–${last}` : sorted.join(', ');
}

const samePool = (before: TestConfig, after: TestConfig): boolean => {
  const x = testFacts(before).sort();
  const y = testFacts(after).sort();
  return x.length === y.length && x.every((key, i) => key === y[i]);
};

/**
 * Меняют ли новые настройки сами вопросы теста.
 * Сравниваем набор примеров, а не галочки: старый тест (× 1–10 по умолчанию)
 * с явно включёнными 1–10 — это те же вопросы.
 * «Показывать результат» на вопросы не влияет — после его смены результаты не устаревают.
 */
export function questionsChanged(before: TestConfig, after: TestConfig): boolean {
  return (
    !samePool(before, after) ||
    before.count !== after.count ||
    before.seconds !== after.seconds ||
    before.reversePairs !== after.reversePairs
  );
}

/**
 * Тест с новыми настройками. Результаты учеников НЕ удаляются:
 * если поменялись вопросы, растёт версия, и прежние результаты становятся
 * «по старым настройкам» (см. isOutdated).
 */
export function editTest<T extends ClassTest>(test: T, config: TestConfig): T {
  const version = test.version ?? 1;
  return {
    ...test,
    config: { ...config },
    version: questionsChanged(test.config, config) ? version + 1 : version,
  };
}

/** Ученик проходил тест по старым настройкам (учитель потом их поменял). */
export function isOutdated(test: ClassTest, result: PupilResult | undefined): boolean {
  return result?.status === 'done' && (result.version ?? 1) < (test.version ?? 1);
}

/**
 * Отправить учеников на перепрохождение.
 * Прежний результат остаётся в отчёте, пока ученик не пройдёт тест заново.
 * Отсутствовавшие и ещё не проходившие и так в очереди — их это не касается.
 */
export function askRetake(
  results: Record<string, PupilResult> | undefined,
  pupilIds: readonly string[],
): Record<string, PupilResult> {
  const next: Record<string, PupilResult> = { ...results };
  for (const id of pupilIds) {
    const result = next[id];
    if (result?.status === 'done') next[id] = { ...result, retake: true };
  }
  return next;
}

/** Отменить перепрохождение для ученика (учитель передумал). */
export function cancelRetake(
  results: Record<string, PupilResult> | undefined,
  pupilId: string,
): Record<string, PupilResult> {
  const result = results?.[pupilId];
  if (!result?.retake) return { ...results };
  const rest: PupilResult = { ...result };
  delete rest.retake;
  return { ...results, [pupilId]: rest };
}
