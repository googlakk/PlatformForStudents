// Проверка ответов и счёт игроков.
import type { Example } from './generator.ts';

/** Очки за верный ответ (как в memoreMee). */
export const POINTS_PER_CORRECT = 10;

/** Игроков в режиме класса: от 2 до 10 на одном экране. */
export const CLASS_PLAYERS = { min: 2, max: 10 } as const;

export interface Player {
  name: string;
  /** Очки за все примеры этой игры. */
  points: number;
  /** Верных ответов подряд. */
  streak: number;
}

export interface Verdict {
  /** Что ввёл ученик; null — поле пустое или там не число. */
  given: number | null;
  correct: boolean;
}

/** Разбирает ответ ученика: пробелы и «−» вместо «-» не мешают. */
export function parseAnswer(raw: string): number | null {
  const text = raw.replace(/\s+/g, '').replace('−', '-');
  if (!/^-?\d+$/.test(text)) return null;
  return Number(text);
}

export function checkAnswer(example: Example, raw: string): Verdict {
  const given = parseAnswer(raw);
  return { given, correct: given === example.answer };
}

/** Игроки по умолчанию: «Игрок 1», «Игрок 2»… */
export function makePlayers(count: number, names: readonly string[] = []): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    name: names[i]?.trim() || `Игрок ${i + 1}`,
    points: 0,
    streak: 0,
  }));
}

/** Начисляет очки после примера. Возвращает новых игроков, старых не меняет. */
export function scoreRound(players: readonly Player[], verdicts: readonly Verdict[]): Player[] {
  return players.map((player, i) =>
    verdicts[i]?.correct
      ? { ...player, points: player.points + POINTS_PER_CORRECT, streak: player.streak + 1 }
      : { ...player, streak: 0 },
  );
}

/** Места игроков по очкам: одинаковые очки — одно место (1, 1, 3). */
export function places(players: readonly Player[]): number[] {
  return players.map(
    (player) => 1 + players.filter((other) => other.points > player.points).length,
  );
}

/** Все ли игроки подтвердили ответ — тогда ответы открываются сами. */
export function everyoneAnswered(confirmed: readonly boolean[]): boolean {
  return confirmed.length > 0 && confirmed.every(Boolean);
}
