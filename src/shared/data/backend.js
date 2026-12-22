// Единая точка доступа к данным и к текущему пользователю.
//
// Страницы импортируют только этот файл:
//   import { backend } from '../../src/shared/data/backend.js';
//   const user = await backend.auth.currentUser();
//   const tests = await backend.tests.list({ classId });
//
// Каждый вызов проверяет права через can() из src/shared/auth/roles.js.
// Если прав нет — бросается AccessDeniedError. На сервере будет та же проверка,
// а здесь она нужна, чтобы страницы с самого начала писались «правильно».
//
// Сейчас данные лежат в браузере (local-store.js), вход — по PIN (session.js).
// Чтобы подключить сервер, достаточно поменять две строки внизу файла.
// Подробнее: docs/rbac.md
import { can } from '../auth/roles.js';
import { createLocalAuth } from '../auth/session.js';
import { createLocalStore } from './local-store.js';

/** Ошибка «нет прав на это действие». */
export class AccessDeniedError extends Error {
  constructor(permission) {
    super(`Нет доступа: ${permission}`);
    this.name = 'AccessDeniedError';
    this.permission = permission;
  }
}

/**
 * Собирает backend из входа (auth) и хранилища (store), добавляя проверку прав.
 * В тестах сюда передаются поддельные auth и store.
 */
export function createBackend({ auth, store }) {
  async function require(permission, resource) {
    const user = await auth.currentUser();
    if (!can(user, permission, resource)) throw new AccessDeniedError(permission);
    return user;
  }

  return {
    auth,

    classes: {
      async list() {
        const user = await require('class:manage');
        const all = await store.classes.list();
        return all.filter((item) => can(user, 'class:manage', { classId: item.id }));
      },
      async get(id) {
        await require('class:manage', { classId: id });
        return store.classes.get(id);
      },
      async save(item) {
        // Новый класс ещё без id: право проверяется без привязки к классу.
        await require('class:manage', item.id ? { classId: item.id } : {});
        return store.classes.save(item);
      },
    },

    tests: {
      async list({ classId } = {}) {
        const user = await require('report:view', classId ? { classId } : {});
        const all = await store.tests.list({ classId });
        return all.filter((item) => can(user, 'report:view', { classId: item.classId }));
      },
      async get(id) {
        const test = await store.tests.get(id);
        if (test) await require('report:view', { classId: test.classId });
        return test;
      },
      async save(test) {
        const user = await require('test:conduct', { classId: test.classId });
        return store.tests.save({ createdBy: user.name, ...test });
      },
      // Удалить тест вместе со всеми результатами. Удаляет тот, кто может проводить тесты этого класса.
      async remove(id) {
        const test = await store.tests.get(id);
        if (!test) return;
        await require('test:conduct', { classId: test.classId });
        await store.tests.remove(id);
      },
    },
  };
}

// ---------- Что используется сейчас ----------
// Когда появится сервер: заменить createLocalStore() и createLocalAuth()
// на createApiStore(url) и createApiAuth(url) с теми же методами.
const store = createLocalStore();
const auth = createLocalAuth({
  // На своём устройстве учителю принадлежат все классы, созданные на нём.
  classIds: async () => (await store.classes.list()).map((item) => item.id),
});

export const backend = createBackend({ auth, store });
