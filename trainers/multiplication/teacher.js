// Режим учителя: классный руководитель или завуч по очереди тестирует учеников
// на своём устройстве и получает отчёт (Excel и PDF).
//
// Путь учителя:
//   вход по PIN → список классов → настройка теста → очередь класса →
//   «Передать ученику» → ученик проходит тест → учитель вводит PIN → следующий... → отчёт.
//
// Права проверяет backend (src/shared/data/backend.js) через роли из src/shared/auth/roles.js.
// Здесь мы только спрашиваем can(), чтобы спрятать кнопки, на которые нет прав.
import { backend, AccessDeniedError } from '../../src/shared/data/backend.js';
import { can, roleTitle } from '../../src/shared/auth/roles.js';
import { isValidPin } from '../../src/shared/auth/session.js';
import { newId } from '../../src/shared/data/local-store.js';
import { BASE, EXTENDED, factKey, factsOfTables } from './logic/facts.js';
import {
  DEFAULT_CONFIG,
  buildTest,
  classReport,
  pickNext,
  poolSize,
  score,
  seconds,
  withResult,
} from './logic/class-test.js';
import { reportFileName, reportSheets } from './logic/report-excel.js';
import { $, $$, esc, longDate, plural, render } from './ui/dom.js';
import { runSession } from './ui/session.js';

const CONFIG_KEY = 'multiplication:teacher-config';
// Пока устройство у ученика, вернуться к экранам учителя можно только по PIN.
const HANDOFF_KEY = 'multiplication:handoff';

let exitToTrainer = () => {};
let user = null;

/** Вход в режим учителя. exit — вернуться к экранам ученика. */
export async function teacherMode({ exit }) {
  exitToTrainer = exit;
  user = await backend.auth.currentUser();
  if (user.role === 'student' || sessionStorage.getItem(HANDOFF_KEY)) return lockScreen();
  return dashboard();
}

/** Значок «Завуч · Имя» в шапке. */
function showBadge() {
  const badge = $('#user-badge');
  badge.hidden = user.role === 'student';
  badge.textContent = `${roleTitle(user.role)}${user.name ? ` · ${user.name}` : ''}`;
}

/** Любая ошибка доступа возвращает на экран PIN. */
async function guard(action) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof AccessDeniedError) return lockScreen('Нужно войти как учитель.');
    throw error;
  }
}

// =====================================================================
// Вход по PIN (или первая настройка PIN на этом устройстве)
// =====================================================================
function lockScreen(message = '') {
  const first = !backend.auth.hasPin();
  const handoff = Boolean(sessionStorage.getItem(HANDOFF_KEY));
  render(`
    <a class="back-link" href="#" id="back">← Звёздная таблица</a>
    <form class="card pin-card" id="pin-form" autocomplete="off">
      <span class="tag">Для учителя</span>
      <h1>${first ? 'Первый вход' : 'Вход для учителя'}</h1>
      <p class="muted small">${
        first
          ? 'Задайте PIN-код. Он защищает настройки теста и отчёты от учеников на этом устройстве.'
          : handoff
            ? 'Ученик закончил? Введите PIN, чтобы вернуться к очереди класса.'
            : 'Введите PIN, который задали на этом устройстве.'
      }</p>
      ${
        first
          ? `<label class="field-label">Ваше имя<input class="input" name="name" required maxlength="60" placeholder="Например, Айгуль Сабыровна" /></label>
             <label class="field-label">Роль<select class="input" name="role">
               <option value="teacher">Классный руководитель</option>
               <option value="headTeacher">Завуч</option>
             </select></label>`
          : ''
      }
      <label class="field-label">PIN-код (4–8 цифр)<input class="input pin-input" name="pin" inputmode="numeric" type="password" maxlength="8" required /></label>
      ${first ? '<label class="field-label">Повторите PIN<input class="input pin-input" name="pin2" inputmode="numeric" type="password" maxlength="8" required /></label>' : ''}
      <p class="form-error" id="pin-error">${esc(message)}</p>
      <button class="button button--bronze button--large wide" type="submit">${first ? 'Сохранить и войти' : 'Войти'}</button>
      ${first ? '' : '<p class="muted small">Забыли PIN? Инструкция — в файле docs/rbac.md, раздел «Забыли PIN».</p>'}
    </form>`);

  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    exitToTrainer();
  });
  $('[name=pin]').focus();
  $('#pin-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const pin = form.get('pin');
    const error = $('#pin-error');
    if (first) {
      if (!isValidPin(pin)) return (error.textContent = 'PIN — от 4 до 8 цифр.');
      if (pin !== form.get('pin2')) return (error.textContent = 'PIN-коды не совпадают.');
      user = await backend.auth.setup({ pin, name: form.get('name'), role: form.get('role') });
    } else {
      const signedIn = await backend.auth.signIn(pin);
      if (!signedIn) return (error.textContent = 'Неверный PIN.');
      user = signedIn;
    }
    const resume = sessionStorage.getItem(HANDOFF_KEY);
    sessionStorage.removeItem(HANDOFF_KEY);
    showBadge();
    // Если вернулись после ученика — сразу к очереди того же теста.
    return resume && resume !== '1' ? queue(resume) : dashboard();
  });
}

// =====================================================================
// Классы и проведённые тесты
// =====================================================================
async function dashboard() {
  showBadge();
  const classes = await guard(() => backend.classes.list());
  if (!classes) return;
  if (classes.length === 0) return setup(null);

  const cards = [];
  for (const cls of classes) {
    const tests = (await backend.tests.list({ classId: cls.id })).sort((x, y) =>
      y.createdAt.localeCompare(x.createdAt),
    );
    cards.push(`
      <section class="card">
        <div class="class-card__head">
          <div><h2>${esc(cls.name)}</h2><span class="muted small">${cls.pupils.length} ${plural(cls.pupils.length, ['ученик', 'ученика', 'учеников'])} · ${esc(cls.examiner || '')}</span></div>
          ${can(user, 'test:conduct', { classId: cls.id }) ? `<button class="button button--bronze" data-new="${esc(cls.id)}">Новое тестирование</button>` : ''}
        </div>
        ${
          tests.length
            ? `<ul class="tests">${tests
                .map((test) => {
                  const done = Object.values(test.results ?? {}).filter(
                    (r) => r.status === 'done',
                  ).length;
                  return `<li><span><b>${longDate(test.createdAt)}</b> · ${test.config.tables.map((t) => `× ${t}`).join(', ')} · <span class="muted">прошли ${done} из ${cls.pupils.length}</span></span>
                    <span class="actions"><button class="button button--small" data-queue="${esc(test.id)}">Очередь</button><button class="button button--small" data-report="${esc(test.id)}">Отчёт</button></span></li>`;
                })
                .join('')}</ul>`
            : '<p class="muted small">Тестов ещё не было.</p>'
        }
      </section>`);
  }

  render(`
    <a class="back-link" href="#" id="back">← Звёздная таблица</a>
    <div class="tq-head">
      <div><span class="tag">Для учителя · ${esc(roleTitle(user.role))}</span><h1 class="page-title">Тестирование классов</h1>
      <p class="muted">Результаты хранятся только на этом устройстве. Скачивайте Excel после каждого теста.</p></div>
      <div class="exp"><button class="button" id="new-class">Новый класс</button><button class="button" id="sign-out">Выйти</button></div>
    </div>
    <div class="class-list">${cards.join('')}</div>`);

  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    exitToTrainer();
  });
  $('#new-class').addEventListener('click', () => setup(null));
  $('#sign-out').addEventListener('click', () => {
    backend.auth.signOut();
    $('#user-badge').hidden = true;
    exitToTrainer();
  });
  $$('[data-new]').forEach((button) =>
    button.addEventListener('click', () =>
      setup(classes.find((cls) => cls.id === button.dataset.new)),
    ),
  );
  $$('[data-queue]').forEach((button) =>
    button.addEventListener('click', () => queue(button.dataset.queue)),
  );
  $$('[data-report]').forEach((button) =>
    button.addEventListener('click', () => report(button.dataset.report)),
  );
}

// =====================================================================
// Настройка теста
// =====================================================================
function loadConfig() {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(localStorage.getItem(CONFIG_KEY)) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function setup(cls) {
  const config = loadConfig();
  const seg = (name, options, current) =>
    `<div class="seg" data-seg="${name}">${options
      .map(
        ([value, title]) =>
          `<button type="button" data-value="${value}" class="${String(value) === String(current) ? 'is-on' : ''}">${title}</button>`,
      )
      .join('')}</div>`;

  render(`
    <a class="back-link" href="#" id="back">← Классы</a>
    <span class="tag">Для учителя</span>
    <h1 class="page-title">Тестирование класса</h1>
    <p class="muted">Ученики по очереди проходят тест на этом устройстве. Результаты сохраняются здесь же и выгружаются в Excel и PDF.</p>
    <form class="tgrid" id="setup" autocomplete="off">
      <section class="card">
        <p class="label"><i>I.</i> Класс</p>
        <div class="form-row">
          <label class="field-label">Класс<input class="input" name="name" required maxlength="20" value="${esc(cls?.name ?? '')}" placeholder="3 «Б»" /></label>
          <label class="field-label">Проверяющий<input class="input" name="examiner" maxlength="60" value="${esc(cls?.examiner ?? user.name ?? '')}" /></label>
        </div>
        <label class="field-label">Список учеников <span class="muted small">— по одному на строку, можно вставить столбец из Excel</span>
          <textarea class="input ta" name="pupils" rows="12" required>${esc((cls?.pupils ?? []).map((p) => p.name).join('\n'))}</textarea></label>
        <p class="muted small" id="pupil-count"></p>
      </section>
      <section class="card">
        <p class="label"><i>II.</i> Что проверяем</p>
        <div class="tchips tchips--tight" id="tables">${EXTENDED.map(
          (n) =>
            `<button type="button" class="tchip${config.tables.includes(n) ? ' is-on' : ''}" data-table="${n}" aria-pressed="${config.tables.includes(n)}">× ${n}</button>`,
        ).join('')}</div>
        <p class="muted small" id="pool"></p>
        <p class="label sp"><i>III.</i> Настройки</p>
        <div class="opt"><span>Вопросов на ученика</span>${seg(
          'count',
          [
            [10, '10'],
            [20, '20'],
            [30, '30'],
            ['all', 'Все'],
          ],
          config.count,
        )}</div>
        <div class="opt"><span>Время на вопрос</span>${seg(
          'seconds',
          [
            [3, '3 с'],
            [6, '6 с'],
            [10, '10 с'],
            [0, 'Без лимита'],
          ],
          config.seconds,
        )}</div>
        <div class="opt"><span>Обратные пары (7 × 6)</span>${seg(
          'reversePairs',
          [
            [true, 'Да'],
            [false, 'Нет'],
          ],
          config.reversePairs,
        )}</div>
        <div class="opt"><span>Показывать ученику результат</span>${seg(
          'showResult',
          [
            [true, 'Да'],
            [false, 'Нет'],
          ],
          config.showResult,
        )}</div>
        <div class="summary"><b id="per-pupil"></b><span class="muted small" id="per-class"></span></div>
        <p class="form-error" id="setup-error"></p>
        <button class="button button--bronze button--large wide" type="submit">Начать тестирование <span class="arrow">→</span></button>
      </section>
    </form>`);

  const form = $('#setup');
  const pupilNames = () =>
    form.pupils.value
      .split('\n')
      .map((line) =>
        line
          .replace(/\t/g, ' ')
          .replace(/^\d+[.)]?\s*/, '')
          .trim(),
      )
      .filter(Boolean);

  // Подсчёт «сколько времени займёт» обновляется при каждом изменении.
  function update() {
    const pupils = pupilNames().length;
    const pool = poolSize(config.tables);
    const count = config.count === 'all' ? pool : Math.min(config.count, pool);
    const perPupil = count * (config.seconds || 8) + 20; // + время на «Я готов» и передачу
    $('#pupil-count').textContent =
      `${pupils} ${plural(pupils, ['ученик', 'ученика', 'учеников'])} · список запомнится для следующих проверок`;
    $('#pool').textContent = config.tables.length
      ? `Выбрано: ${config.tables.map((t) => `× ${t}`).join(', ')} — ${pool} ${plural(pool, ['факт', 'факта', 'фактов'])} без повторов (6 × 7 и 7 × 6 считаются одним).`
      : 'Выберите хотя бы одну таблицу.';
    $('#per-pupil').textContent = `≈ ${Math.max(1, Math.round(perPupil / 60))} мин на ученика`;
    $('#per-class').textContent = pupils
      ? `≈ ${Math.round((perPupil * pupils) / 60)} мин на класс`
      : '';
  }

  $$('#tables .tchip').forEach((chip) =>
    chip.addEventListener('click', () => {
      const n = Number(chip.dataset.table);
      config.tables = config.tables.includes(n)
        ? config.tables.filter((t) => t !== n)
        : [...config.tables, n].sort((a, b) => a - b);
      chip.classList.toggle('is-on');
      chip.setAttribute('aria-pressed', String(config.tables.includes(n)));
      update();
    }),
  );
  $$('[data-seg]').forEach((group) =>
    $$('button', group).forEach((button) =>
      button.addEventListener('click', () => {
        const raw = button.dataset.value;
        config[group.dataset.seg] =
          raw === 'true' ? true : raw === 'false' ? false : raw === 'all' ? 'all' : Number(raw);
        $$('button', group).forEach((other) => other.classList.toggle('is-on', other === button));
        update();
      }),
    ),
  );
  form.pupils.addEventListener('input', update);
  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    dashboard();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const names = pupilNames();
    const error = $('#setup-error');
    if (!config.tables.length) return (error.textContent = 'Выберите хотя бы одну таблицу.');
    if (!names.length) return (error.textContent = 'Добавьте учеников в список.');
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));

    // Ученики с теми же именами сохраняют свои id — так их можно сравнить между тестами.
    const known = new Map((cls?.pupils ?? []).map((p) => [p.name, p.id]));
    const saved = await guard(() =>
      backend.classes.save({
        ...cls,
        name: form.name.value.trim(),
        examiner: form.examiner.value.trim(),
        pupils: names.map((name) => ({ id: known.get(name) ?? newId('p'), name })),
      }),
    );
    if (!saved) return;
    const test = await guard(() =>
      backend.tests.save({
        classId: saved.id,
        trainer: 'multiplication',
        config: { ...config },
        createdAt: new Date().toISOString(),
        results: {},
      }),
    );
    if (test) queue(test.id);
  });
  update();
}

// =====================================================================
// Очередь класса
// =====================================================================
async function queue(testId, nextId = null) {
  showBadge();
  const test = await guard(() => backend.tests.get(testId));
  if (!test) return;
  const cls = await backend.classes.get(test.classId);
  const data = classReport(test, cls);
  const next = pickNext(data.pupils, nextId);
  const retake = next?.status === 'done';
  const tone = (p) => (p >= 90 ? 'ok' : p >= 70 ? 'mid' : 'low');

  render(`
    <a class="back-link" href="#" id="back">← Классы</a>
    <div class="tq-head">
      <div><span class="tag">${esc(cls.name)} · ${test.config.tables.map((t) => `× ${t}`).join(', ')} · ${test.config.count === 'all' ? 'все' : test.config.count} вопр. · ${test.config.seconds ? `${test.config.seconds} с` : 'без лимита'}</span>
      <h1 class="page-title">Очередь класса</h1></div>
      <div class="tq-prog"><b class="tab">${data.done} / ${cls.pupils.length}</b><span class="muted small">прошли тест</span></div>
    </div>
    <div class="tgrid tgrid--q">
      <section class="card"><ol class="queue">${data.pupils
        .map((p) => {
          const cls2 = `q q--${p.status}${next && p.id === next.id ? ' q--next' : ''}`;
          if (p.status === 'done') {
            return `<li><button class="${cls2}" data-pick="${esc(p.id)}" title="Пройти заново"><span class="q__n">${esc(p.name)}</span><span class="pct pct--${tone(p.percent)}">${p.percent}%</span><span class="muted small tab">${seconds(p.avgMs)} с</span></button></li>`;
          }
          const note =
            p.status === 'absent' ? 'не было' : next && p.id === next.id ? 'следующий' : 'ждёт';
          return `<li><button class="${cls2}" data-pick="${esc(p.id)}" title="Выбрать следующим"><span class="q__n">${esc(p.name)}</span><span class="muted small">${note}</span><span></span></button></li>`;
        })
        .join('')}</ol>
        <p class="muted small sp-sm">Нажмите на имя, чтобы выбрать ученика следующим. Кто уже прошёл тест, может пройти его заново.</p></section>
      <aside class="side">
        ${
          next
            ? retake
              ? `<article class="card hero handoff">
                <p class="label"><i>Пройти заново</i></p>
                <h2 class="handoff__name">${esc(next.name)}</h2>
                <p class="muted">Прошлый результат — ${next.percent}%. Новая попытка заменит его в отчёте и в Excel.</p>
                <button class="button button--bronze button--large wide" id="handoff">Передать ученику <span class="arrow">→</span></button>
                <button class="button wide sp-sm" id="cancel-retake">Отмена</button>
              </article>`
              : `<article class="card hero handoff">
                <p class="label"><i>Следующий</i></p>
                <h2 class="handoff__name">${esc(next.name)}</h2>
                <p class="muted">Передайте устройство ученику. Тест начнётся, когда он нажмёт «Я готов». Чтобы вернуться сюда, понадобится PIN.</p>
                <button class="button button--bronze button--large wide" id="handoff">Передать ученику <span class="arrow">→</span></button>
                <button class="button wide sp-sm" id="absent">Пропустить — нет на уроке</button>
              </article>`
            : `<article class="card hero handoff"><p class="label"><i>Готово</i></p><h2 class="handoff__name">Все прошли тест</h2>
                <p class="muted">${data.absent ? `Не было на уроке: ${data.absent}. Их можно выбрать в списке и протестировать позже.` : 'Можно открыть отчёт и скачать Excel.'}</p></article>`
        }
        <article class="card"><p class="label">Отчёт</p><p class="muted small">Отчёт можно открыть в любой момент, даже если прошли не все.</p><button class="button wide" id="open-report">Открыть отчёт класса</button></article>
      </aside>
    </div>`);

  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    dashboard();
  });
  $('#open-report').addEventListener('click', () => report(testId));
  $$('[data-pick]').forEach((button) =>
    button.addEventListener('click', () => queue(testId, button.dataset.pick)),
  );
  if (next) {
    $('#handoff').addEventListener('click', () => ready(test, cls, next));
    $('#cancel-retake')?.addEventListener('click', () => queue(testId));
    $('#absent')?.addEventListener('click', async () => {
      test.results = { ...test.results, [next.id]: { status: 'absent' } };
      await guard(() => backend.tests.save(test));
      queue(testId);
    });
  }
}

// =====================================================================
// Ученик: «Я готов» → тест → «Верни устройство учителю»
// =====================================================================
function ready(test, cls, pupil) {
  // С этого момента экраны учителя закрыты PIN-кодом.
  sessionStorage.setItem(HANDOFF_KEY, test.id);
  $('#user-badge').hidden = true;
  const { config } = test;
  const count = Math.min(config.count === 'all' ? Infinity : config.count, poolSize(config.tables));

  render(`
    <div class="ready">
      <span class="tag">Тест · ${esc(cls.name)}</span>
      <h1 class="ready__name">Привет!</h1>
      <p class="ready__text"><b>${esc(pupil.name)}</b>, будет ${count} ${plural(count, ['пример', 'примера', 'примеров'])} на умножение.
        ${config.seconds ? `На каждый — ${config.seconds} секунд.` : 'Время не ограничено.'} Вводи ответ и нажимай Enter. Подсказок не будет, просто отвечай спокойно.</p>
      <div class="ready__facts">
        <div><b>${count}</b><span class="muted small">${plural(count, ['пример', 'примера', 'примеров'])}</span></div>
        <div><b>${config.seconds ? `${config.seconds} с` : '∞'}</b><span class="muted small">на каждый</span></div>
        <div><b>≈ ${Math.max(1, Math.round((count * (config.seconds || 8)) / 60))}</b><span class="muted small">мин</span></div>
      </div>
      <button class="button button--bronze button--large" id="go">Я готов <span class="arrow">→</span></button>
      <p class="muted small">Не ты? Позови учителя.</p>
    </div>`);
  $('#go').focus();
  $('#go').addEventListener('click', () =>
    runSession({
      questions: buildTest(config),
      label: `<i>Тест</i> ${esc(pupil.name)} · ${esc(cls.name)}`,
      timer: config.seconds ? 'hard' : 'none',
      seconds: config.seconds,
      hints: false,
      feedback: false,
      note: 'Верно или нет — не показываем, чтобы не сбивать. Результат увидит учитель.',
      back: null,
      side: null,
      onFinish: async (answers) => {
        // Сохраняем сразу: если устройство выключится, результат не пропадёт.
        const fresh = await backend.tests.get(test.id);
        fresh.results = withResult(fresh.results, pupil.id, answers, new Date().toISOString());
        await backend.tests.save(fresh);
        finished(fresh, pupil, answers);
      },
    }),
  );
}

function finished(test, pupil, answers) {
  const result = score(answers);
  render(`
    <div class="ready">
      <span class="tag">Тест окончен</span>
      <h1 class="ready__name">Спасибо!</h1>
      ${
        test.config.showResult
          ? `<p class="ready__text">${esc(pupil.name)}, верно <b>${result.right} из ${result.total}</b>.</p>`
          : `<p class="ready__text">${esc(pupil.name)}, ты прошёл тест. Результат расскажет учитель.</p>`
      }
      <p class="muted">Верни устройство учителю.</p>
      <button class="button" id="teacher">Я учитель — продолжить</button>
    </div>`);
  $('#teacher').addEventListener('click', () => lockScreen());
}

// =====================================================================
// Отчёт класса
// =====================================================================
async function report(testId) {
  showBadge();
  const test = await guard(() => backend.tests.get(testId));
  if (!test) return;
  const cls = await backend.classes.get(test.classId);
  const data = classReport(test, cls);
  const canExport = can(user, 'report:export', { classId: cls.id });
  const tone = (p) => (p >= 90 ? 'ok' : p >= 70 ? 'mid' : 'low');
  const order = { done: 0, absent: 1, waiting: 2 };
  const pupils = [...data.pupils].sort(
    (x, y) => order[x.status] - order[y.status] || (y.percent ?? 0) - (x.percent ?? 0),
  );

  // Тепловая карта класса: % верных ответов по каждому факту.
  const numbers = test.config.tables.some((t) => t > 10) ? EXTENDED : BASE;
  const pool = new Set(factsOfTables(test.config.tables));
  let heat = `<div class="map map--mid" style="--n:${numbers.length}"><span class="map__corner">×</span>${numbers.map((n) => `<span class="map__head">${n}</span>`).join('')}`;
  for (const a of numbers) {
    heat += `<span class="map__head">${a}</span>`;
    for (const b of numbers) {
      const key = factKey(a, b);
      const percent = data.factPercent[key];
      heat +=
        percent === undefined
          ? `<span class="hc hc--off" title="${pool.has(key) ? `${a} × ${b}: ещё нет ответов` : 'не входило в тест'}"></span>`
          : `<span class="hc hc--${tone(percent)}" title="${a} × ${b}: ${percent}% верно">${percent}</span>`;
    }
  }
  heat += '</div>';

  const hardest = data.hardest ? data.hardest.key.replace('x', ' × ') : '—';
  render(`
    <a class="back-link" href="#" id="back">← Очередь класса</a>
    <div class="tq-head">
      <div><span class="tag">Отчёт · ${esc(cls.name)} · ${longDate(test.createdAt)}</span>
      <h1 class="page-title">Таблица умножения: ${test.config.tables.map((t) => `× ${t}`).join(', ')}</h1>
      <p class="muted">Проверяющий: ${esc(cls.examiner || test.createdBy || '—')} · ${test.config.count === 'all' ? 'все' : test.config.count} вопр. · ${test.config.seconds ? `${test.config.seconds} с на вопрос` : 'без лимита времени'} · прошли ${data.done} из ${cls.pupils.length}${data.absent ? `, не было: ${data.absent}` : ''}</p></div>
      ${canExport ? '<div class="exp"><button class="button button--bronze" id="excel">Скачать Excel</button><button class="button" id="print">Печать / PDF</button></div>' : ''}
    </div>
    <div class="kpis">
      <div class="card kpi"><b class="tab">${data.average ?? '—'}${data.average === null ? '' : '%'}</b><span class="muted small">средний результат класса</span></div>
      <div class="card kpi"><b class="tab">${seconds(data.avgMs)} с</b><span class="muted small">среднее время ответа</span></div>
      <div class="card kpi"><b class="tab">${data.needHelp}</b><span class="muted small">${plural(data.needHelp, ['ученик', 'ученика', 'учеников'])} ниже 70% — нужна помощь</span></div>
      <div class="card kpi"><b>${hardest}</b><span class="muted small">${data.hardest ? `самый трудный факт: ${data.hardest.percent}% верно` : 'самый трудный факт'}</span></div>
    </div>
    <div class="tgrid tgrid--r">
      <section class="card"><p class="label"><i>I.</i> Ученики</p>
        <table class="rt"><thead><tr><th>Ученик</th><th>Результат</th><th>Верно</th><th>Ср. время</th><th>Слабые таблицы</th></tr></thead>
        <tbody>${pupils
          .map((p) =>
            p.status === 'done'
              ? `<tr class="is-clickable" data-pupil="${esc(p.id)}"><td>${esc(p.name)}</td><td><span class="pct pct--${tone(p.percent)}">${p.percent}%</span></td><td class="tab">${p.right} / ${p.total}</td><td class="tab">${seconds(p.avgMs)} с</td><td>${p.weak.length ? p.weak.map((t) => `× ${t}`).join(', ') : '<span class="muted">—</span>'}</td></tr>
                 <tr class="pupil-detail" data-detail="${esc(p.id)}" hidden><td colspan="5"><div class="answers">${p.answers
                   .map(
                     (a) =>
                       `<span class="${a.correct ? 'ok' : 'bad'}">${a.a} × ${a.b} = ${a.correct ? a.given : `${a.given ?? '—'} (${a.a * a.b})`} · ${a.timedOut ? 'не успел' : `${seconds(a.ms)} с`}</span>`,
                   )
                   .join('')}</div></td></tr>`
              : `<tr><td>${esc(p.name)}</td><td colspan="4" class="muted">${p.status === 'absent' ? 'не было на уроке' : 'ещё не проходил'}</td></tr>`,
          )
          .join('')}</tbody></table>
        <p class="muted small no-print">Нажмите на ученика — откроются все его ответы: какие верно, какие с ошибкой, сколько секунд на каждый.</p></section>
      <section class="card"><p class="label"><i>II.</i> Какие примеры класс знает</p>
        <p class="muted small">В клетке — сколько процентов учеников решили этот пример верно. Зелёный — почти все решили верно, красный — многие ошиблись: эти примеры стоит повторить с классом.</p>${heat}
        <p class="muted small center">Пустые клетки — эти примеры в тест не входили или на них ещё не отвечали.</p>
        <ul class="legend"><li><span class="hc hc--ok dot"></span>90–100%</li><li><span class="hc hc--mid dot"></span>70–89%</li><li><span class="hc hc--low dot"></span>ниже 70%</li></ul></section>
    </div>`);

  $('#back').addEventListener('click', (event) => {
    event.preventDefault();
    queue(testId);
  });
  $$('[data-pupil]').forEach((row) =>
    row.addEventListener('click', () => {
      const detail = $(`[data-detail="${row.dataset.pupil}"]`);
      detail.hidden = !detail.hidden;
      row.classList.toggle('is-open', !detail.hidden);
    }),
  );
  if (canExport) {
    $('#print').addEventListener('click', () => window.print());
    $('#excel').addEventListener('click', async () => {
      // Библиотека Excel загружается только по нажатию — так тренажёр открывается быстрее.
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      await writeExcelFile(reportSheets(test, cls, data)).toFile(reportFileName(cls, test));
    });
  }
}
