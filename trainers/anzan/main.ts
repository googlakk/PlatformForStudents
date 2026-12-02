// Анзан — тренажёр №03: числа вспыхивают одно за другим, ученик считает в уме.
//
// Экраны:
//   home()     — настройки и выбор режима (этот файл);
//   solo()     — один ученик, по одному примеру или серией из N (этот файл);
//   summary()  — итог серии: сколько верно и за какое время (этот файл);
//   classroom  — режим класса: несколько игроков на одном экране (ui/classroom.ts).
//
// Где что лежит:
//   logic/   — расчёты без страницы: генератор примеров, настройки, очки, расписание показа;
//   ui/      — части экрана;
//   store.ts — сохранение настроек и статистики в браузере.
// Логика перенесена из проекта memoreMee и переписана на TypeScript с тестами (tests/anzan.test.ts).
import '../../src/shared/space.js';
import { rememberTrainer } from '../../src/shared/recent.ts';
import { loadProgress, saveProgress, markDay, recordAnswer } from '../../src/shared/progress.js';
import {
  generateExample,
  exampleLine,
  formatNumber,
  runningTotals,
  type Example,
} from './logic/generator.ts';
import {
  canSpeak,
  describeDifficulty,
  describeSettings,
  difficultyOf,
  plural,
  type AnzanSettings,
} from './logic/settings.ts';
import { checkAnswer, CLASS_PLAYERS } from './logic/round.ts';
import { buildTimeline } from './logic/timeline.ts';
import {
  formatDuration,
  summarizeSeries,
  SERIES_LENGTHS,
  type SeriesAnswer,
} from './logic/series.ts';
import { $, $$, esc, isTyping, modalOpen, render } from './ui/dom.ts';
import { runTimeline } from './ui/flash.ts';
import { beep, canUseVoice, sayNumber, stopVoice } from './ui/sound.ts';
import { bindSettingsForm, settingsFormHtml } from './ui/settings-form.ts';
import { startClassroom } from './ui/classroom.ts';
import { editDifficulty } from './ui/difficulty-dialog.ts';
import { bindFullscreen, fullscreenButtonHtml } from './ui/fullscreen.ts';
import { bindQuickControls, quickControlsHtml } from './ui/quick-controls.ts';
import { bindNumpad, numpadHtml, touchFirst } from './ui/numpad.ts';
import { loadState, saveState } from './store.ts';

rememberTrainer('anzan'); // для карточки «Продолжить» на главной

const state = loadState();

/** Что нужно убрать при уходе с экрана: таймеры показа, обработчики клавиш. */
let cleanup: Array<() => void> = [];
function leaveScreen(): void {
  cleanup.forEach((fn) => fn());
  cleanup = [];
  stopVoice();
}

/** Обработчик клавиш, который сам снимется при смене экрана. */
function onKey(handler: (event: KeyboardEvent) => void): void {
  const guarded = (event: KeyboardEvent): void => {
    if (!modalOpen()) handler(event); // клавиши в окне сложности игрока — для окна
  };
  document.addEventListener('keydown', guarded);
  cleanup.push(() => document.removeEventListener('keydown', guarded));
}

function percent(part: number, total: number): string {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : '—';
}

// =====================================================================
// Главный экран: настройки и выбор режима
// =====================================================================
function home(): void {
  leaveScreen();
  const { stats } = state;
  render(`
    <a class="back-link" href="../../">← Все тренажёры</a>
    <div class="title-row">
      <span class="tag">Тренажёр №03 · Ментальная арифметика</span>
      <h1 class="page-title">Анзан</h1>
      <p class="muted">Числа вспыхивают на экране одно за другим. Считай в уме и назови сумму. Тренирует внимание, память и скорость счёта.</p>
    </div>
    <div class="anzan-grid">
      <section class="card">
        <p class="label"><i>I.</i> Настройки</p>
        ${settingsFormHtml(state.settings)}
      </section>
      <aside class="side">
        <article class="card hero">
          <img class="hero__ornament" src="../../brand/ornament-unity.svg" alt="" />
          <p class="label"><i>II.</i> Один ученик</p>
          <p class="summary" id="summary">${esc(describeSettings(state.settings))}</p>
          <div class="players-count series-pick">
            <span>Серия</span>
            <div class="chips">
              ${SERIES_LENGTHS.map(
                (n) =>
                  `<label class="chip chip--wide"><input type="radio" name="series" value="${n}" ${n === state.seriesLength ? 'checked' : ''} /><span>${n === 1 ? 'нет' : n}</span></label>`,
              ).join('')}
            </div>
          </div>
          <p class="muted small series-note" id="series-note"></p>
          <ul class="stats">
            <li><b>${stats.rounds}</b>${plural(stats.rounds, ['пример', 'примера', 'примеров'])}</li>
            <li><b>${percent(stats.correct, stats.rounds)}</b>верно</li>
            <li><b>${stats.bestStreak}</b>лучшая серия</li>
          </ul>
          <button class="button button--bronze button--large wide" id="start-solo">Начать <span class="arrow">→</span></button>
        </article>
        <article class="card classcard">
          <p class="label"><i>III.</i> Режим класса</p>
          <p class="muted small">Для урока с проектором: до ${CLASS_PLAYERS.max} игроков на одном экране. Числа вспыхивают у всех одновременно, у каждого — свой пример. ⚙ рядом с именем — своя сложность игрока.</p>
          <div class="players-count">
            <span>Игроков</span>
            <div class="chips">
              ${Array.from(
                { length: CLASS_PLAYERS.max - CLASS_PLAYERS.min + 1 },
                (_, i) => i + CLASS_PLAYERS.min,
              )
                .map(
                  (n) =>
                    `<label class="chip"><input type="radio" name="players" value="${n}" ${n === state.playerCount ? 'checked' : ''} /><span>${n}</span></label>`,
                )
                .join('')}
            </div>
          </div>
          <div class="names" id="names"></div>
          <button class="button wide" id="start-class">Начать игру класса <span class="arrow">→</span></button>
        </article>
      </aside>
    </div>`);

  const form = $<HTMLFormElement>('#settings');
  bindSettingsForm(form, state.settings, (settings) => {
    state.settings = settings;
    saveState(state);
    $('#summary').textContent = describeSettings(settings);
  });
  if (!canUseVoice()) {
    const voice = $<HTMLInputElement>('input[name="voice"]', form);
    voice.disabled = true;
    voice.checked = false;
  }

  const drawNames = (): void => {
    $('#names').innerHTML = Array.from({ length: state.playerCount }, (_, i) => {
      const level = state.playerLevels[i];
      return `<div class="name-row">
          <input class="input input--name" name="player-${i}" maxlength="24" placeholder="Игрок ${i + 1}" value="${esc(state.playerNames[i] ?? '')}" aria-label="Имя игрока ${i + 1}" />
          <button type="button" class="level-btn ${level ? 'is-custom' : ''}" data-level="${i}" title="Сложность игрока ${i + 1}">⚙ ${level ? esc(describeDifficulty(level)) : 'как у всех'}</button>
        </div>`;
    }).join('');
  };
  drawNames();
  $('#names').addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
    if (!button) return;
    const i = Number(button.dataset.level);
    void editDifficulty({
      name: state.playerNames[i] || `Игрок ${i + 1}`,
      base: state.settings,
      current: state.playerLevels[i] ?? null,
    }).then((picked) => {
      if (picked === undefined) return;
      state.playerLevels[i] = picked;
      saveState(state);
      drawNames();
    });
  });

  const drawSeriesNote = (): void => {
    $('#series-note').textContent =
      state.seriesLength > 1
        ? `${state.seriesLength} примеров подряд, в конце — итог: сколько верно и за какое время.`
        : 'Примеры идут один за другим, пока не остановишься.';
  };
  drawSeriesNote();
  for (const radio of $$<HTMLInputElement>('input[name="series"]')) {
    radio.addEventListener('change', () => {
      state.seriesLength = Number(radio.value);
      saveState(state);
      drawSeriesNote();
    });
  }
  for (const radio of $$<HTMLInputElement>('input[name="players"]')) {
    radio.addEventListener('change', () => {
      state.playerCount = Number(radio.value);
      saveState(state);
      drawNames();
    });
  }
  $('#names').addEventListener('input', () => {
    // Имена дальше видимых игроков не стираем: вернул 6 игроков — имена на месте.
    $$<HTMLInputElement>('#names input').forEach((input, i) => {
      state.playerNames[i] = input.value.trim();
    });
    saveState(state);
  });

  $('#start-solo').addEventListener('click', startSolo);
  $('#start-class').addEventListener('click', () => {
    leaveScreen();
    cleanup.push(
      startClassroom({
        settings: state.settings,
        names: state.playerNames.slice(0, state.playerCount),
        levels: state.playerLevels.slice(0, state.playerCount),
        count: state.playerCount,
        onSettings: (settings) => {
          state.settings = settings;
          saveState(state);
        },
        onLevels: (levels) => {
          levels.forEach((level, i) => (state.playerLevels[i] = level));
          saveState(state);
        },
        onExit: home,
      }),
    );
  });
}

// =====================================================================
// Один ученик: отсчёт → числа → ответ → итог (в серии — до итога серии)
// =====================================================================

let streak = 0;

/** Идущая серия; null — примеры без серии. */
interface Series {
  length: number;
  answers: SeriesAnswer[];
  /** Когда начался первый пример (performance.now()). */
  startedAt: number;
}
let series: Series | null = null;

function startSolo(): void {
  series =
    state.seriesLength > 1
      ? { length: state.seriesLength, answers: [], startedAt: performance.now() }
      : null;
  solo();
}

/** Верхняя полоса экрана ученика: выход, сложность, прогресс, быстрые настройки, полный экран. */
function soloBar(settings: AnzanSettings): string {
  const progress = series
    ? `<span class="pill" title="Пример в серии">Пример <b class="hi">${Math.min(series.answers.length + 1, series.length)}</b> из ${series.length}</span>`
    : `<span class="pill" title="Верных ответов подряд">Серия: <b class="hi" id="streak">${streak}</b></span>`;
  return `
    <div class="playbar">
      <button class="back-link linklike" id="back">← Настройки <kbd>Esc</kbd></button>
      <span class="pill">${esc(describeDifficulty(difficultyOf(settings)))}</span>
      ${progress}
      ${quickControlsHtml(settings)}
      <span class="playbar__spacer"></span>
      ${fullscreenButtonHtml()}
    </div>`;
}

function solo(example: Example = generateExample(state.settings)): void {
  leaveScreen();
  const settings: AnzanSettings = state.settings;
  const speakNumbers = settings.voice && canSpeak(settings) && canUseVoice();

  render(`
    ${soloBar(settings)}
    <section class="card stage stage--solo" id="stage" aria-live="off">
      <div class="stage__screen" id="screen"></div>
    </section>`);

  const screen = $('#screen');
  $('#back').addEventListener('click', home);
  onKey((event) => {
    if (event.key === 'Escape') home();
  });
  cleanup.push(bindFullscreen());
  // Скорость и количество меняются между примерами: пока числа горят, кнопки выключены.
  const quick = bindQuickControls(
    () => state.settings,
    (next) => {
      state.settings = next;
      saveState(state);
    },
  );
  quick.setEnabled(false);

  const show = (html: string, kind: string): void => {
    screen.className = `stage__screen is-${kind}`;
    screen.innerHTML = html;
  };

  let shown = 0;
  const stop = runTimeline(buildTimeline(example.numbers.length, settings.intervalMs), {
    countdown: (text) => {
      show(`<span class="countdown">${esc(text)}</span>`, 'countdown');
      if (settings.sound) beep('countdown');
    },
    number: (index) => {
      const n = example.numbers[index] ?? 0;
      const text = formatNumber(n);
      // Цвет чередуется, чтобы два одинаковых числа подряд не слились.
      show(
        `<span class="flash ${shown % 2 ? 'flash--alt' : ''}" style="--len:${text.length}">${text}</span>`,
        'number',
      );
      shown += 1;
      if (speakNumbers) sayNumber(n);
      else if (settings.sound) beep('number');
    },
    blank: () => show('', 'blank'),
    done: () => {
      quick.setEnabled(true);
      askAnswer(example);
    },
  });
  cleanup.push(stop);
}

function askAnswer(example: Example): void {
  const touch = touchFirst();
  const screen = $('#screen');
  screen.className = `stage__screen is-answer ${touch ? 'has-numpad' : ''}`;
  // На сенсорном экране системная клавиатура не открывается (inputmode="none"): есть своя, крупная.
  screen.innerHTML = `
    <form class="answer" id="answer" autocomplete="off">
      <label class="answer__label" for="answer-input">Сколько получилось?</label>
      <input class="input answer__input" id="answer-input" inputmode="${touch ? 'none' : 'numeric'}" enterkeyhint="done" aria-describedby="answer-hint" />
      <button class="button button--bronze button--large answer__submit" type="submit">Проверить <span class="arrow">→</span></button>
      <p class="muted small answer__hint" id="answer-hint">Нажми <kbd>Enter</kbd>, чтобы проверить.</p>
      ${numpadHtml()}
    </form>`;
  const form = $<HTMLFormElement>('#answer');
  const input = $<HTMLInputElement>('#answer-input');
  const askedAt = performance.now();
  input.focus();
  bindNumpad(
    form,
    () => input,
    () => form.requestSubmit(),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim() === '') return input.focus();
    showResult(example, input.value, performance.now() - askedAt);
  });
}

function showResult(example: Example, raw: string, answerMs: number): void {
  const verdict = checkAnswer(example, raw);
  streak = verdict.correct ? streak + 1 : 0;
  series?.answers.push({ example, verdict, answerMs });
  const seriesDone = series !== null && series.answers.length >= series.length;

  // Статистика тренажёра + общий прогресс платформы (серия дней на главной).
  state.stats.rounds += 1;
  if (verdict.correct) state.stats.correct += 1;
  state.stats.bestStreak = Math.max(state.stats.bestStreak, streak);
  saveState(state);
  const progress = loadProgress();
  markDay(progress);
  recordAnswer(progress, verdict.correct);
  saveProgress(progress);

  const next = seriesDone
    ? 'Итог серии'
    : series
      ? `Дальше · ${series.answers.length + 1} из ${series.length}`
      : 'Следующий пример';
  const totals = runningTotals(example.numbers);
  const screen = $('#screen');
  screen.className = `stage__screen is-result ${verdict.correct ? 'is-ok' : 'is-bad'}`;
  screen.innerHTML = `
    <div class="result">
      <p class="result__verdict">${verdict.correct ? 'Верно!' : 'Неверно'}</p>
      <p class="result__answer">${example.answer}</p>
      ${verdict.correct ? '' : `<p class="muted">Твой ответ: <b>${esc(verdict.given ?? raw)}</b></p>`}
      <details class="result__example">
        <summary>Показать пример</summary>
        <p class="example-line">${esc(exampleLine(example))}</p>
        <ol class="chain">${example.numbers
          .map((n, i) => `<li><span>${formatNumber(n)}</span><em>${totals[i]}</em></li>`)
          .join('')}</ol>
        <p class="muted small">Под каждым числом — сумма на этом шаге. Так видно, где сбился счёт.</p>
      </details>
      <div class="result__actions">
        <button class="button button--bronze button--large" id="next">${next} <kbd>Enter</kbd></button>
        ${series ? '' : '<button class="button" id="again">Повторить этот же</button>'}
      </div>
    </div>`;
  const goNext = (): void => (seriesDone ? summary() : solo());
  $('#next').focus();
  $('#next').addEventListener('click', goNext);
  document.querySelector('#again')?.addEventListener('click', () => solo(example));
  const streakPill = document.querySelector('#streak');
  if (streakPill) streakPill.textContent = String(streak);
  onKey((event) => {
    if (event.key === 'Enter' && !isTyping(event) && document.activeElement?.id !== 'again') {
      event.preventDefault();
      goNext();
    }
  });
}

// =====================================================================
// Итог серии
// =====================================================================
function summary(): void {
  if (!series) return home();
  leaveScreen();
  const done = series;
  const result = summarizeSeries(done.answers, performance.now() - done.startedAt);
  series = null;

  render(`
    <div class="playbar">
      <button class="back-link linklike" id="back">← Настройки <kbd>Esc</kbd></button>
      <span class="playbar__spacer"></span>
      ${fullscreenButtonHtml()}
    </div>
    <section class="card summary-card">
      <img class="hero__ornament" src="../../brand/ornament-unity.svg" alt="" />
      <p class="label">Итог серии</p>
      <p class="summary-card__score"><b>${result.correct}</b> из ${result.total} <span>верно</span></p>
      <ul class="stats summary-card__stats">
        <li><b>${result.percent}%</b>точность</li>
        <li><b>${formatDuration(result.totalMs)}</b>вся серия</li>
        <li><b>${formatDuration(result.averageAnswerMs)}</b>в среднем на ответ</li>
      </ul>
      <ol class="summary-list">
        ${done.answers
          .map(
            ({ example, verdict, answerMs }) => `
          <li class="${verdict.correct ? 'is-ok' : 'is-bad'}">
            <span class="summary-list__mark" aria-label="${verdict.correct ? 'верно' : 'неверно'}">${verdict.correct ? '✓' : '✗'}</span>
            <span class="summary-list__line">${esc(exampleLine(example))}</span>
            <span class="summary-list__given">${verdict.correct ? '' : `твой ответ ${esc(verdict.given ?? '—')}`}</span>
            <span class="summary-list__time">${formatDuration(answerMs)}</span>
          </li>`,
          )
          .join('')}
      </ol>
      <div class="result__actions">
        <button class="button button--bronze button--large" id="again-series">Ещё серия <kbd>Enter</kbd></button>
        <button class="button" id="to-settings">К настройкам</button>
      </div>
    </section>`);

  cleanup.push(bindFullscreen());
  $('#back').addEventListener('click', home);
  $('#to-settings').addEventListener('click', home);
  $('#again-series').addEventListener('click', startSolo);
  $('#again-series').focus();
  onKey((event) => {
    if (event.key === 'Escape') home();
    if (event.key === 'Enter' && document.activeElement?.id !== 'to-settings') {
      event.preventDefault();
      startSolo();
    }
  });
}

home();
