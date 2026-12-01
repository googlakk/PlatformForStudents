// Главная страница: приветствие, карточка тренажёра, цель дня, серия и статистика.
// Все цифры берутся из прогресса ученика в этом браузере (src/shared/progress.js).
import './shared/space.js';
import './shared/look.js';
import { trainers } from './trainers.js';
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

const words = (n) => `${n} ${plural(n, ['слово', 'слова', 'слов'])}`;

const checkIcon = () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#check');
  svg.append(use);
  return svg;
};

/**
 * Рисует всю страницу заново из сохранённого прогресса.
 * Вызывается при открытии, при возврате на вкладку и при возврате кнопкой «Назад»:
 * иначе после тренировки главная показывала бы старые цифры.
 */
function render() {
  const progress = loadProgress();
  const now = new Date();
  const started = progress.days.length > 0 || Object.keys(progress.answers).length > 0;

  // ---------- Приветствие и цель дня ----------
  const today = wordsToday(progress, now);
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
  ring.style.display = share === 0 ? 'none' : '';
  $('#goal-value').textContent = `${Math.min(today, DAILY_GOAL)}/${DAILY_GOAL}`;
  $('#goal-text').textContent =
    left > 0 ? `Ещё ${words(left)} — и цель выполнена` : 'Цель выполнена — можно отдыхать';

  // ---------- Серия дней ----------
  const days = streak(progress, now);
  const todayDone = studiedOn(progress, now);
  const atRisk = days > 0 && !todayDone;
  $('#streak-pill').textContent = String(days);
  $('#streak-count').textContent = String(days);
  $('#streak-unit').textContent = `${plural(days, ['день', 'дня', 'дней'])} подряд`;
  $('#streak-note').textContent =
    days === 0
      ? 'Напиши хотя бы одно слово — начнётся серия'
      : todayDone
        ? 'Сегодня засчитано. Не прерывай серию — зайди завтра'
        : 'Серия прервётся в полночь. Напиши хотя бы одно слово сегодня';
  $('#streak').classList.toggle('is-risk', atRisk);
  $('#streak-link').classList.toggle('is-risk', atRisk);
  $('#streak-link').title = atRisk
    ? `Серия ${days} — сегодня ещё не занимался`
    : 'Дней подряд с занятиями';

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

  // ---------- Главный тренажёр (первый в списке) ----------
  const [main] = trainers;
  const link = `./trainers/${main.id}/`;
  $('#hero-tag').textContent = main.tag ? `Тренажёр · ${main.tag}` : 'Тренажёр';
  $('#hero-title').textContent = main.title;
  $('#hero-text').textContent = main.description;
  const start = $('#hero-start');
  start.href = link;
  start.textContent = started ? 'Продолжить ' : 'Начать тренировку ';
  start.append(el('span', 'arrow', '→'));
  $('#hero-olympiad').href = `${link}?mode=olympiad`;

  const chips = $('#hero-levels');
  chips.replaceChildren();
  for (const level of main.levels ?? []) {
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

  renderTrainers();

  // ---------- Статистика ----------
  $('#stat-learned').textContent = String(learnedTotal(progress));
  const accuracy = weekAccuracy(progress, now);
  $('#stat-accuracy').textContent = accuracy === null ? '—' : `${accuracy}%`;
}

// ---------- Раздел «Тренажёры»: карточки из списка и выученное слово на каждом ----------
function renderTrainers() {
  const progress = loadProgress();
  const list = $('#trainer-list');
  list.replaceChildren();
  for (const trainer of trainers) {
    const base = `./trainers/${trainer.id}/`;
    const card = el('article', 'card trainer-card');
    card.append(
      el('span', 'trainer-card__icon', trainer.icon),
      el('h3', '', trainer.title),
      el('p', 'muted', trainer.description),
    );
    const facts = el('ul', 'trainer-card__facts');
    for (const { value, label } of trainer.facts ?? []) {
      const item = el('li');
      item.append(el('b', '', value), ` ${label}`);
      facts.append(item);
    }
    if (trainer.levels?.length) {
      const total = trainer.levels.reduce((sum, level) => sum + level.total, 0);
      const learned = trainer.levels.reduce(
        (sum, level) => sum + (progress.levels[level.id]?.learned?.length ?? 0),
        0,
      );
      const item = el('li', 'trainer-card__learned');
      item.append(el('b', '', String(learned)), ` из ${total} выучено`);
      facts.append(item);
    }
    if (facts.children.length) card.append(facts);
    const actions = el('div', 'trainer-card__actions');
    for (const { label, mode, primary } of trainer.modes ?? [{ label: 'Открыть', primary: true }]) {
      const a = el('a', `button ${primary ? 'button--primary' : 'button--secondary'}`, label);
      a.href = mode ? `${base}?mode=${mode}` : base;
      actions.append(a);
    }
    card.append(actions);
    list.append(card);
  }
  const soon = el('section', 'card stat stat--soon');
  soon.append(
    el('strong', '', 'Скоро'),
    el('span', '', 'Новые тренажёры делают ученики школы. Здесь появится следующий.'),
  );
  list.append(soon);
}

// ---------- Меню: какой раздел сейчас на экране ----------
function watchSections() {
  const links = [...document.querySelectorAll('[data-nav]')];
  const sections = links.map((a) =>
    document.getElementById(a.dataset.nav === 'top' ? 'top' : a.dataset.nav),
  );
  const setCurrent = (name) => {
    for (const a of links) {
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  const update = () => {
    if (performance.now() < lockedUntil) return;
    // Текущий раздел — последний, чей верх уже поднялся выше трети экрана.
    // В самом низу страницы подсвечиваем последний раздел, даже если он короткий.
    const line = window.innerHeight / 3;
    const atBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let current = links[0].dataset.nav;
    sections.forEach((section, i) => {
      if (section && section.getBoundingClientRect().top <= line) current = links[i].dataset.nav;
    });
    if (atBottom) current = links.at(-1).dataset.nav;
    setCurrent(current);
  };
  // Нажали на пункт меню — подсвечиваем его сразу и не даём прокрутке «перебить» выбор:
  // у короткой страницы низ достигается раньше, чем верх выбранного раздела дойдёт до линии.
  let lockedUntil = 0;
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
