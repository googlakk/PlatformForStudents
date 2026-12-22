// Memory mee: экраны, кнопки и показ чисел. Вся логика цепочек — в logic.js.
import '../../src/shared/space.js';
import '../../src/shared/look.js';
import { rememberTrainer } from '../../src/shared/recent.ts';
import { loadProgress, saveProgress, markDay } from '../../src/shared/progress.js';
import { MODES, buildChain, show, walk } from './logic.js';

rememberTrainer('memory-mee'); // для карточки «Продолжить» на главной

const $ = (selector) => document.querySelector(selector);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- Настройки и рекорды (хранятся в браузере) ----------
const KEY = 'memory-mee:options';
const store = {
  get(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Хранилище недоступно (приватный режим) — просто не запоминаем.
    }
  },
};

const options = { op: 'pm', count: 5, speed: 1.2, digits: 1, ...store.get(KEY, {}) };
if (!MODES[options.op]) options.op = 'pm';
if (![1, 2].includes(options.digits)) options.digits = 1;

const state = { run: 0, running: false, seq: [], sum: 0, ok: 0, total: 0, streak: 0 };
const bestKey = () => `memory-mee:best-${options.op}`;

// ---------- Короткие сигналы ламп (WebAudio, без файлов) ----------
let audio = null;
function beep(freq, ms) {
  try {
    audio ??= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + ms / 1000);
  } catch {
    // Звука нет — игра работает и так.
  }
}

// ---------- Вывод ----------
function progressBar(share) {
  $('#mProg').style.width = `${Math.max(0, Math.min(1, share)) * 100}%`;
}

function message(text, className = 'msg') {
  const node = $('#mNum');
  node.className = `mee-num ${className}`;
  node.textContent = text;
}

function pop(node) {
  node.classList.remove('pop');
  void node.offsetWidth; // перезапуск анимации
  node.classList.add('pop');
}

function renderStats() {
  const stats = $('#mStats');
  stats.replaceChildren();
  const add = (label, value) => {
    const pill = document.createElement('span');
    pill.className = 'stat';
    const b = document.createElement('b');
    b.textContent = value;
    pill.append(`${label} `, b);
    stats.append(pill);
  };
  add('подряд', String(state.streak));
  add('верно', `${state.ok} из ${state.total}`);
  add('рекорд', String(store.get(bestKey(), 0)));
}

function setBusy(busy) {
  $('#mStage').classList.toggle('running', busy);
  $('#mOp').disabled = busy;
  $('#mDigits').disabled = busy;
}

function stop() {
  state.run += 1;
  state.running = false;
  setBusy(false);
  $('#mStartLabel').textContent = 'Старт';
}

function reset() {
  $('#mBeads').replaceChildren();
  $('#mInput').value = '';
  $('#mInput').disabled = true;
  $('#mCheck').disabled = true;
  $('#mVerdict').hidden = true;
  message('Нажмите «Старт»');
}

function setOp(mode) {
  stop();
  options.op = mode;
  store.set(KEY, options);
  state.streak = 0;
  progressBar(0);
  $('#mOp').value = mode;
  $('#mDesc').textContent = MODES[mode].desc;
  reset();
  renderStats();
}

// ---------- Настройки ----------
$('#mOp').addEventListener('change', (event) => setOp(event.target.value));
$('#mDigits').value = String(options.digits);
$('#mDigits').addEventListener('change', (event) => {
  options.digits = Number(event.target.value);
  store.set(KEY, options);
  reset();
});

function bindRange(id, field, format = (v) => v) {
  const input = $(id);
  const out = $(`${id}Out`);
  input.value = options[field];
  out.textContent = format(options[field]);
  input.addEventListener('input', () => {
    options[field] = Number(input.value);
    out.textContent = format(options[field]);
    store.set(KEY, options);
  });
}
bindRange('#mCount', 'count');
bindRange('#mSpeed', 'speed', (v) => `${String(v).replace('.', ',')} с`);

// ---------- Раунд: лампы, потом числа ----------
async function lights(alive) {
  const node = $('#mNum');
  node.className = 'mee-num lights';
  const lamps = document.createElement('span');
  lamps.className = 'lamps';
  lamps.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i += 1) lamps.append(document.createElement('i'));
  const label = document.createElement('span');
  label.className = 'lights-label';
  label.textContent = 'Приготовьтесь';
  node.replaceChildren(lamps, label);
  for (let k = 0; k < 3; k += 1) {
    await sleep(k ? 600 : 300);
    if (!alive()) return false;
    lamps.children[k].classList.add('red');
    beep(440, 90);
  }
  await sleep(700);
  if (!alive()) return false;
  for (const lamp of lamps.children) {
    lamp.classList.remove('red');
    lamp.classList.add('go');
  }
  label.textContent = 'Старт!';
  beep(880, 220);
  await sleep(550);
  return alive();
}

async function run() {
  state.run += 1;
  const id = state.run;
  const alive = () => id === state.run;
  const chain = buildChain(options);
  state.seq = chain.seq;
  state.sum = chain.sum;
  state.running = true;
  setBusy(true);
  $('#mStartLabel').textContent = 'Стоп';
  $('#mVerdict').hidden = true;
  $('#mInput').value = '';
  $('#mInput').disabled = true;
  $('#mCheck').disabled = true;
  const beads = $('#mBeads');
  beads.replaceChildren(...state.seq.map(() => document.createElement('i')));
  progressBar(0);
  if (!(await lights(alive))) return;

  const step = options.speed * 1000;
  const node = $('#mNum');
  for (let i = 0; i < state.seq.length; i += 1) {
    if (!alive()) return;
    node.className = 'mee-num num';
    node.textContent = show(state.seq[i], i);
    pop(node);
    beads.children[i].className = 'on';
    progressBar((i + 1) / state.seq.length);
    await sleep(step * 0.85);
    if (!alive()) return;
    node.textContent = ''; // короткая пустота: два одинаковых числа подряд видны как два
    await sleep(Math.min(160, step * 0.15));
  }
  if (!alive()) return;
  state.running = false;
  setBusy(false);
  $('#mStartLabel').textContent = 'Ещё раз';
  message('Сколько получилось?');
  $('#mInput').disabled = false;
  $('#mCheck').disabled = false;
  $('#mInput').focus();
}

// ---------- Проверка ответа ----------
function check(event) {
  event.preventDefault();
  const raw = $('#mInput').value.trim();
  if (raw === '' || $('#mInput').disabled) return;
  const answer = Number.parseInt(raw, 10);
  const ok = answer === state.sum;
  state.total += 1;
  if (ok) {
    state.ok += 1;
    state.streak += 1;
    if (state.streak > store.get(bestKey(), 0)) store.set(bestKey(), state.streak);
  } else {
    state.streak = 0;
  }
  // Занятие засчитано: продолжаем серию дней (счётчик слов не трогаем — тут не слова).
  saveProgress(markDay(loadProgress()));

  $('#mInput').disabled = true;
  $('#mCheck').disabled = true;
  // Шаг за шагом: 12 → +5 = 17 → ×2 = 34 …
  const chips = walk(state.seq).map(({ step, total }, i) => {
    const chip = document.createElement('span');
    chip.className = 'st';
    if (i === 0) {
      chip.textContent = String(total);
    } else {
      const result = document.createElement('i');
      result.textContent = `= ${total}`;
      chip.append(`${step.op}${step.n} `, result);
    }
    return chip;
  });
  const verdict = $('#mVerdict');
  verdict.hidden = false;
  verdict.className = `verdict${ok ? '' : ' miss'}`;
  const title = document.createElement('strong');
  title.textContent = ok ? 'Верно!' : `Ответ ${state.sum}, а у вас ${answer}`;
  const steps = document.createElement('div');
  steps.className = 'steps';
  steps.append(...chips);
  verdict.replaceChildren(title, steps);

  const node = $('#mNum');
  node.className = `mee-num res ${ok ? 'ok' : 'bad'}`;
  const caption = document.createElement('small');
  caption.textContent = ok ? 'Верно' : 'Правильный ответ';
  node.replaceChildren(caption, String(state.sum));
  pop(node);
  renderStats();
  $('#mStart').focus();
}

$('#mStart').addEventListener('click', () => {
  if (state.running) {
    stop();
    message('Остановлено');
  } else {
    run();
  }
});
$('#mForm').addEventListener('submit', check);
$('#mInput').addEventListener('input', (event) => {
  event.target.value = event.target.value.replace(/\D/g, '');
});

// Пробел — старт, когда ответ не вводится.
document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.repeat) return;
  if (event.target.closest('input, button, a, select, summary')) return;
  if ($('#mInput').disabled) {
    event.preventDefault();
    $('#mStart').click();
  }
});

setOp(options.op);
