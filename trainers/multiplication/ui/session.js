// Экран вопросов «6 × 7 = ?». Один и тот же для всех режимов:
// тренировки дня, изучения, проверки и теста учителя. Разница — в настройках.
import { $, $$, esc, render } from './dom.js';
import { hintFor } from '../logic/strategies.js';

/** Сколько миллисекунд «мягкий» таймер считает нормой (потом полоска тускнеет). */
const SOFT_MS = 6000;

/**
 * Запускает серию вопросов.
 *
 * options:
 *   questions — [{ key, a, b }];
 *   label     — подпись над вопросом («II. Тренировка дня»);
 *   timer     — 'soft' (полоска, вопрос не обрывается), 'hard' (обратный отсчёт), 'none';
 *   seconds   — для 'hard': сколько секунд на вопрос;
 *   hints     — при ошибке показать приём и вернуть вопрос через 2 вопроса;
 *   note      — подсказка под вопросом;
 *   side(q)   — HTML правой колонки (или null, если колонка не нужна);
 *   back      — { text, onClick } — ссылка «назад» (null — ссылки нет, например в тесте);
 *   onAnswer(q, answer) — после каждого ответа; answer = { given, correct, ms, timedOut };
 *   onFinish(answers, durationMs) — когда вопросы закончились.
 */
export function runSession(options) {
  const { questions, label, timer = 'soft', seconds = 6, hints = false, note = '' } = options;
  const queue = questions.map((q, index) => ({ ...q, index }));
  const total = questions.length;
  const marks = new Array(total).fill(''); // '', 'ok', 'miss' — для полоски прогресса
  const answers = [];
  const startedAt = Date.now();
  const listeners = new AbortController();
  let position = 0;
  let shownAt = 0;
  let frame = 0;
  let locked = false; // пока показываем подсказку, ввод не принимается

  const ring = 2 * Math.PI * 54;
  render(`
    ${options.back ? `<a class="back-link" href="#" id="back">← ${esc(options.back.text)}</a>` : ''}
    <div class="session ${options.side ? '' : 'session--solo'}">
      <section class="card qcard">
        <div class="qcard__top"><p class="label">${label}</p><span class="muted small tab" id="counter"></span></div>
        <div class="trail" style="--total:${total}" id="trail"></div>
        ${
          timer === 'hard'
            ? `<svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" class="ring__t"/><circle cx="60" cy="60" r="54" class="ring__f" id="ring" stroke-dasharray="${ring}" stroke-dashoffset="0"/><text x="60" y="72" text-anchor="middle" id="ring-text">${seconds}</text></svg>`
            : ''
        }
        <form class="expr" id="form" autocomplete="off">
          <span id="qa"></span><span class="op">×</span><span id="qb"></span><span class="op">=</span>
          <input class="answer" id="answer" inputmode="numeric" maxlength="3" aria-label="Ответ" />
        </form>
        ${timer === 'soft' ? '<div class="softtimer" aria-hidden="true"><i id="soft"></i></div>' : ''}
        <div id="hint"></div>
        ${note ? `<p class="muted small center" id="note">${note}</p>` : ''}
      </section>
      ${options.side ? '<aside class="side" id="side"></aside>' : ''}
    </div>
    <div class="keypad" id="keypad">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']
        .map((key) =>
          key === 'del'
            ? '<button type="button" class="key" data-key="del" aria-label="Стереть">⌫</button>'
            : key === 'ok'
              ? '<button type="button" class="key key--ok" data-key="ok" aria-label="Ответить">✓</button>'
              : `<button type="button" class="key" data-key="${key}">${key}</button>`,
        )
        .join('')}
    </div>`);

  const input = $('#answer');
  // На телефоне и планшете своя клавиатура не нужна: есть кнопки с цифрами внизу.
  if (window.matchMedia('(pointer: coarse)').matches) input.setAttribute('inputmode', 'none');
  const signal = { signal: listeners.signal };

  function drawTrail() {
    $('#trail').innerHTML = marks
      .map((mark, i) => `<i class="${mark || (i === queue[position]?.index ? 'now' : '')}"></i>`)
      .join('');
    $('#counter').textContent =
      `${Math.min(answers.filter((a) => !a.retry).length + 1, total)} / ${total}`;
  }

  function show() {
    const q = queue[position];
    $('#qa').textContent = q.a;
    $('#qb').textContent = q.b;
    input.value = '';
    input.classList.remove('is-wrong', 'is-right');
    $('#hint').innerHTML = '';
    if (options.side) $('#side').innerHTML = options.side(q) ?? '';
    drawTrail();
    locked = false;
    shownAt = performance.now();
    input.focus({ preventScroll: true });
    tick();
  }

  // Таймер: мягкая полоска или обратный отсчёт.
  function tick() {
    cancelAnimationFrame(frame);
    const elapsed = performance.now() - shownAt;
    if (timer === 'soft') {
      const bar = $('#soft');
      bar.style.width = `${Math.min(100, (elapsed / SOFT_MS) * 100)}%`;
      bar.classList.toggle('is-over', elapsed > SOFT_MS);
    }
    if (timer === 'hard') {
      const left = Math.max(0, seconds * 1000 - elapsed);
      $('#ring').setAttribute('stroke-dashoffset', String(ring * (1 - left / (seconds * 1000))));
      $('#ring-text').textContent = String(Math.ceil(left / 1000));
      if (left === 0) return submit(true);
    }
    if (!locked) frame = requestAnimationFrame(tick);
  }

  function submit(timedOut = false) {
    if (locked) return;
    const q = queue[position];
    const text = input.value.trim();
    if (!timedOut && text === '') return; // пустой ответ не считаем
    locked = true;
    cancelAnimationFrame(frame);
    const given = timedOut && text === '' ? null : Number(text);
    const answer = {
      key: q.key,
      a: q.a,
      b: q.b,
      given,
      correct: given === q.a * q.b,
      ms: Math.round(performance.now() - shownAt),
      timedOut: timedOut && given === null,
      retry: Boolean(q.retry),
    };
    answers.push(answer);
    if (!answer.retry) marks[q.index] = answer.correct ? 'ok' : 'miss';
    options.onAnswer?.(q, answer);

    if (!answer.correct && hints) {
      // Ошибка: показываем приём, а вопрос вернётся через 2 вопроса.
      if (!q.retry) queue.splice(Math.min(position + 3, queue.length), 0, { ...q, retry: true });
      return showHint(q, given);
    }
    if (options.feedback) input.classList.add(answer.correct ? 'is-right' : 'is-wrong');
    setTimeout(next, options.feedback ? 350 : 120);
  }

  function showHint(q, given) {
    const hint = hintFor(q.a, q.b);
    input.classList.add('is-wrong');
    input.value = String(q.a * q.b);
    let dots = '';
    if (hint.array && hint.array.rows * hint.array.cols <= 120) {
      const { rows, cols, extra } = hint.array;
      dots = `<div class="array" style="--cols:${cols}" aria-hidden="true">${Array.from(
        { length: rows * cols },
        (_, i) => `<i class="${i >= (rows - extra) * cols ? 'extra' : ''}"></i>`,
      ).join('')}</div>`;
    }
    $('#hint').innerHTML = `
      <div class="hint">
        ${dots}
        <div class="hint__text">
          ${given !== null ? `<p class="small was">Твой ответ: <s>${esc(given)}</s></p>` : ''}
          <p class="label"><i>Приём</i> ${esc(hint.title)}</p>
          ${hint.lines.map((line) => `<p class="hint__formula">${esc(line)}</p>`).join('')}
          <p class="muted small">${esc(hint.text)}</p>
        </div>
      </div>
      <div class="row-actions"><span class="muted small">${q.retry ? '' : 'Этот пример вернётся через 2 вопроса'}</span>
      <button class="button button--bronze" id="got-it" type="button">Понятно <span class="arrow">→</span></button></div>`;
    $('#got-it').addEventListener('click', next, signal);
    $('#got-it').focus();
  }

  function next() {
    position += 1;
    if (position >= queue.length) return finish();
    show();
  }

  function finish() {
    listeners.abort();
    cancelAnimationFrame(frame);
    options.onFinish(answers, Date.now() - startedAt);
  }

  $('#form').addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      submit();
    },
    signal,
  );
  input.addEventListener(
    'input',
    () => {
      input.value = input.value.replace(/\D/g, '');
    },
    signal,
  );
  document.addEventListener(
    'keydown',
    (event) => {
      // Enter на самой кнопке «Понятно» и так нажмёт её — второй раз не переходим.
      if (event.key === 'Enter' && $('#got-it') && event.target !== $('#got-it')) {
        event.preventDefault();
        next();
      }
    },
    signal,
  );
  $$('#keypad .key').forEach((button) =>
    button.addEventListener(
      'click',
      () => {
        const key = button.dataset.key;
        if (key === 'ok') return $('#got-it') ? next() : submit();
        if (locked) return;
        input.value = key === 'del' ? input.value.slice(0, -1) : (input.value + key).slice(0, 3);
      },
      signal,
    ),
  );
  if (options.back) {
    $('#back').addEventListener(
      'click',
      (event) => {
        event.preventDefault();
        listeners.abort();
        cancelAnimationFrame(frame);
        options.back.onClick();
      },
      signal,
    );
  }

  show();
}
