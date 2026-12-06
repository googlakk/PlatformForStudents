// Режим класса: от 2 до 10 игроков на одном экране (например, на проекторе).
//
// Числа вспыхивают у всех одновременно и с одной скоростью, но у каждого игрока
// свой пример: той же сложности или своей (кнопка ⚙ на плитке игрока).
// После показа каждый вписывает ответ и подтверждает его (Enter или «Готово»).
// Когда ответили все, ответы открываются сами; учитель может открыть их и раньше.
//
// Этапы: ready (ждём старта) → running (отсчёт и числа) → answer (ввод ответов) → reveal (итог).
import { generateExample, formatNumber, exampleLine, type Example } from '../logic/generator.ts';
import {
  describeDifficulty,
  difficultyOf,
  withDifficulty,
  type AnzanSettings,
  type Difficulty,
} from '../logic/settings.ts';
import {
  checkAnswer,
  everyoneAnswered,
  makePlayers,
  places,
  scoreRound,
  type Player,
  type Verdict,
} from '../logic/round.ts';
import { buildTimeline } from '../logic/timeline.ts';
import { $, $$, esc, isTyping, modalOpen, render } from './dom.ts';
import { runTimeline } from './flash.ts';
import { beep } from './sound.ts';
import { bindFullscreen, fullscreenButtonHtml } from './fullscreen.ts';
import { bindQuickControls, quickControlsHtml } from './quick-controls.ts';
import { bindNumpad, numpadHtml, touchFirst } from './numpad.ts';
import { editDifficulty } from './difficulty-dialog.ts';

type Phase = 'ready' | 'running' | 'answer' | 'reveal';

/** Пауза перед автоматическим показом ответов: последний игрок успевает увидеть «принято». */
const AUTO_REVEAL_MS = 700;

export interface ClassroomOptions {
  settings: AnzanSettings;
  names: string[];
  /** Своя сложность каждого игрока; null — «как у всех». */
  levels: (Difficulty | null)[];
  count: number;
  /** Сохранить общие настройки (их меняют быстрые кнопки на экране игры). */
  onSettings: (settings: AnzanSettings) => void;
  /** Сохранить сложность игроков. */
  onLevels: (levels: (Difficulty | null)[]) => void;
  onExit: () => void;
}

/** Показывает режим класса. Возвращает функцию «убрать» (таймеры и клавиши). */
export function startClassroom(options: ClassroomOptions): () => void {
  const { names, count, onExit } = options;
  let settings = options.settings;
  const levels: (Difficulty | null)[] = Array.from(
    { length: count },
    (_, i) => options.levels[i] ?? null,
  );
  let players: Player[] = makePlayers(count, names);
  let examples: Example[] = [];
  let confirmed: boolean[] = [];
  let phase: Phase = 'ready';
  let round = 0;
  let stopFlash: () => void = () => {};
  let autoReveal = 0;
  const touch = touchFirst();

  render(`
    <div class="playbar">
      <button class="back-link linklike" id="back">← Настройки <kbd>Esc</kbd></button>
      <span class="pill" title="Общая сложность">${esc(describeDifficulty(difficultyOf(settings)))}</span>
      <span class="pill" id="round">Пример 0</span>
      ${quickControlsHtml(settings)}
      <span class="playbar__spacer"></span>
      ${fullscreenButtonHtml()}
      <button class="button" id="reveal" disabled>Показать ответы</button>
      <button class="button button--bronze" id="start">Старт <kbd>Пробел</kbd></button>
    </div>
    <div class="arena arena--${count}">
      ${players
        .map(
          (_, i) => `
        <section class="card tile" data-i="${i}">
          <header class="tile__head">
            <b class="tile__name"></b>
            <button class="tile__level" type="button" data-level="${i}"></button>
            <span class="tile__place"></span>
            <span class="tile__points"></span>
          </header>
          <div class="stage__screen tile__screen is-idle"><span class="tile__ready">Готов</span></div>
        </section>`,
        )
        .join('')}
    </div>
    <div class="class-pad" hidden>${numpadHtml('Готово')}</div>
    <p class="muted small center class-hint">Пробел — старт. После показа каждый вписывает ответ и жмёт <kbd>Enter</kbd>. Когда ответят все, ответы откроются сами. ⚙ — своя сложность игрока.</p>`);

  const tiles = $$('.tile');
  const screens = tiles.map((tile) => $('.tile__screen', tile));
  const startButton = $<HTMLButtonElement>('#start');
  const revealButton = $<HTMLButtonElement>('#reveal');
  const pad = $('.class-pad');
  const quick = bindQuickControls(
    () => settings,
    (next) => {
      settings = next;
      options.onSettings(next);
    },
  );
  const stopFullscreen = bindFullscreen();

  const drawHeads = (): void => {
    const place = places(players);
    const between = phase === 'ready' || phase === 'reveal';
    tiles.forEach((tile, i) => {
      const player = players[i] as Player;
      const level = levels[i];
      $('.tile__name', tile).textContent = player.name;
      $('.tile__points', tile).textContent = `${player.points} очк.`;
      $('.tile__place', tile).textContent =
        phase === 'reveal' && player.points > 0 ? `${place[i]} место` : '';
      const button = $<HTMLButtonElement>('.tile__level', tile);
      // На плитке места мало: «⚙ ±2», полное описание — во всплывающей подсказке.
      button.textContent = level
        ? `⚙ ${describeDifficulty(level).replace(/ · |-значные/g, '')}`
        : '⚙';
      button.title = level
        ? `Своя сложность: ${describeDifficulty(level)}. Нажми, чтобы изменить`
        : 'Сложность как у всех';
      button.classList.toggle('is-custom', Boolean(level));
      button.disabled = !between;
    });
  };

  const setPhase = (next: Phase): void => {
    phase = next;
    startButton.disabled = next === 'running' || next === 'answer';
    revealButton.disabled = next !== 'answer';
    startButton.innerHTML =
      round === 0 ? 'Старт <kbd>Пробел</kbd>' : 'Следующий пример <kbd>Пробел</kbd>';
    quick.setEnabled(next === 'ready' || next === 'reveal');
    pad.hidden = !(touch && next === 'answer');
    drawHeads();
  };

  const showAll = (html: (i: number) => string, kind: string): void => {
    screens.forEach((screen, i) => {
      screen.className = `stage__screen tile__screen is-${kind}`;
      screen.innerHTML = html(i);
    });
  };

  const start = (): void => {
    if (phase === 'running' || phase === 'answer') return;
    round += 1;
    $('#round').textContent = `Пример ${round}`;
    // У каждого свой пример: по общим настройкам или по своей сложности.
    examples = players.map((_, i) => generateExample(withDifficulty(settings, levels[i])));
    confirmed = players.map(() => false);
    tiles.forEach((tile) => tile.classList.remove('is-ok', 'is-bad', 'is-locked'));
    setPhase('running');
    let shown = 0;
    stopFlash = runTimeline(buildTimeline(settings.count, settings.intervalMs), {
      countdown: (text) => {
        showAll(() => `<span class="countdown">${esc(text)}</span>`, 'countdown');
        if (settings.sound) beep('countdown');
      },
      number: (index) => {
        const alt = shown % 2 ? 'flash--alt' : '';
        showAll((i) => {
          const text = formatNumber(examples[i]?.numbers[index] ?? 0);
          return `<span class="flash ${alt}" style="--len:${text.length}">${text}</span>`;
        }, 'number');
        shown += 1;
        if (settings.sound) beep('number');
      },
      blank: () => showAll(() => '', 'blank'),
      done: askAnswers,
    });
  };

  // ---------- Ответы ----------
  let lastFocused: HTMLInputElement | null = null;
  const inputs = (): HTMLInputElement[] => $$<HTMLInputElement>('.tile__input');

  /** Игрок подтвердил ответ: поле замирает, курсор переходит к следующему, кто ещё не ответил. */
  const confirm = (i: number): void => {
    const input = inputs()[i];
    if (!input || phase !== 'answer' || input.value.trim() === '') return input?.focus();
    confirmed[i] = true;
    input.readOnly = true;
    tiles[i]?.classList.add('is-locked');
    const next = inputs().find((other, k) => !confirmed[k] && other !== input);
    if (next) next.focus();
    if (everyoneAnswered(confirmed)) {
      window.clearTimeout(autoReveal);
      autoReveal = window.setTimeout(reveal, AUTO_REVEAL_MS);
    }
  };

  /** Нажал на принятый ответ — можно исправить, пока ответы не открыты. */
  const unlock = (i: number): void => {
    const input = inputs()[i];
    if (!input || phase !== 'answer' || !confirmed[i]) return;
    window.clearTimeout(autoReveal);
    confirmed[i] = false;
    input.readOnly = false;
    tiles[i]?.classList.remove('is-locked');
    input.focus();
  };

  function askAnswers(): void {
    showAll(
      (i) =>
        `<input class="input tile__input" inputmode="${touch ? 'none' : 'numeric'}" enterkeyhint="done" autocomplete="off" placeholder="Ответ" aria-label="Ответ: ${esc(players[i]?.name)}" />
         <span class="tile__accepted" aria-hidden="true">✓ принято</span>`,
      'answer',
    );
    inputs().forEach((input, i) => {
      input.addEventListener('focus', () => (lastFocused = input));
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        confirm(i);
      });
      input.addEventListener('click', () => unlock(i));
    });
    setPhase('answer');
    inputs()[0]?.focus();
  }

  bindNumpad(
    pad,
    () => lastFocused,
    () => {
      const i = lastFocused ? inputs().indexOf(lastFocused) : -1;
      if (i >= 0) confirm(i);
    },
  );

  const reveal = (): void => {
    if (phase !== 'answer') return;
    window.clearTimeout(autoReveal);
    const values = inputs().map((input) => input.value);
    const verdicts: Verdict[] = examples.map((example, i) => checkAnswer(example, values[i] ?? ''));
    players = scoreRound(players, verdicts);
    screens.forEach((screen, i) => {
      const example = examples[i] as Example;
      const verdict = verdicts[i] as Verdict;
      tiles[i]?.classList.remove('is-locked');
      tiles[i]?.classList.add(verdict.correct ? 'is-ok' : 'is-bad');
      screen.className = 'stage__screen tile__screen is-result';
      screen.innerHTML = `
        <p class="tile__verdict">${verdict.correct ? 'Верно · +10' : verdict.given === null ? 'Нет ответа' : `Неверно: ${verdict.given}`}</p>
        <p class="tile__answer">${example.answer}</p>
        <p class="tile__example">${esc(exampleLine(example))}</p>`;
    });
    setPhase('reveal');
    startButton.focus();
  };

  // ---------- Сложность игрока ----------
  $('.arena').addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
    if (!button || button.disabled) return;
    const i = Number(button.dataset.level);
    void editDifficulty({
      name: players[i]?.name ?? '',
      base: settings,
      current: levels[i] ?? null,
    }).then((picked) => {
      if (picked === undefined) return;
      levels[i] = picked;
      options.onLevels([...levels]);
      drawHeads();
    });
  });

  const onKey = (event: KeyboardEvent): void => {
    if (modalOpen()) return;
    if (event.key === 'Escape') return exit();
    if (event.key === ' ' && !isTyping(event)) {
      event.preventDefault();
      start();
    }
  };

  function exit(): void {
    stopFlash();
    onExit();
  }

  $('#back').addEventListener('click', exit);
  startButton.addEventListener('click', start);
  revealButton.addEventListener('click', reveal);
  document.addEventListener('keydown', onKey);
  setPhase('ready');

  return () => {
    stopFlash();
    window.clearTimeout(autoReveal);
    stopFullscreen();
    document.removeEventListener('keydown', onKey);
  };
}
