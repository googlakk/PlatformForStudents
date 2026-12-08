// Роли и права, вход по PIN и проверка прав в backend.
import { describe, it, expect } from 'vitest';
import { can, roleTitle, ROLE_PERMISSIONS, PERMISSIONS } from '../src/shared/auth/roles.js';
import { STUDENT, createLocalAuth, hashPin, isValidPin } from '../src/shared/auth/session.js';
import { AccessDeniedError, createBackend } from '../src/shared/data/backend.js';
import { createLocalStore } from '../src/shared/data/local-store.js';
import { memoryStorage } from './memory-storage.js';

const teacher = { role: 'teacher', classIds: ['3b'] };
const head = { role: 'headTeacher', classIds: [] };

describe('can(): права по ролям', () => {
  it('ученик занимается, но не видит отчёты', () => {
    expect(can(STUDENT, 'trainer:practice')).toBe(true);
    expect(can(STUDENT, 'report:view')).toBe(false);
    expect(can(STUDENT, 'test:conduct', { classId: '3b' })).toBe(false);
  });

  it('классный руководитель — только свои классы', () => {
    expect(can(teacher, 'report:view', { classId: '3b' })).toBe(true);
    expect(can(teacher, 'report:view', { classId: '4a' })).toBe(false);
    expect(can(teacher, 'user:manage')).toBe(false);
  });

  it('завуч — все классы', () => {
    expect(can(head, 'report:view', { classId: '4a' })).toBe(true);
    expect(can(head, 'user:manage')).toBe(false);
  });

  it('администратору разрешено всё', () => {
    for (const permission of Object.keys(PERMISSIONS))
      expect(can({ role: 'admin' }, permission)).toBe(true);
  });

  it('без пользователя или с неизвестной ролью — нельзя', () => {
    expect(can(null, 'trainer:practice')).toBe(false);
    expect(can({ role: 'hacker' }, 'trainer:practice')).toBe(false);
  });

  it('в таблице ролей только известные права', () => {
    for (const rights of Object.values(ROLE_PERMISSIONS)) {
      for (const [permission, scope] of Object.entries(rights)) {
        expect(PERMISSIONS).toHaveProperty(permission);
        expect(['own', 'all']).toContain(scope);
      }
    }
  });

  it('названия ролей', () => {
    expect(roleTitle('headTeacher')).toBe('Завуч');
    expect(roleTitle('???')).toBe('Гость');
  });
});

describe('вход учителя по PIN', () => {
  const makeAuth = () => createLocalAuth({ local: memoryStorage(), session: memoryStorage() });

  it('PIN — от 4 до 8 цифр', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('12345678')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
  });

  it('PIN не хранится в открытом виде', async () => {
    const local = memoryStorage();
    const auth = createLocalAuth({ local, session: memoryStorage() });
    await auth.setup({ pin: '2580', name: 'Айгуль', role: 'teacher' });
    const saved = local.getItem('platform:teacher-pin');
    expect(saved).not.toContain('2580');
    expect(JSON.parse(saved).hash).toBe(await hashPin('2580', JSON.parse(saved).salt));
  });

  it('по умолчанию — ученик; после входа — учитель; после выхода — снова ученик', async () => {
    const auth = makeAuth();
    expect(await auth.currentUser()).toEqual(STUDENT);
    await auth.setup({ pin: '2580', name: ' Айгуль ', role: 'headTeacher' });
    expect(await auth.currentUser()).toMatchObject({ name: 'Айгуль', role: 'headTeacher' });
    auth.signOut();
    expect((await auth.currentUser()).role).toBe('student');
    expect(await auth.signIn('0000')).toBeNull();
    expect((await auth.signIn('2580')).role).toBe('headTeacher');
  });

  it('нельзя задать роль ученика или админа через PIN', async () => {
    await expect(makeAuth().setup({ pin: '2580', name: 'X', role: 'admin' })).rejects.toThrow();
  });

  it('сброс PIN требует старый PIN', async () => {
    const auth = makeAuth();
    await auth.setup({ pin: '2580', name: 'Айгуль', role: 'teacher' });
    expect(await auth.reset('1111')).toBe(false);
    expect(auth.hasPin()).toBe(true);
    expect(await auth.reset('2580')).toBe(true);
    expect(auth.hasPin()).toBe(false);
  });
});

describe('backend проверяет права', () => {
  const fakeAuth = (user) => ({ currentUser: async () => user });
  const setup = async (user) => {
    const store = createLocalStore(memoryStorage());
    await store.classes.save({ id: '3b', name: '3 «Б»', pupils: [] });
    await store.classes.save({ id: '4a', name: '4 «А»', pupils: [] });
    await store.tests.save({ id: 't1', classId: '3b', results: {} });
    await store.tests.save({ id: 't2', classId: '4a', results: {} });
    return createBackend({ auth: fakeAuth(user), store });
  };

  it('ученику отчёты недоступны', async () => {
    const backend = await setup(STUDENT);
    await expect(backend.tests.list()).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(backend.tests.get('t1')).rejects.toBeInstanceOf(AccessDeniedError);
  });

  it('учитель видит только свои классы и тесты', async () => {
    const backend = await setup(teacher);
    expect((await backend.classes.list()).map((c) => c.id)).toEqual(['3b']);
    expect((await backend.tests.list()).map((t) => t.id)).toEqual(['t1']);
    await expect(backend.tests.get('t2')).rejects.toBeInstanceOf(AccessDeniedError);
  });

  it('завуч видит все классы', async () => {
    const backend = await setup({ ...head, name: 'Завуч' });
    expect(await backend.classes.list()).toHaveLength(2);
    const saved = await backend.tests.save({ classId: '4a', results: {} });
    expect(saved.createdBy).toBe('Завуч');
    expect(saved.id).toBeTruthy();
  });

  it('учитель удаляет тест своего класса, но не чужого', async () => {
    const backend = await setup(teacher);
    await expect(backend.tests.remove('t2')).rejects.toBeInstanceOf(AccessDeniedError);
    await backend.tests.remove('t1');
    expect(await backend.tests.list()).toEqual([]);
  });

  it('ученик не может удалить тест', async () => {
    const backend = await setup(STUDENT);
    await expect(backend.tests.remove('t1')).rejects.toBeInstanceOf(AccessDeniedError);
  });
});
