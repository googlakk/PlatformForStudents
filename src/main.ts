// Главная страница: приветствие, «Продолжить», цель дня, серия, каталог тренажёров по разделам.
// Все цифры берутся из прогресса ученика в этом браузере (src/shared/progress.js).
import './shared/space.js';
import { trainers as trainerList, subjects } from './trainers.js';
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
import { lastTrainer } from './shared/recent.ts';
import { groupBySubject, pickContinue, tagText, type Trainer } from './catalog.ts';
import { mountSystem } from './solar.ts';

interface CatalogTrainer extends Trainer {
  secondary?: { text: string; query?: string };
  levels?: { id: string; title: string; total: number }[];
}

interface Preview {
  note: string;
  percent: number | null;
}

const trainers = trainerList as CatalogTrainer[];
const progress = loadProgress();

function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`На странице нет элемента ${selector}`);
  return element;
}

/** Создаёт элемент с классом и текстом. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Слово в нужной форме: plural(5, ['день', 'дня', 'дней']) → «дней». */
function plural(n: number, [one, few, many]: [string, string, string]): string {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return one;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}

// Цель дня общая для всех тренажёров: считаем ответы — слова, примеры и т. д.
const tasks = (n: number) => `${n} ${plural(n, ['задание', 'задания', 'заданий'])}`;
const started = progress.days.length > 0;

// ---------- Приветствие и цель дня ----------
const today = wordsToday(progress);
const left = Math.max(0, DAILY_GOAL - today);
$('#hello-title').textContent = started ? 'Привет! Продолжим?' : 'Привет! Начнём?';
$('#hello-text').textContent =
  left > 0
    ? `Цель на сегодня — ${tasks(DAILY_GOAL)}. Осталось ${left}.`
    : 'Цель на сегодня выполнена. Так держать!';

const ring = document.querySelector<SVGCircleElement>('#goal-fill');
const circumference = 2 * Math.PI * 42;
const share = Math.min(1, today / DAILY_GOAL);
if (ring) {
  ring.style.strokeDasharray = `${circumference * share} ${circumference}`;
  if (share === 0) ring.style.display = 'none';
}
const goalValue = document.querySelector('#goal-value');
if (goalValue) goalValue.textContent = `${Math.min(today, DAILY_GOAL)}/${DAILY_GOAL}`;
$('#goal-text').textContent =
  left > 0 ? `Ещё ${tasks(left)} — и цель выполнена` : 'Цель выполнена — можно отдыхать';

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

const checkIcon = (): SVGSVGElement => {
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

// ---------- Прогресс тренажёров для карточек ----------
// Файл preview каждого тренажёра загружается отдельно, чтобы главная не ждала код всех тренажёров.
// Чтобы у нового тренажёра на карточке появился прогресс, добавь сюда строку и файл preview.
const previews: Record<string, () => Promise<{ homePreview: () => Preview }>> = {
  'spelling-bee': () => import('../trainers/spelling-bee/preview.js'),
  multiplication: () => import('../trainers/multiplication/preview.js'),
  anzan: () => import('../trainers/anzan/preview.ts'),
};

function loadPreview(id: string): Promise<Preview | null> {
  const load = previews[id];
  if (!load) return Promise.resolve(null);
  return load()
    .then(({ homePreview }) => homePreview())
    .catch(() => null); // прогресс — украшение: если не загрузился, карточка всё равно работает
}

const linkTo = (trainer: CatalogTrainer, query = '') => `./trainers/${trainer.id}/${query}`;

// ---------- «Продолжить»: последний открытый тренажёр ----------
const lastId = lastTrainer();
const current = pickContinue(trainers, lastId);
const returning = started && current.id === lastId;

$('#hero-kicker').textContent = returning ? 'Продолжить' : 'Начни отсюда';
$('#hero-tag').textContent = tagText(current);
$('#hero-title').textContent = current.title;
$('#hero-text').textContent = current.description;

const start = $<HTMLAnchorElement>('#hero-start');
start.href = linkTo(current, current.start?.query);
start.textContent = `${returning ? 'Продолжить' : (current.start?.text ?? 'Открыть')} `;
start.append(el('span', 'arrow', '→'));

if (current.secondary) {
  const secondary = $<HTMLAnchorElement>('#hero-secondary');
  secondary.href = linkTo(current, current.secondary.query);
  secondary.textContent = current.secondary.text;
  secondary.hidden = false;
}

if (current.levels?.length) {
  for (const level of current.levels) {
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
} else {
  $('#hero-levels').hidden = true;
  loadPreview(current.id).then((preview) => {
    if (!preview) return;
    $('#hero-progress').hidden = false;
    $('#hero-progress-note').textContent = preview.note;
    $('#hero-progress-fill').style.width = `${preview.percent ?? 0}%`;
  });
}

// ---------- Каталог по разделам ----------
const systemsCount = groupBySubject(trainers, subjects).length;
$('#catalog-count').textContent =
  `${trainers.length} ${plural(trainers.length, ['тренажёр', 'тренажёра', 'тренажёров'])} в ${systemsCount} ${plural(systemsCount, ['системе', 'системах', 'системах'])}. Круг вокруг планеты — твой прогресс.`;

const SVG = 'http://www.w3.org/2000/svg';
const ORBIT = 2 * Math.PI * 47; // длина круга прогресса вокруг планеты (r = 47 в viewBox 100)

/** Круг прогресса вокруг планеты: дорожка + бронзовая дуга. */
function progressOrbit(): { svg: SVGSVGElement; set: (percent: number) => void } {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'planet__orbit');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(SVG, 'circle');
  const arc = document.createElementNS(SVG, 'circle');
  for (const circle of [track, arc]) {
    circle.setAttribute('cx', '50');
    circle.setAttribute('cy', '50');
    circle.setAttribute('r', '47');
  }
  track.setAttribute('class', 'planet__track');
  arc.setAttribute('class', 'planet__arc');
  arc.style.strokeDasharray = `0 ${ORBIT}`;
  svg.append(track, arc);
  return {
    svg,
    set: (percent) => {
      // Даже маленький прогресс виден точкой, чтобы ученик заметил, что начал.
      const length = percent > 0 ? Math.max(3, (ORBIT * percent) / 100) : 0;
      arc.style.strokeDasharray = `${length} ${ORBIT}`;
    },
  };
}

/** Планета-тренажёр: шар с кругом прогресса, под ним номер, название и подпись. */
function planet(trainer: CatalogTrainer): HTMLElement {
  const link = el('a', `planet-link planet--${trainer.planet ?? 'amber'}`);
  link.href = linkTo(trainer, trainer.start?.query);
  if (returning && trainer.id === current.id) link.classList.add('is-current');

  const body = el('span', 'planet');
  const orbit = progressOrbit();
  const sphere = el('span', 'planet__sphere');
  sphere.append(el('span', 'planet__icon', trainer.icon));
  body.append(orbit.svg, sphere);
  if (returning && trainer.id === current.id) body.append(el('span', 'planet__here', 'ты здесь'));

  const note = el('span', 'planet__note', ' ');
  link.append(
    body,
    el('span', 'planet__number', trainer.number ? `Тренажёр №${trainer.number}` : 'Тренажёр'),
    el('b', 'planet__title', trainer.title),
    note,
  );
  link.title = trainer.description;

  loadPreview(trainer.id).then((preview) => {
    if (!preview) return;
    note.textContent = preview.note;
    if (preview.percent !== null) orbit.set(preview.percent);
  });
  return link;
}

/** Пустое место на орбите: сюда прилетит следующий тренажёр. */
function futurePlanet(): HTMLElement {
  const slot = el('div', 'planet-link planet-link--future');
  slot.setAttribute('aria-hidden', 'true');
  const body = el('span', 'planet');
  body.append(el('span', 'planet__sphere planet__sphere--ghost', '+'));
  slot.append(body, el('span', 'planet__number', 'Скоро'));
  slot.title = 'Новый тренажёр делают ученики школы';
  return slot;
}

for (const section of groupBySubject(trainers, subjects)) {
  const system = el('section', `system system--${section.subject.star ?? 'bronze'}`);
  const count = section.trainers.length;
  const head = el('header', 'system__head');
  head.append(
    el('h3', 'system__title', section.subject.title),
    el(
      'span',
      'system__count',
      `${count} ${plural(count, ['тренажёр', 'тренажёра', 'тренажёров'])}`,
    ),
  );
  const scene = el('div', 'scene');
  system.append(head, scene);
  $('#catalog').append(system);
  mountSystem(scene, [...section.trainers.map(planet), futurePlanet()]);
}

// ---------- Статистика ----------
$('#stat-learned').textContent = String(learnedTotal(progress));
const accuracy = weekAccuracy(progress);
$('#stat-accuracy').textContent = accuracy === null ? '—' : `${accuracy}%`;
