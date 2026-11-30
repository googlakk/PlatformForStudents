// Главная страница: журнал занятий, карточки тренажёров и прогресс ученика.
import { trainers } from './trainers.js';
import { loadProgress, streak, week, levelPercent } from './shared/progress.js';

const progress = loadProgress();
const list = document.querySelector('#trainer-list');

/** Создаёт элемент с классом и текстом. */
function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** «1 день», «3 дня», «5 дней» подряд. */
function daysWord(n) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return 'день подряд';
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'дня подряд';
  return 'дней подряд';
}

// ---------- Журнал занятий ----------
const days = streak(progress);
document.querySelector('#streak-count').textContent = String(days);
document.querySelector('#streak-unit').textContent = daysWord(days);
const weekList = document.querySelector('#streak-week');
for (const day of week(progress)) {
  const item = el('li', 'register__day');
  item.append(el('span', 'register__label', day.label));
  const mark = el('span', 'register__mark', day.done ? '✓' : '');
  mark.setAttribute('aria-label', day.done ? 'занимался' : 'не занимался');
  item.append(mark);
  if (day.today) item.setAttribute('aria-current', 'date');
  weekList.append(item);
}

// ---------- Карточки тренажёров ----------
const number = (n) => `№ ${String(n).padStart(2, '0')}`;

trainers.forEach((trainer, index) => {
  const card = el('a', 'volume');
  card.href = `./trainers/${trainer.id}/`;
  const frame = el('div', 'volume__frame');
  frame.append(el('span', 'volume__number', number(index + 1)));
  if (trainer.tag) frame.append(el('span', 'volume__tag', trainer.tag));
  frame.append(el('h3', 'volume__title', trainer.title));
  frame.append(el('p', 'volume__text', trainer.description));
  if (trainer.facts) {
    const facts = el('dl', 'volume__facts');
    for (const fact of trainer.facts) {
      const item = el('div');
      item.append(el('dd', '', fact.value), el('dt', '', fact.label));
      facts.append(item);
    }
    frame.append(facts);
  }
  const go = el('span', 'volume__go', 'Открыть тренажёр ');
  go.append(el('span', 'arrow', '→'));
  frame.append(go);
  card.append(frame);
  list.append(card);
});

// ---------- Мой прогресс ----------
const ledger = el('section', 'ledger');
ledger.id = 'progress';
ledger.append(el('h3', 'ledger__title', 'Мой прогресс'));
ledger.append(el('p', 'ledger__caption', 'Слова, написанные без ошибки'));
const levelIds = Object.keys(progress.levels);
if (levelIds.length === 0) {
  ledger.append(
    el(
      'p',
      'ledger__empty',
      'Пока пусто. Пройди первую тренировку — здесь появится, сколько слов каждого уровня ты уже знаешь.',
    ),
  );
} else {
  const table = el('ul', 'ledger__rows');
  for (const id of levelIds) {
    const entry = progress.levels[id];
    const percent = levelPercent(progress, id);
    const row = el('li', `ledger__row level-${id}`);
    const head = el('div', 'ledger__head');
    head.append(
      el('span', 'ledger__name', entry.title),
      el('span', 'ledger__value', `${entry.learned.length} / ${entry.total}`),
    );
    const track = el('span', 'ledger__track');
    const fill = el('span', 'ledger__fill');
    fill.style.width = `${percent}%`;
    track.append(fill);
    row.append(head, track);
    table.append(row);
  }
  ledger.append(table);
}
list.append(ledger);

// ---------- Скоро ----------
const soon = el('section', 'volume volume--soon');
const soonFrame = el('div', 'volume__frame');
soonFrame.append(
  el('span', 'volume__number', number(trainers.length + 1)),
  el('h3', 'volume__title', 'Следующий тренажёр'),
  el('p', 'volume__text', 'Новые тренажёры делают ученики школы. Здесь появится следующий.'),
);
soon.append(soonFrame);
list.append(soon);
