// Переключатель вида оформления: кнопка «Вид» в шапке.
// Сам вид задаёт атрибут data-look на <html> (стили — src/shared/looks.css).
// Выбор запоминается в браузере; ранний скрипт в <head> каждой страницы ставит его
// до отрисовки, чтобы страница не мигала тёмной темой.

const KEY = 'platform:look';

/** Виды оформления. id '' — тёмный «Космос» по умолчанию. */
export const looks = [
  { id: '', name: 'Космос', note: 'Тёмная тема со звёздами' },
  { id: 'vitrina', name: 'Витрина', note: 'Серая страница, белые листы, мягкий синий' },
  { id: 'tetrad', name: 'Тетрадь', note: 'Бумага, тонкие линии, тренажёры списком' },
];

/** Выбранный вид или '' (Космос). */
export function savedLook(storage = globalThis.localStorage) {
  try {
    const id = storage.getItem(KEY);
    return looks.some((l) => l.id === id) ? id : '';
  } catch {
    return '';
  }
}

function applyLook(id) {
  if (id) document.documentElement.dataset.look = id;
  else delete document.documentElement.dataset.look;
  const color = getComputedStyle(document.body).backgroundColor;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

function buildMenu() {
  const host = document.querySelector('.masthead__inner');
  if (!host) return;
  const menu = document.createElement('details');
  menu.className = 'look-menu';
  const summary = document.createElement('summary');
  summary.textContent = 'Вид';
  summary.setAttribute('aria-label', 'Вид оформления');
  const panel = document.createElement('div');
  panel.className = 'look-menu__panel';
  const current = savedLook();
  for (const look of looks) {
    const label = document.createElement('label');
    label.className = 'look-opt';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'look';
    input.value = look.id;
    input.checked = look.id === current;
    const name = document.createElement('b');
    name.textContent = look.name;
    const note = document.createElement('span');
    note.textContent = look.note;
    label.append(input, name, note);
    panel.append(label);
  }
  panel.addEventListener('change', (event) => {
    const id = event.target.value;
    applyLook(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // Хранилище недоступно (приватный режим) — вид действует до закрытия страницы.
    }
    menu.open = false;
  });
  // Клик мимо меню и Esc закрывают его.
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      menu.open = false;
      summary.focus();
    }
  });
  menu.append(summary, panel);
  host.append(menu);
}

buildMenu();
