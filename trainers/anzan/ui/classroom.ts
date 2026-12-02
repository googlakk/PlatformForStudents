// Режим класса: от 2 до 6 игроков на одном экране (например, на проекторе).
//
// Числа вспыхивают у всех одновременно и с одной скоростью, но у каждого игрока
// свой пример той же сложности, — подглядеть ответ у соседа не получится.
// После показа каждый вписывает ответ в своё поле, учитель нажимает «Показать ответы».
//
// Этапы: ready (ждём старта) → running (отсчёт и числа) → answer (ввод ответов) → reveal (итог).
import { generateExample, formatNumber, exampleLine, type Example } from '../logic/generator.ts';
import { describeSettings, type AnzanSettings } from '../logic/settings.ts';
import {
  checkAnswer,
  makePlayers,
  places,
  scoreRound,
  type Player,
  type Verdict,
} from '../logic/round.ts';
import { buildTimeline } from '../logic/timeline.ts';
import { $, $$, esc, isTyping, render } from './dom.ts';
import { runTimeline } from './flash.ts';
import { beep } from './sound.ts';

type Phase = 'ready' | 'running' | 'answer' | 'reveal';

export interface ClassroomOptions {
  settings: AnzanSettings;
  names: string[];
  count: number;
  onExit: () => void;
}

/** Показывает режим класса. Возвращает функцию «убрать» (таймеры и клавиши). */
export function startClassroom({ settings, names, count, onExit }: ClassroomOptions): () => void {
  let players: Player[] = makePlayers(count, names);
  let examples: Example[] = [];
  let phase: Phase = 'ready';
  let round = 0;
  let stopFlash: () => void = () => {};

  render(`
    <div class="playbar">
      <button class="back-link linklike" id="back">← Настройки <kbd>Esc</kbd></button>
      <span class="pill">${esc(describeSettings(settings))}</span>
      <span class="pill" id="round">Пример 0</span>
      <span class="playbar__spacer"></span>
      <button class="button" id="reveal" disabled>Показать ответы</button>
      <button class="button button--bronze" id="start">Старт <kbd>Пробел</kbd></button>
    </div>
    <div class="arena arena--${count}">
      ${players
        .map(
          (_, i) => `
        <section class="card tile" data-i="${i}">
          <header class="tile__head"><b class="tile__name"></b><span class="tile__place"></span><span class="tile__points"></span></header>
          <div class="stage__screen tile__screen is-idle"><span class="tile__ready">Готов</span></div>
        </section>`,
        )
        .join('')}
    </div>
    <p class="muted small center class-hint">Пробел — старт. После показа каждый вписывает свой ответ; <kbd>Enter</kbd> переходит к следующему полю.</p>`);

  const tiles = $$('.tile');
  const screens = tiles.map((tile) => $('.tile__screen', tile));
  const startButton = $<HTMLButtonElement>('#start');
  const revealButton = $<HTMLButtonElement>('#reveal');

  const drawHeads = (): void => {
    const place = places(players);
    tiles.forEach((tile, i) => {
      const player = players[i] as Player;
      $('.tile__name', tile).textContent = player.name;
      $('.tile__points', tile).textContent = `${player.points} очк.`;
      $('.tile__place', tile).textContent =
        phase === 'reveal' && player.points > 0 ? `${place[i]} место` : '';
    });
  };

  const setPhase = (next: Phase): void => {
    phase = next;
    startButton.disabled = next === 'running' || next === 'answer';
    revealButton.disabled = next !== 'answer';
    startButton.innerHTML =
      round === 0 ? 'Старт <kbd>Пробел</kbd>' : 'Следующий пример <kbd>Пробел</kbd>';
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
    examples = players.map(() => generateExample(settings));
    tiles.forEach((tile) => tile.classList.remove('is-ok', 'is-bad'));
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

  function askAnswers(): void {
    showAll(
      (i) =>
        `<input class="input tile__input" inputmode="numeric" enterkeyhint="next" autocomplete="off" placeholder="Ответ" aria-label="Ответ: ${esc(players[i]?.name)}" />`,
      'answer',
    );
    const inputs = $$<HTMLInputElement>('.tile__input');
    inputs.forEach((input, i) => {
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const next = inputs[i + 1];
        if (next) next.focus();
        else reveal();
      });
    });
    inputs[0]?.focus();
    setPhase('answer');
  }

  const reveal = (): void => {
    if (phase !== 'answer') return;
    const inputs = $$<HTMLInputElement>('.tile__input');
    const verdicts: Verdict[] = examples.map((example, i) =>
      checkAnswer(example, inputs[i]?.value ?? ''),
    );
    players = scoreRound(players, verdicts);
    screens.forEach((screen, i) => {
      const example = examples[i] as Example;
      const verdict = verdicts[i] as Verdict;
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

  const onKey = (event: KeyboardEvent): void => {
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
    document.removeEventListener('keydown', onKey);
  };
}
