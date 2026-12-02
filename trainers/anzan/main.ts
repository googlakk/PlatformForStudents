// Анзан — тренажёр №03: числа вспыхивают одно за другим, ученик считает в уме.
//
// Экраны:
//   home()     — настройки и выбор режима (этот файл);
//   solo()     — один ученик (этот файл);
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
import { canSpeak, describeSettings, plural, type AnzanSettings } from './logic/settings.ts';
import { checkAnswer, CLASS_PLAYERS } from './logic/round.ts';
import { buildTimeline } from './logic/timeline.ts';
import { $, $$, esc, isTyping, render } from './ui/dom.ts';
import { runTimeline } from './ui/flash.ts';
import { beep, canUseVoice, sayNumber, stopVoice } from './ui/sound.ts';
import { bindSettingsForm, settingsFormHtml } from './ui/settings-form.ts';
import { startClassroom } from './ui/classroom.ts';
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
  document.addEventListener('keydown', handler);
  cleanup.push(() => document.removeEventListener('keydown', handler));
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
          <ul class="stats">
            <li><b>${stats.rounds}</b>${plural(stats.rounds, ['пример', 'примера', 'примеров'])}</li>
            <li><b>${percent(stats.correct, stats.rounds)}</b>верно</li>
            <li><b>${stats.bestStreak}</b>лучшая серия</li>
          </ul>
          <button class="button button--bronze button--large wide" id="start-solo">Начать <span class="arrow">→</span></button>
        </article>
        <article class="card classcard">
          <p class="label"><i>III.</i> Режим класса</p>
          <p class="muted small">Для урока с проектором: до ${CLASS_PLAYERS.max} игроков на одном экране. Числа вспыхивают у всех одновременно, у каждого — свой пример той же сложности.</p>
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
    $('#names').innerHTML = Array.from(
      { length: state.playerCount },
      (_, i) =>
        `<input class="input input--name" name="player-${i}" maxlength="24" placeholder="Игрок ${i + 1}" value="${esc(state.playerNames[i] ?? '')}" aria-label="Имя игрока ${i + 1}" />`,
    ).join('');
  };
  drawNames();
  for (const radio of $$<HTMLInputElement>('input[name="players"]')) {
    radio.addEventListener('change', () => {
      state.playerCount = Number(radio.value);
      saveState(state);
      drawNames();
    });
  }
  $('#names').addEventListener('input', () => {
    state.playerNames = $$<HTMLInputElement>('#names input').map((input) => input.value.trim());
    saveState(state);
  });

  $('#start-solo').addEventListener('click', () => solo());
  $('#start-class').addEventListener('click', () => {
    leaveScreen();
    cleanup.push(
      startClassroom({
        settings: state.settings,
        names: state.playerNames.slice(0, state.playerCount),
        count: state.playerCount,
        onExit: home,
      }),
    );
  });
}

// =====================================================================
// Один ученик: отсчёт → числа → ответ → итог
// =====================================================================

let streak = 0;

function solo(example: Example = generateExample(state.settings)): void {
  leaveScreen();
  const settings: AnzanSettings = state.settings;
  const speakNumbers = settings.voice && canSpeak(settings) && canUseVoice();

  render(`
    <div class="playbar">
      <button class="back-link linklike" id="back">← Настройки <kbd>Esc</kbd></button>
      <span class="pill">${esc(describeSettings(settings))}</span>
      <span class="pill" title="Верных ответов подряд">Серия: <b class="hi">${streak}</b></span>
    </div>
    <section class="card stage stage--solo" id="stage" aria-live="off">
      <div class="stage__screen" id="screen"></div>
    </section>`);

  const screen = $('#screen');
  const back = (): void => home();
  $('#back').addEventListener('click', back);
  onKey((event) => {
    if (event.key === 'Escape') back();
  });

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
    done: () => askAnswer(example),
  });
  cleanup.push(stop);
}

function askAnswer(example: Example): void {
  const screen = $('#screen');
  screen.className = 'stage__screen is-answer';
  screen.innerHTML = `
    <form class="answer" id="answer" autocomplete="off">
      <label class="answer__label" for="answer-input">Сколько получилось?</label>
      <input class="input answer__input" id="answer-input" inputmode="numeric" enterkeyhint="done" aria-describedby="answer-hint" />
      <button class="button button--bronze button--large" type="submit">Проверить <span class="arrow">→</span></button>
      <p class="muted small" id="answer-hint">Нажми <kbd>Enter</kbd>, чтобы проверить.</p>
    </form>`;
  const input = $<HTMLInputElement>('#answer-input');
  input.focus();
  $('#answer').addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim() === '') return input.focus();
    showResult(example, input.value);
  });
}

function showResult(example: Example, raw: string): void {
  const verdict = checkAnswer(example, raw);
  streak = verdict.correct ? streak + 1 : 0;

  // Статистика тренажёра + общий прогресс платформы (серия дней на главной).
  state.stats.rounds += 1;
  if (verdict.correct) state.stats.correct += 1;
  state.stats.bestStreak = Math.max(state.stats.bestStreak, streak);
  saveState(state);
  const progress = loadProgress();
  markDay(progress);
  recordAnswer(progress, verdict.correct);
  saveProgress(progress);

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
        <button class="button button--bronze button--large" id="next">Следующий пример <kbd>Enter</kbd></button>
        <button class="button" id="again">Повторить этот же</button>
      </div>
    </div>`;
  $('#next').focus();
  $('#next').addEventListener('click', () => solo());
  $('#again').addEventListener('click', () => solo(example));
  $$('.playbar .hi').forEach((el) => (el.textContent = String(streak)));
  onKey((event) => {
    if (event.key === 'Enter' && !isTyping(event) && document.activeElement?.id !== 'again') {
      event.preventDefault();
      solo();
    }
  });
}

home();
