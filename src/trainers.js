// Список всех тренажёров платформы.
// Главная страница показывает карточки именно в этом порядке.
//
// Чтобы добавить новый тренажёр:
//   1. Скопируй папку trainers/_template в trainers/<id-тренажёра>
//   2. Добавь сюда объект с тем же id
//
// Поля:
//   id          — имя папки в trainers/ (латиница, через дефис: "spelling-bee")
//   title       — название на карточке
//   description — одно-два предложения: чему учит тренажёр
//   icon        — эмодзи для карточки
//   number      — порядковый номер на карточке: «Тренажёр №02»
//   tag         — (необязательно) короткая метка над названием
//   start       — (необязательно) главная кнопка карточки: { text, query }
//                 query добавляется к адресу тренажёра, например '?mode=daily'
//   secondary   — (необязательно) вторая кнопка в карточке «Продолжить»: { text, query }
//   facts       — (необязательно) цифры на карточке: [{ value, label }]
//   planet      — цвет планеты на звёздной карте каталога: amber, violet, cyan, rose, green
//   subject     — раздел каталога: id из списка subjects ниже ("english", "math")
//   levels      — (необязательно) уровни с полосой прогресса на главной:
//                 [{ id, title, total }]; id и total совпадают с уровнями тренажёра
//                 (tests/trainers.test.js проверяет это для Spelling Bee)
// Разделы каталога на главной — в этом порядке. На звёздной карте каждый раздел — своя
// звёздная система, star — цвет её звезды (bronze, blue).
export const subjects = [
  { id: 'english', title: 'Английский язык', star: 'bronze' },
  { id: 'math', title: 'Математика', star: 'blue' },
];

export const trainers = [
  {
    id: 'spelling-bee',
    subject: 'english',
    planet: 'amber',
    number: '01',
    title: 'Spelling Bee',
    description: 'Слова олимпиады 2026–27: слушай, пиши, выступай перед жюри.',
    icon: '🐝',
    tag: 'Британское произношение',
    start: { text: 'Начать тренировку' },
    secondary: { text: 'Режим олимпиады', query: '?mode=olympiad' },
    facts: [
      { value: '1 967', label: 'слов' },
      { value: '4', label: 'уровня' },
      { value: '3', label: 'режима' },
    ],
    levels: [
      { id: 'kids', title: 'Kids', total: 537 },
      { id: 'junior', title: 'Junior', total: 689 },
      { id: 'senior', title: 'Senior', total: 965 },
      { id: 'champion', title: 'Champion', total: 278 },
    ],
  },
  {
    id: 'multiplication',
    subject: 'math',
    planet: 'violet',
    number: '02',
    title: 'Звёздная таблица',
    description: 'Таблица умножения: 3 минуты в день, и звёзды загораются одна за другой.',
    icon: '✦',
    tag: 'Математика',
    start: { text: 'Тренировка дня', query: '?mode=daily' },
  },
  {
    id: 'anzan',
    subject: 'math',
    planet: 'cyan',
    number: '03',
    title: 'Анзан',
    description: 'Числа вспыхивают одно за другим: считай в уме. Есть режим класса для проектора.',
    icon: '⚡',
    tag: 'Ментальная арифметика',
    start: { text: 'Начать' },
  },
];
