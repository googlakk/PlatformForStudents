// Последний открытый тренажёр — для карточки «Продолжить» на главной.
// Каждый тренажёр при открытии вызывает rememberTrainer('<id>').

const KEY = 'platform:recent';

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function rememberTrainer(
  id: string,
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): void {
  try {
    storage?.setItem(KEY, id);
  } catch {
    // Хранилище недоступно — главная просто покажет первый тренажёр.
  }
}

export function lastTrainer(
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): string | null {
  try {
    return storage?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}
