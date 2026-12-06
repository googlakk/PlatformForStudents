// Главная страница: приветствие, «Продолжить», цель дня, серия, каталог тренажёров по разделам.
// Все цифры берутся из прогресса ученика в этом браузере (src/shared/progress.js).
import './shared/space.js';
import './shared/look.js';
import { trainers as trainerList, subjects } from './trainers.js';
import {
  DAILY_GOAL,
  loadProgress,
  streak,
  week,
  studiedOn,
  levelPercent,
  wordsToday,
  weekAccuracy,
  learnedTotal,
} from './shared/progress.js';
import { lastTrainer } from './shared/recent.ts';
import { groupBySubject, pickContinue, tagText, type Trainer } from './catalog.ts';
import { enableWarp } from './warp.ts';

interface CatalogTrainer extends Trainer {
  secondary?: { text: string; query?: string };
  levels?: { id: string; title: string; total: number }[];
}

interface Preview {
  note: string;
  percent: number | null;
}

const trainers = trainerList as CatalogTrainer[];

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

const checkIcon = (): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#check');
  svg.append(use);
  return svg;
};

// ---------- Прогресс тренажёров для карточек ----------
// Файл preview каждого тренажёра загружается отдельно, чтобы главная не ждала код всех тренажёров.
// Чтобы у нового тренажёра на карточке появился прогресс, добавь сюда строку и файл preview.
const previews: Record<string, () => Promise<{ homePreview: () => Preview }>> = {
  'spelling-bee': () => import('../trainers/spelling-bee/preview.js'),
  multiplication: () => import('../trainers/multiplication/preview.js'),
  anzan: () => import('../trainers/anzan/preview.ts'),
  'tak-tabysh': () => import('../trainers/tak-tabysh/preview.js'),
};

function loadPreview(id: string): Promise<Preview | null> {
  const load = previews[id];
  if (!load) return Promise.resolve(null);
  return load()
    .then(({ homePreview }) => homePreview())
    .catch(() => null); // прогресс — украшение: если не загрузился, карточка всё равно работает
}

const linkTo = (trainer: CatalogTrainer, query = '') => `./trainers/${trainer.id}/${query}`;

type Progress = ReturnType<typeof loadProgress>;

// ---------- Приветствие и цель дня ----------
function renderGoal(progress: Progress, now: Date, started: boolean): void {
  const today = wordsToday(progress, now);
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
    ring.style.display = share === 0 ? 'none' : '';
  }
  const goalValue = document.querySelector('#goal-value');
  if (goalValue) goalValue.textContent = `${Math.min(today, DAILY_GOAL)}/${DAILY_GOAL}`;
  $('#goal-text').textContent =
    left > 0 ? `Ещё ${tasks(left)} — и цель выполнена` : 'Цель выполнена — можно отдыхать';
}

// ---------- Серия дней ----------
function renderStreak(progress: Progress, now: Date): void {
  const days = streak(progress, now);
  const todayDone = studiedOn(progress, now);
  const atRisk = days > 0 && !todayDone;
  $('#streak-pill').textContent = String(days);
  $('#streak-count').textContent = String(days);
  $('#streak-unit').textContent = `${plural(days, ['день', 'дня', 'дней'])} подряд`;
  $('#streak-note').textContent =
    days === 0
      ? 'Выполни хотя бы одно задание — начнётся серия'
      : todayDone
        ? 'Сегодня засчитано. Не прерывай серию — зайди завтра'
        : 'Серия прервётся в полночь. Выполни хотя бы одно задание сегодня';
  $('#streak').classList.toggle('is-risk', atRisk);
  const link = $('#streak-link');
  link.classList.toggle('is-risk', atRisk);
  link.title = atRisk ? `Серия ${days} — сегодня ещё не занимался` : 'Дней подряд с занятиями';

  const weekList = $('#streak-week');
  weekList.replaceChildren();
  for (const day of week(progress, now)) {
    const item = el('li', 'streak__day', day.label);
    const mark = el('span', 'streak__mark');
    if (day.done) {
      item.classList.add('is-done');
      mark.append(checkIcon());
    }
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', day.done ? 'занимался' : 'не занимался');
    item.append(mark);
    if (day.today) item.setAttribute('aria-current', 'date');
    weekList.append(item);
  }
}

// ---------- «Продолжить»: последний открытый тренажёр ----------
function renderHero(progress: Progress, current: CatalogTrainer, returning: boolean): void {
  $('#hero-kicker').textContent = returning ? 'Продолжить' : 'Начни отсюда';
  $('#hero-tag').textContent = tagText(current);
  $('#hero-title').textContent = current.title;
  $('#hero-text').textContent = current.description;

  const start = $<HTMLAnchorElement>('#hero-start');
  start.href = linkTo(current, current.start?.query);
  start.textContent = `${returning ? 'Продолжить' : (current.start?.text ?? 'Открыть')} `;
  start.append(el('span', 'arrow', '→'));

  const secondary = $<HTMLAnchorElement>('#hero-secondary');
  secondary.hidden = !current.secondary;
  if (current.secondary) {
    secondary.href = linkTo(current, current.secondary.query);
    secondary.textContent = current.secondary.text;
  }

  const chips = $('#hero-levels');
  chips.replaceChildren();
  $('#hero-progress').hidden = true;
  if (current.levels?.length) {
    chips.hidden = false;
    for (const level of current.levels) {
      const learned = progress.levels[level.id]?.learned?.length ?? 0;
      const chip = el('li', `level-chip level-chip--${level.id}`);
      if (learned > 0) chip.classList.add('is-started');
      chip.append(el('b', '', level.title), el('span', '', `${learned} / ${level.total}`));
      const bar = el('span', 'level-chip__bar');
      const fill = el('i');
      fill.style.width = `${levelPercent(progress, level.id)}%`;
      bar.append(fill);
      chip.append(bar);
      chips.append(chip);
    }
  } else {
    chips.hidden = true;
    loadPreview(current.id).then((preview) => {
      if (!preview) return;
      $('#hero-progress').hidden = false;
      $('#hero-progress-note').textContent = preview.note;
      $('#hero-progress-fill').style.width = `${preview.percent ?? 0}%`;
    });
  }
}

// ---------- Каталог по разделам ----------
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
function planet(trainer: CatalogTrainer, here: boolean): HTMLElement {
  const link = el('a', `planet-link planet--${trainer.planet ?? 'amber'}`);
  link.href = linkTo(trainer, trainer.start?.query);
  if (here) link.classList.add('is-current');

  const body = el('span', 'planet');
  const orbit = progressOrbit();
  const sphere = el('span', 'planet__sphere');
  sphere.append(el('span', 'planet__icon', trainer.icon));
  body.append(orbit.svg, sphere);
  if (here) body.append(el('span', 'planet__here', 'ты здесь'));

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

function renderCatalog(current: CatalogTrainer, returning: boolean): void {
  $('#catalog-count').textContent =
    `${trainers.length} ${plural(trainers.length, ['тренажёр', 'тренажёра', 'тренажёров'])}. Круг вокруг планеты — твой прогресс.`;
  const catalog = $('#catalog');
  catalog.replaceChildren();
  for (const section of groupBySubject(trainers, subjects)) {
    const block = el('section', 'subject');
    const count = section.trainers.length;
    const head = el('header', 'subject__head');
    head.append(
      el('h3', 'subject__title', section.subject.title),
      el(
        'span',
        'subject__count',
        `${count} ${plural(count, ['тренажёр', 'тренажёра', 'тренажёров'])}`,
      ),
    );
    const row = el('div', 'subject__row');
    row.append(
      ...section.trainers.map((t) => planet(t, returning && t.id === current.id)),
      futurePlanet(),
    );
    block.append(head, row);
    catalog.append(block);
  }
  enableWarp(catalog);
}

/**
 * Рисует всю страницу заново из сохранённого прогресса.
 * Вызывается при открытии, при возврате на вкладку и при возврате кнопкой «Назад»:
 * иначе после тренировки главная показывала бы старые цифры.
 */
function render(): void {
  const progress = loadProgress();
  const now = new Date();
  const started = progress.days.length > 0 || Object.keys(progress.answers).length > 0;
  const lastId = lastTrainer();
  const current = pickContinue(trainers, lastId);
  const returning = started && current.id === lastId;

  renderGoal(progress, now, started);
  renderStreak(progress, now);
  renderHero(progress, current, returning);
  renderCatalog(current, returning);

  // ---------- Статистика ----------
  $('#stat-learned').textContent = String(learnedTotal(progress));
  const accuracy = weekAccuracy(progress, now);
  $('#stat-accuracy').textContent = accuracy === null ? '—' : `${accuracy}%`;
}

// ---------- Меню: какой раздел сейчас на экране ----------
function watchSections(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-nav]')];
  const sections = links.map((a) => document.getElementById(a.dataset.nav ?? ''));
  const setCurrent = (name: string | undefined) => {
    for (const a of links) {
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  // Нажали на пункт меню — подсвечиваем его сразу и не даём прокрутке «перебить» выбор:
  // у короткой страницы низ достигается раньше, чем верх выбранного раздела дойдёт до линии.
  let lockedUntil = 0;
  const update = () => {
    if (performance.now() < lockedUntil) return;
    // Текущий раздел — последний, чей верх уже поднялся выше трети экрана.
    // В самом низу страницы подсвечиваем последний раздел, даже если он короткий.
    const line = window.innerHeight / 3;
    const atBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let current = links[0]?.dataset.nav;
    sections.forEach((section, i) => {
      if (section && section.getBoundingClientRect().top <= line) current = links[i]?.dataset.nav;
    });
    if (atBottom) current = links.at(-1)?.dataset.nav;
    setCurrent(current);
  };
  for (const a of links) {
    a.addEventListener('click', () => {
      lockedUntil = performance.now() + 900;
      setCurrent(a.dataset.nav);
    });
  }
  let waiting = false;
  window.addEventListener(
    'scroll',
    () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        update();
      });
    },
    { passive: true },
  );
  window.addEventListener('resize', update);
  window.addEventListener('scrollend', () => {
    lockedUntil = 0;
  });
  update();
}

render();
watchSections();

// Вернулись на страницу (кнопка «Назад», другая вкладка, после полуночи) — обновляем цифры.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) render();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render();
});
window.addEventListener('storage', render);
