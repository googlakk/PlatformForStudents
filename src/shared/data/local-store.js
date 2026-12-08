// Хранилище классов и результатов тестирования В ЭТОМ БРАУЗЕРЕ (localStorage).
//
// Все методы асинхронные (async), хотя localStorage работает мгновенно.
// Так сделано специально: у будущего хранилища на сервере (api-store.js)
// будут те же методы, но с запросами по сети — и код страниц не изменится.
//
// Форматы:
//   класс: { id, name, examiner, pupils: [{ id, name }] }
//   тест:  { id, classId, trainer, config, createdAt, createdBy, version, editedAt,
//            results: { [pupilId]: { status: 'done' | 'absent', answers: [...], finishedAt,
//                                    version, retake } } }

const CLASSES_KEY = 'platform:classes';
const TESTS_KEY = 'platform:tests';

/** Короткий уникальный id: «c-lq3x9a-4f2k». */
export function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createLocalStore(storage = globalThis.localStorage) {
  const read = (key) => {
    try {
      return JSON.parse(storage.getItem(key)) ?? [];
    } catch {
      return [];
    }
  };
  const write = (key, items) => {
    try {
      storage.setItem(key, JSON.stringify(items));
    } catch {
      throw new Error(
        'Не удалось сохранить: в браузере закончилось место или он запрещает хранение.',
      );
    }
  };
  const upsert = (key, item) => {
    const items = read(key).filter((other) => other.id !== item.id);
    write(key, [...items, item]);
    return item;
  };

  return {
    classes: {
      async list() {
        return read(CLASSES_KEY);
      },
      async get(id) {
        return read(CLASSES_KEY).find((item) => item.id === id) ?? null;
      },
      async save(item) {
        return upsert(CLASSES_KEY, { ...item, id: item.id ?? newId('c') });
      },
      async remove(id) {
        write(
          CLASSES_KEY,
          read(CLASSES_KEY).filter((item) => item.id !== id),
        );
      },
    },
    tests: {
      async list({ classId } = {}) {
        const all = read(TESTS_KEY);
        return classId ? all.filter((item) => item.classId === classId) : all;
      },
      async get(id) {
        return read(TESTS_KEY).find((item) => item.id === id) ?? null;
      },
      async save(item) {
        return upsert(TESTS_KEY, { ...item, id: item.id ?? newId('t') });
      },
      async remove(id) {
        write(
          TESTS_KEY,
          read(TESTS_KEY).filter((item) => item.id !== id),
        );
      },
    },
  };
}
