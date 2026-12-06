// «Звёздная таблица» — экраны ученика: карта, тренировка дня, изучение, проверка, итог.
// Режим учителя — в teacher.js (загружается, только когда учитель его открывает).
//
// Где что лежит:
//   logic/   — расчёты без страницы (факты, уровни звёзд, подсказки, тест класса);
//   ui/      — части экрана (звёздная карта, экран вопросов);
//   store.js — сохранение прогресса в браузере.
import '../../src/shared/space.js';
import { rememberTrainer } from '../../src/shared/recent.ts';
import { loadProgress, saveProgress, markDay, recordAnswer } from '../../src/shared/progress.js';
import {
  BASE,
  EXTENDED,
  allFacts,
  factsOfTables,
  parseKey,
  toQuestion,
  shuffle,
} from './logic/facts.js';
import {
  LEVEL,
  UNLOCK_CELLS,
  buildDailySet,
  cellCounts,
  isExtendedUnlocked,
  levelOf,
  litCells,
  planToday,
  recordFactAnswer,
} from './logic/mastery.js';
import { PATTERNS, ruleForTable } from './logic/strategies.js';
import { $, $$, esc, plural, render } from './ui/dom.js';
import { runSession } from './ui/session.js';
import { legend, starMap } from './ui/star-map.js';
import { startTour, tourSeen } from './ui/tour.js';
import { loadState, saveState } from './store.js';

rememberTrainer('multiplication'); // для карточки «Продолжить» на главной

const state = loadState();
const LEVEL_WORDS = ['новый', 'учу', 'бегло', 'освоено'];

/** Числа таблицы, доступные ученику сейчас: 1–10, а после открытия уровня — 1–12. */
const numbers = () => (isExtendedUnlocked(state) ? EXTENDED : BASE);
const sec = (ms) => (ms / 1000).toFixed(1).replace('.', ',');

/** Записывает ответ ученика: уровень звезды + серия дней и цель дня на главной. */
function remember(answer) {
  if (answer.retry) return; // повтор после подсказки не считаем — ответ уже был виден
  recordFactAnswer(state, answer.key, answer);
  saveState(state);
  const progress = loadProgress();
  markDay(progress);
  recordAnswer(progress, answer.correct);
  saveProgress(progress);
}

// =====================================================================
// Главный экран тренажёра: карта фактов
// =====================================================================
function home() {
  const nums = numbers();
  const keys = allFacts(nums);
  const counts = cellCounts(state, nums);
  const plan = planToday(state, keys);
  const lit = litCells(state);
  const unlocked = isExtendedUnlocked(state);
  // Состав тренировки дня считаем по тому же набору, который получит ученик.
  const set = buildDailySet(state, keys);
  const review = set.filter((key) => plan.review.includes(key));
  const weak = set.filter((key) => plan.weak.includes(key));
  const freshKeys = set.filter((key) => plan.fresh.includes(key));
  const fresh = freshKeys.length;
  const other = set.length - review.length - weak.length - fresh;

  render(`
    <a class="back-link" href="../../">← Все тренажёры</a>
    <div class="title-row">
      <span class="tag">Тренажёр №02 · Математика</span>
      <h1 class="page-title">Звёздная таблица</h1>
      <p class="muted">Таблица умножения ${unlocked ? '1–12' : '1–10'}. Каждый факт — звезда: чем увереннее ответ, тем ярче она горит.</p>
    </div>
    <div class="mult-grid">
      <section class="card mapcard">
        <div class="mapcard__head"><p class="label"><i>I.</i> Карта фактов <button class="help" type="button" id="open-tour" aria-label="Как работает карта">?</button></p>
          <span class="muted small">Горят «бегло» и «освоено»: <b class="hi">${counts[2] + counts[3]} из ${nums.length ** 2}</b></span></div>
        ${starMap(state, { numbers: nums })}
        <p class="fact-info muted small" id="fact-info">Наведи на звезду или нажми на неё, чтобы узнать подробности.</p>
        ${legend(counts)}
      </section>
      <aside class="side">
        <article class="card hero daily">
          <img class="hero__ornament" src="../../brand/ornament-unity.svg" alt="" />
          <p class="label"><i>II.</i> Тренировка дня</p>
          <h2 class="daily__title">3 минуты</h2>
          <ul class="daily__mix">
            <li><b>${review.length + other}</b> повторить<span>${review.length + other ? 'пора вспомнить' : 'пока нечего'}</span></li>
            <li><b>${weak.length}</b> слабых<span>${
              weak.length
                ? esc(
                    weak
                      .slice(0, 2)
                      .map((k) => k.replace('x', ' × '))
                      .join(', '),
                  )
                : 'нет'
            }</span></li>
            <li><b>${fresh}</b> ${plural(fresh, ['новый', 'новых', 'новых'])}<span>${fresh ? esc(freshKeys[0].replace('x', ' × ')) : 'все изучены'}</span></li>
          </ul>
          <button class="button button--bronze button--large wide" id="start-daily">Начать тренировку <span class="arrow">→</span></button>
        </article>
        <div class="modes">
          <button class="card mode" id="open-learn"><span class="mode__n">III.</span><b>Изучение</b><span class="muted small">Одна таблица, приёмы и подсказки. Без таймера.</span></button>
          <button class="card mode" id="open-check"><span class="mode__n">IV.</span><b>Проверка</b><span class="muted small">25 вопросов по 6 секунд, без подсказок.</span></button>
        </div>
        ${
          unlocked
            ? `<article class="card locked is-open"><div class="locked__icon">12</div><div><b>Уровень «11 и 12» открыт</b><p class="muted small">На карте появились таблицы на 11 и 12. Тренировка дня уже включает их.</p></div></article>`
            : `<article class="card locked">
                <div class="locked__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg></div>
                <div><b>Уровень «11 и 12»</b><p class="muted small">+44 факта для старших. Откроется, когда ${UNLOCK_CELLS} клеток из 100 будут гореть «бегло».</p>
                <span class="bar"><i style="width:${Math.min(100, (lit / UNLOCK_CELLS) * 100)}%"></i></span><span class="muted small tab">${lit} / ${UNLOCK_CELLS}</span></div>
              </article>`
        }
        <button class="teacher-link" id="open-teacher">Для учителя: тестирование класса →</button>
      </aside>
    </div>`);

  // Подробности о факте при наведении или нажатии.
  const info = $('#fact-info');
  $$('.map--big .star').forEach((cell) => {
    const showInfo = () => {
      const a = Number(cell.dataset.a);
      const b = Number(cell.dataset.b);
      const key = a <= b ? `${a}x${b}` : `${b}x${a}`;
      const fact = state.facts[key];
      const level = levelOf(state, key);
      info.innerHTML =
        level === LEVEL.NEW
          ? `<b>${a} × ${b}</b> — ещё не встречался. Звезда загорится, когда ответишь.`
          : `<b>${a} × ${b} = ${a * b}</b> · ${LEVEL_WORDS[level]} · последний ответ за ${sec(fact.lastMs)} с${a !== b ? ` · <span class="pair">пара ${b} × ${a} — тот же факт</span>` : ''}`;
      $$('.map--big .is-hl').forEach((other) => other.classList.remove('is-hl'));
      $$(
        `.map--big .star[data-a="${a}"][data-b="${b}"], .map--big .star[data-a="${b}"][data-b="${a}"]`,
      ).forEach((other) => other.classList.add('is-hl'));
    };
    cell.addEventListener('mouseenter', showInfo);
    cell.addEventListener('focus', showInfo);
    cell.addEventListener('click', showInfo);
  });

  $('#start-daily').addEventListener('click', daily);
  $('#open-tour').addEventListener('click', () => startTour({ onStart: daily }));
  // Первый вход: коротко объясняем, как устроена карта.
  if (!tourSeen()) startTour({ onStart: daily });
  $('#open-learn').addEventListener('click', () => learn(2));
  $('#open-check').addEventListener('click', check);
  $('#open-teacher').addEventListener('click', openTeacher);
}

// =====================================================================
// Тренировка дня: ~20 вопросов, мягкий таймер, подсказки при ошибке
// =====================================================================
function daily() {
  const keys = allFacts(numbers());
  const before = snapshot();
  const questions = buildDailySet(state, keys).map((key) => toQuestion(key));
  let right = 0;
  let answered = 0;
  let totalMs = 0;

  runSession({
    questions,
    label: '<i>II.</i> Тренировка дня',
    timer: 'soft',
    hints: true,
    feedback: true,
    note: 'Enter — ответить. Таймер не обрывает вопрос: он только решает, насколько ярко загорится звезда.',
    back: { text: 'Звёздная таблица', onClick: home },
    side: (q) => {
      const level = levelOf(state, q.key);
      const goal =
        level === LEVEL.NEW
          ? 'Новый факт. Не спеши — главное ответить верно.'
          : level === LEVEL.LEARNING
            ? 'Ответишь быстрее 6 секунд — станет «бегло».'
            : level === LEVEL.FLUENT
              ? 'Быстрее 3 секунд в два разных дня — и звезда «освоена».'
              : 'Уже освоено. Просто подтверди.';
      return `
        <article class="card"><p class="label">Сейчас</p>
          <div class="nowfact">${starMap(state, { numbers: numbers(), size: 'mini', highlight: [q.a, q.b] })}</div>
          <p class="muted small">${q.a} × ${q.b} — «${LEVEL_WORDS[level]}». ${goal}</p>
        </article>
        <article class="card statsmini">
          <div><b class="tab">${right} / ${answered}</b><span class="muted small">верно</span></div>
          <div><b class="tab">${answered ? sec(totalMs / answered) : '—'} с</b><span class="muted small">среднее время</span></div>
        </article>`;
    },
    onAnswer: (q, answer) => {
      if (!answer.retry) {
        answered += 1;
        totalMs += answer.ms;
        if (answer.correct) right += 1;
      }
      remember(answer);
    },
    onFinish: (answers, duration) =>
      result({ answers, duration, before, again: daily, title: 'Тренировка дня завершена' }),
  });
}

// =====================================================================
// Изучение одной таблицы
// =====================================================================
function learn(table) {
  const tables = numbers();
  const rule = ruleForTable(table);
  const rows = BASE.map((n) => {
    const value = table * n;
    const tens = Math.floor(value / 10);
    return `<li><span class="muted">${table} × ${n}</span><span class="eq">=</span><b class="tab">${table === 9 ? `<em class="t">${tens || ''}</em><em class="o">${value % 10}</em>` : value}</b></li>`;
  }).join('');

  render(`
    <a class="back-link" href="#" id="back">← Звёздная таблица</a>
    <h1 class="page-title">Изучение</h1>
    <p class="muted">Выбери таблицу. Сначала разберись, как она устроена, потом отвечай сам. Таймера нет.</p>
    <div class="tchips" role="tablist">${tables
      .map((n) => {
        // Самый слабый факт таблицы задаёт цвет точки на кнопке.
        const keys = factsOfTables([n]).filter((key) =>
          parseKey(key).every((x) => tables.includes(x)),
        );
        const best = Math.min(...keys.map((key) => levelOf(state, key)));
        return `<button class="tchip${n === table ? ' is-on' : ''}" data-table="${n}" role="tab" aria-selected="${n === table}"><span class="star s${best} dot" aria-hidden="true"><i></i></span>× ${n}</button>`;
      })
      .join('')}</div>
    <div class="learn-grid">
      <section class="card hero">
        <p class="label"><i>Приём</i> ${esc(rule.title)}</p>
        <h2 class="big-formula">${esc(rule.formula)}</h2>
        <p class="muted">${esc(rule.text)} Например: ${esc(rule.example)}.</p>
        ${PATTERNS[table] ? `<div class="pattern"><p class="label">Заметь закономерность</p><p class="small">${esc(PATTERNS[table])}</p></div>` : ''}
        <div class="hero__actions"><button class="button button--bronze button--large" id="try">Попробовать самому <span class="arrow">→</span></button></div>
      </section>
      <section class="card facts-list"><p class="label"><i>× ${table}</i> Все факты</p><ol>${rows}</ol></section>
    </div>`);

  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    home();
  });
  $$('.tchip').forEach((chip) =>
    chip.addEventListener('click', () => learn(Number(chip.dataset.table))),
  );
  $('#try').addEventListener('click', () => practice(table));
}

/** «Попробовать самому»: 10 фактов одной таблицы, без таймера, с подсказками. */
function practice(table) {
  const before = snapshot();
  const questions = shuffle(BASE).map((n) =>
    Math.random() < 0.5 ? { a: table, b: n } : { a: n, b: table },
  );
  runSession({
    questions: questions.map(({ a, b }) => ({ key: a <= b ? `${a}x${b}` : `${b}x${a}`, a, b })),
    label: `<i>III.</i> Изучение · × ${table}`,
    timer: 'none',
    hints: true,
    feedback: true,
    note: 'Не спеши. Если ошибёшься — покажем приём.',
    back: { text: `Таблица × ${table}`, onClick: () => learn(table) },
    side: null,
    onAnswer: (q, answer) => remember(answer),
    onFinish: (answers, duration) =>
      result({
        answers,
        duration,
        before,
        again: () => practice(table),
        title: `Таблица × ${table} пройдена`,
      }),
  });
}

// =====================================================================
// Проверка: 25 вопросов по 6 секунд, без подсказок
// =====================================================================
function check() {
  const before = snapshot();
  const keys = shuffle(allFacts(numbers())).slice(0, 25);
  runSession({
    questions: keys.map((key) => toQuestion(key)),
    label: '<i>IV.</i> Проверка · 25 вопросов по 6 секунд',
    timer: 'hard',
    seconds: 6,
    hints: false,
    note: 'Без подсказок. Не успел — вопрос просто вернётся в повторение, без штрафа.',
    back: { text: 'Звёздная таблица', onClick: home },
    side: null,
    onAnswer: (q, answer) => remember(answer),
    onFinish: (answers, duration) =>
      result({
        answers,
        duration,
        before,
        again: check,
        title: 'Проверка завершена',
        showMistakes: true,
      }),
  });
}

// =====================================================================
// Итог серии
// =====================================================================
/** Уровни всех фактов «до» — чтобы потом показать, какие звёзды зажглись. */
function snapshot() {
  return Object.fromEntries(Object.entries(state.facts).map(([key, info]) => [key, info.level]));
}

function result({ answers, duration, before, again, title, showMistakes = false }) {
  const firstTry = answers.filter((answer) => !answer.retry);
  const right = firstTry.filter((answer) => answer.correct).length;
  const timed = firstTry.filter((answer) => !answer.timedOut);
  const avg = timed.length ? timed.reduce((sum, answer) => sum + answer.ms, 0) / timed.length : 0;
  const ups = [...new Set(firstTry.map((answer) => answer.key))]
    .map((key) => ({ key, from: before[key] ?? LEVEL.NEW, to: levelOf(state, key) }))
    .filter((up) => up.to > up.from && up.to >= LEVEL.FLUENT);
  const fresh = Object.fromEntries(ups.map((up) => [up.key, true]));
  const mistakes = firstTry.filter((answer) => !answer.correct);
  const minutes = Math.floor(duration / 60000);
  const secs = String(Math.round((duration % 60000) / 1000)).padStart(2, '0');

  render(`
    <a class="back-link" href="#" id="back">← Звёздная таблица</a>
    <div class="result-grid">
      <section class="card hero">
        <p class="label">${esc(title)}</p>
        <h1 class="page-title">${ups.length ? `Зажглось ${ups.length} ${plural(ups.length, ['звезда', 'звезды', 'звёзд'])}` : right === firstTry.length ? 'Без единой ошибки' : 'Хорошая работа'}</h1>
        <div class="rstats">
          <div><b class="tab">${right} / ${firstTry.length}</b><span class="muted small">верно</span></div>
          <div><b class="tab">${sec(avg)} с</b><span class="muted small">среднее время</span></div>
          <div><b class="tab">${minutes} мин ${secs} с</b><span class="muted small">длительность</span></div>
        </div>
        ${
          ups.length
            ? `<ul class="ups">${ups
                .slice(0, 6)
                .map((up) => {
                  const [a, b] = up.key.split('x');
                  return `<li><span class="fact">${a} × ${b} = ${a * b}</span><span class="muted">${LEVEL_WORDS[up.from]}</span><span class="arr">→</span><span class="hi">${LEVEL_WORDS[up.to]}</span></li>`;
                })
                .join(
                  '',
                )}</ul>${ups.length > 6 ? `<p class="muted small">и ещё ${ups.length - 6} — смотри на карте</p>` : ''}`
            : ''
        }
        ${
          mistakes.length
            ? `<p class="muted small">${showMistakes ? 'Ошибки и пропуски' : 'Ещё повторить'}: ${mistakes
                .slice(0, 6)
                .map((answer) => `${answer.a} × ${answer.b} = ${answer.a * answer.b}`)
                .join(
                  ', ',
                )}${mistakes.length > 6 ? ` и ещё ${mistakes.length - 6}` : ''}. Они придут в тренировке дня.</p>`
            : ''
        }
        <div class="hero__actions"><button class="button button--bronze button--large" id="again">Ещё раз <span class="arrow">→</span></button><button class="button" id="to-map">К карте</button></div>
      </section>
      <section class="card mapcard"><p class="label">Карта фактов</p>${starMap(state, { numbers: numbers(), size: 'mid', fresh })}${legend(cellCounts(state, numbers()))}</section>
    </div>`);

  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    home();
  });
  $('#again').addEventListener('click', again);
  $('#to-map').addEventListener('click', home);
}

// =====================================================================
// Режим учителя
// =====================================================================
async function openTeacher() {
  const { teacherMode } = await import('./teacher.js');
  teacherMode({ exit: home });
}

// Ссылки с главной: ?mode=daily — сразу тренировка дня, ?mode=teacher — режим учителя.
const mode = new URLSearchParams(window.location.search).get('mode');
// Убираем ?mode из адреса, чтобы после обновления страницы открывалась карта.
if (mode) window.history.replaceState(null, '', window.location.pathname);
if (mode === 'teacher') openTeacher();
else if (mode === 'daily') daily();
else home();
