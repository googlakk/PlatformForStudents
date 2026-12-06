// Кто сейчас работает с сайтом: ученик или учитель.
//
// Пока сервера нет, вход устроен так:
//   - по умолчанию любой человек — ученик (role: 'student');
//   - учитель на своём устройстве один раз задаёт PIN-код и роль
//     (классный руководитель или завуч), потом входит по этому PIN;
//   - вход действует, пока открыта вкладка (sessionStorage), и сбрасывается кнопкой «Выйти».
//
// ВАЖНО: это защита «от случайного нажатия», а не настоящая безопасность.
// Всё хранится в браузере, и знающий человек может её обойти.
// Настоящие пароли и роли появятся вместе с сервером (см. docs/rbac.md):
// тогда достаточно заменить createLocalAuth() на вход через сервер
// с теми же методами — страницы менять не придётся.

const PIN_KEY = 'platform:teacher-pin'; // { salt, hash, role, name }
const SESSION_KEY = 'platform:session'; // { id, name, role } — только на время вкладки

/** Ученик по умолчанию: заходит без пароля. */
export const STUDENT = { id: 'student', name: 'Ученик', role: 'student', classIds: [] };

/** Превращает PIN в «отпечаток» SHA-256, чтобы не хранить сам PIN. */
export async function hashPin(pin, salt) {
  const bytes = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** PIN — от 4 до 8 цифр. */
export function isValidPin(pin) {
  return /^\d{4,8}$/.test(String(pin));
}

function read(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // Хранилище недоступно — вход просто не запомнится.
  }
}

/**
 * Вход «на этом устройстве».
 * local   — где хранится PIN (по умолчанию localStorage);
 * session — где хранится текущий вход (по умолчанию sessionStorage);
 * classIds — функция: какие классы принадлежат учителю (на своём устройстве — все).
 */
export function createLocalAuth({
  local = globalThis.localStorage,
  session = globalThis.sessionStorage,
  classIds = async () => [],
} = {}) {
  return {
    /** Текущий пользователь: учитель после входа, иначе ученик. */
    async currentUser() {
      const user = read(session, SESSION_KEY);
      if (!user) return STUDENT;
      return { ...user, classIds: await classIds() };
    },

    /** Задан ли уже PIN учителя на этом устройстве. */
    hasPin() {
      return read(local, PIN_KEY) !== null;
    },

    /** Первый вход: учитель задаёт PIN, имя и роль. Сразу выполняет вход. */
    async setup({ pin, name, role }) {
      if (!isValidPin(pin)) throw new Error('PIN — от 4 до 8 цифр');
      if (!['teacher', 'headTeacher'].includes(role)) throw new Error('Неизвестная роль');
      const salt = globalThis.crypto.randomUUID();
      write(local, PIN_KEY, { salt, hash: await hashPin(pin, salt), role, name: name.trim() });
      return this.signIn(pin);
    },

    /** Вход по PIN. Возвращает пользователя или null, если PIN неверный. */
    async signIn(pin) {
      const saved = read(local, PIN_KEY);
      if (!saved || (await hashPin(pin, saved.salt)) !== saved.hash) return null;
      write(session, SESSION_KEY, { id: 'local-teacher', name: saved.name, role: saved.role });
      return this.currentUser();
    },

    /** Проверить PIN, не меняя вход (например, чтобы выйти из теста ученика). */
    async checkPin(pin) {
      const saved = read(local, PIN_KEY);
      return Boolean(saved) && (await hashPin(pin, saved.salt)) === saved.hash;
    },

    /** Выход: снова ученик. */
    signOut() {
      write(session, SESSION_KEY, null);
    },

    /**
     * Забыть PIN (например, если учитель сменился). Нужен старый PIN,
     * иначе ученик мог бы сбросить чужой PIN и задать свой.
     * Если PIN забыт — см. docs/rbac.md, раздел «Забыли PIN».
     */
    async reset(pin) {
      if (!(await this.checkPin(pin))) return false;
      write(local, PIN_KEY, null);
      write(session, SESSION_KEY, null);
      return true;
    },
  };
}
