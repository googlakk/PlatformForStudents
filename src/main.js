// Главная страница: серия занятий, карточки тренажёров и прогресс ученика.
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

/** «1 день», «3 дня», «5 дней». */
function daysWord(n) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return 'день подряд';
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'дня подряд';
  return 'дней подряд';
}

// ---------- Серия занятий ----------
const days = streak(progress);
document.querySelector('#streak-count').textContent = String(days);
document.querySelector('#streak-unit').textContent = daysWord(days);
const weekList = document.querySelector('#streak-week');
for (const day of week(progress)) {
  const item = el('li', 'streak__day', day.label);
  if (day.done) item.classList.add('is-done');
  if (day.today) item.setAttribute('aria-current', 'date');
  item.title = day.done ? 'Занимался' : 'Не занимался';
  weekList.append(item);
}

// ---------- Карточки тренажёров ----------
trainers.forEach((trainer, index) => {
  const card = el('a', index === 0 ? 'trainer trainer--featured' : 'trainer');
  card.href = `./trainers/${trainer.id}/`;

  if (index === 0) {
    card.insertAdjacentHTML(
      'beforeend',
      `<svg class="trainer__comb" viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="6"><path d="M60 20l30 17v35l-30 17-30-17V37z"/><path d="M120 20l30 17v35l-30 17-30-17V37z"/><path d="M90 72l30 17v35l-30 17-30-17V89z"/><path d="M150 72l30 17v35l-30 17-30-17V89z"/><path d="M120 124l30 17v35l-30 17-30-17v-35z"/></g></svg>`,
    );
  }
  card.append(el('span', 'trainer__tag', trainer.tag ?? trainer.icon));
  card.append(el('h3', 'trainer__title', trainer.title));
  card.append(el('p', 'trainer__text', trainer.description));
  if (trainer.facts) {
    const facts = el('dl', 'trainer__facts');
    for (const fact of trainer.facts) {
      const item = el('div');
      item.append(el('dt', '', fact.label), el('dd', '', fact.value));
      facts.append(item);
    }
    card.append(facts);
  }
  card.append(el('span', 'button button--dark trainer__go', 'Начать →'));
  list.append(card);
});

// ---------- Мой прогресс ----------
const progressCard = el('section', 'card progress-card');
progressCard.id = 'progress';
progressCard.append(el('h3', 'progress-card__title', 'Мой прогресс'));
const levelIds = Object.keys(progress.levels);
if (levelIds.length === 0) {
  progressCard.append(
    el('p', 'muted', 'Здесь появится, сколько слов каждого уровня ты уже написал без ошибок.'),
  );
} else {
  for (const id of levelIds) {
    const percent = levelPercent(progress, id);
    const row = el('div', `level-row level-row--${id}`);
    const track = el('span', 'level-row__track');
    const fill = el('span', 'level-row__fill');
    fill.style.width = `${percent}%`;
    track.append(fill);
    row.append(
      el('i', 'level-row__dot'),
      el('span', 'level-row__name', progress.levels[id].title),
      track,
      el('em', 'level-row__value', `${percent}%`),
    );
    progressCard.append(row);
  }
}
progressCard.append(el('p', 'muted small', 'Прогресс хранится только в этом браузере.'));
list.append(progressCard);

// ---------- Скоро ----------
const soon = el('section', 'trainer trainer--soon');
soon.append(
  el('span', 'trainer__icon', '✦'),
  el('h3', 'trainer__title', 'Скоро новые тренажёры'),
  el('p', 'trainer__text', 'Их делают ученики школы. Следи за обновлениями.'),
);
list.append(soon);
