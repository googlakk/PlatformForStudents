// Роли и права доступа (RBAC — Role-Based Access Control, «доступ по ролям»).
//
// Идея простая: код страниц НЕ проверяет роль напрямую («если завуч, то...»).
// Он спрашивает разрешение на действие: can(user, 'report:view', { classId }).
// Какие действия разрешены какой роли, записано только здесь, в одном месте.
//
// Сейчас сервера нет, и пользователь берётся из src/shared/auth/session.js
// (ученик по умолчанию, учитель — после ввода PIN на этом устройстве).
// Когда появится сервер, он будет отдавать того же пользователя
// { id, name, role, classIds } — и этот файл менять не придётся.
// Подробнее: docs/rbac.md

/** Роли платформы. Ключ — то, что хранится в данных; title — что видит человек. */
export const ROLES = {
  student: { title: 'Ученик' },
  teacher: { title: 'Классный руководитель' },
  headTeacher: { title: 'Завуч' },
  admin: { title: 'Администратор' },
};

/**
 * Все действия, на которые нужны права.
 * Формат имени: «что:сделать». Новое действие сначала добавь сюда.
 */
export const PERMISSIONS = {
  'trainer:practice': 'Заниматься на тренажёрах',
  'test:take': 'Проходить тест учителя',
  'test:conduct': 'Проводить тестирование класса',
  'report:view': 'Смотреть отчёты класса',
  'report:export': 'Скачивать отчёты (Excel, PDF)',
  'class:manage': 'Создавать классы и списки учеников',
  'user:manage': 'Управлять пользователями и ролями',
};

/**
 * Какие действия разрешены каждой роли.
 * scope: 'own' — только в своих классах (user.classIds), 'all' — во всех.
 */
export const ROLE_PERMISSIONS = {
  student: {
    'trainer:practice': 'all',
    'test:take': 'all',
  },
  teacher: {
    'trainer:practice': 'all',
    'test:conduct': 'own',
    'report:view': 'own',
    'report:export': 'own',
    'class:manage': 'own',
  },
  headTeacher: {
    'trainer:practice': 'all',
    'test:conduct': 'all',
    'report:view': 'all',
    'report:export': 'all',
    'class:manage': 'all',
  },
  admin: Object.fromEntries(Object.keys(PERMISSIONS).map((permission) => [permission, 'all'])),
};

/**
 * Можно ли пользователю выполнить действие.
 *
 *   can(user, 'report:view')                    — вообще есть такое право?
 *   can(user, 'report:view', { classId: '3b' }) — есть право именно для класса 3b?
 *
 * user — { role, classIds? }. Если пользователя нет или роль неизвестна — нельзя.
 */
export function can(user, permission, resource = {}) {
  if (!user) return false;
  const scope = ROLE_PERMISSIONS[user.role]?.[permission];
  if (!scope) return false;
  if (scope === 'all' || resource.classId === undefined) return true;
  return (user.classIds ?? []).includes(resource.classId);
}

/** Название роли для экрана: roleTitle('headTeacher') → «Завуч». */
export function roleTitle(role) {
  return ROLES[role]?.title ?? 'Гость';
}
