// Главная страница: приветствие, карточка тренажёра, цель дня, серия и статистика.
// Все цифры берутся из прогресса ученика в этом браузере (src/shared/progress.js).
import './shared/space.js';
import { trainers } from './trainers.js';
import {
  DAILY_GOAL,
  loadProgress,
  streak,
  week,
  levelPercent,
  wordsToday,
  weekAccuracy,
  learnedTotal,
} from './shared/progress.js';

const progress = loadProgress();
const $ = (selector) => document.querySelector(selector);

/** Создаёт элемент с классом и текстом. */
function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Слово в нужной форме: plural(5, ['день', 'дня', 'дней']) → «дней». */
function plural(n, [one, few, many]) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return one;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}

// Цель дня общая для всех тренажёров: считаем ответы — слова, примеры и т. д.
const words = (n) => `${n} ${plural(n, ['задание', 'задания', 'заданий'])}`;
const started = progress.days.length > 0;

// ---------- Приветствие и цель дня ----------
const today = wordsToday(progress);
const left = Math.max(0, DAILY_GOAL - today);
$('#hello-title').textContent = started ? 'Привет! Продолжим?' : 'Привет! Начнём?';
$('#hello-text').textContent =
  left > 0
    ? `Цель на сегодня — ${words(DAILY_GOAL)}. Осталось ${left}.`
    : 'Цель на сегодня выполнена. Так держать!';

const ring = $('#goal-fill');
const circumference = 2 * Math.PI * 42;
const share = Math.min(1, today / DAILY_GOAL);
ring.style.strokeDasharray = `${circumference * share} ${circumference}`;
if (share === 0) ring.style.display = 'none';
$('#goal-value').textContent = `${Math.min(today, DAILY_GOAL)}/${DAILY_GOAL}`;
$('#goal-text').textContent =
  left > 0 ? `Ещё ${words(left)} — и цель выполнена` : 'Цель выполнена — можно отдыхать';

// ---------- Серия дней ----------
const days = streak(progress);
$('#streak-pill').textContent = String(days);
$('#streak-count').textContent = String(days);
$('#streak-unit').textContent = `${plural(days, ['день', 'дня', 'дней'])} подряд`;
const todayDone = week(progress).some((day) => day.today && day.done);
$('#streak-note').textContent =
  days === 0
    ? 'Позанимайся сегодня — начнётся серия'
    : todayDone
      ? 'Не прерывай серию — зайди завтра'
      : 'Позанимайся сегодня, чтобы серия продолжилась';

const checkIcon = () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#check');
  svg.append(use);
  return svg;
};

for (const day of week(progress)) {
  const item = el('li', 'streak__day', day.label);
  const mark = el('span', 'streak__mark');
  if (day.done) {
    item.classList.add('is-done');
    mark.append(checkIcon());
  }
  mark.setAttribute('aria-label', day.done ? 'занимался' : 'не занимался');
  item.append(mark);
  if (day.today) item.setAttribute('aria-current', 'date');
  $('#streak-week').append(item);
}

// ---------- Главный тренажёр (первый в списке) ----------
const [main, ...others] = trainers;

/** «Тренажёр №02 · Математика» */
function tagText(trainer) {
  const number = trainer.number ? ` №${trainer.number}` : '';
  return `Тренажёр${number}${trainer.tag ? ` · ${trainer.tag}` : ''}`;
}
const link = `./trainers/${main.id}/`;
$('#hero-tag').textContent = tagText(main);
$('#hero-title').textContent = main.title;
$('#hero-text').textContent = main.description;
const start = $('#hero-start');
start.href = link;
start.textContent = started ? 'Продолжить ' : 'Начать тренировку ';
start.append(el('span', 'arrow', '→'));
$('#hero-olympiad').href = `${link}?mode=olympiad`;

for (const level of main.levels ?? []) {
  const learned = progress.levels[level.id]?.learned.length ?? 0;
  const chip = el('li', `level-chip level-chip--${level.id}`);
  if (learned > 0) chip.classList.add('is-started');
  chip.append(el('b', '', level.title), el('span', '', `${learned} / ${level.total}`));
  const bar = el('span', 'level-chip__bar');
  const fill = el('i');
  fill.style.width = `${levelPercent(progress, level.id)}%`;
  bar.append(fill);
  chip.append(bar);
  $('#hero-levels').append(chip);
}

// ---------- Статистика ----------
$('#stat-learned').textContent = String(learnedTotal(progress));
const accuracy = weekAccuracy(progress);
$('#stat-accuracy').textContent = accuracy === null ? '—' : `${accuracy}%`;

// ---------- Остальные тренажёры (их добавляют ученики) ----------
// Маленькая картинка прогресса справа на карточке. Ключ — id тренажёра.
// Файл загружается отдельно, чтобы главная не ждала код всех тренажёров.
const previews = {
  multiplication: () => import('../trainers/multiplication/preview.js'),
};

for (const trainer of others) {
  const link = `./trainers/${trainer.id}/`;
  const card = el('article', 'card hero trainer-card');
  const body = el('div', 'trainer-card__body');
  body.append(
    el('span', 'tag', tagText(trainer)),
    el('h2', 'hero__title', trainer.title),
    el('p', 'hero__text', trainer.description),
  );
  const note = el('p', 'trainer-card__note muted');
  const button = el(
    'a',
    'button button--primary button--large',
    `${trainer.start?.text ?? 'Открыть'} `,
  );
  button.href = link + (trainer.start?.query ?? '');
  button.append(el('span', 'arrow', '→'));
  body.append(note, button);
  card.append(body);
  $('#more-trainers').append(card);

  previews[trainer.id]?.().then(({ homePreview }) => {
    const preview = homePreview();
    note.textContent = preview.note;
    const map = el('div', 'mini-map');
    map.setAttribute('aria-hidden', 'true');
    for (const level of preview.cells) map.append(el('i', `s${level}`));
    card.append(map);
  });
}
