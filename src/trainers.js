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
//   tag         — (необязательно) короткая метка над названием
//   facts       — (необязательно) цифры на карточке: [{ value, label }]
//   modes       — (необязательно) кнопки на карточке в разделе «Тренажёры»:
//                 [{ label, mode, primary }]; mode попадает в ссылку как ?mode=...
//   levels      — (необязательно) уровни с полосой прогресса на главной:
//                 [{ id, title, total }]; id и total совпадают с уровнями тренажёра
//                 (tests/trainers.test.js проверяет это для Spelling Bee)
export const trainers = [
  {
    id: 'spelling-bee',
    title: 'Spelling Bee',
    description: 'Слова олимпиады 2026–27: слушай, пиши, выступай перед жюри.',
    icon: '🐝',
    tag: 'Американское произношение',
    facts: [
      { value: '1 967', label: 'слов' },
      { value: '4', label: 'уровня' },
      { value: '3', label: 'режима' },
    ],
    modes: [
      { label: 'Тренировка', mode: 'training', primary: true },
      { label: 'Олимпиада', mode: 'olympiad' },
      { label: 'Список слов', mode: 'list' },
    ],
    levels: [
      { id: 'kids', title: 'Kids', total: 537 },
      { id: 'junior', title: 'Junior', total: 689 },
      { id: 'senior', title: 'Senior', total: 965 },
      { id: 'champion', title: 'Champion', total: 278 },
    ],
  },
];
