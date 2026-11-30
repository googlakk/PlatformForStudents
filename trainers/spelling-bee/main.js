// SpellingBee: работа со страницей.
// Вся логика проверки слов — в logic.js, здесь только экраны, кнопки и озвучка.
import { speak, isSpeechSupported, loadVoices, rankVoices } from '../../src/shared/speech.js';
import { createAudioLibrary } from '../../src/shared/audio.js';
import { levels } from './words/levels.js';
import {
  collectWords,
  createRound,
  currentWord,
  recordResult,
  undoLast,
  summary,
  isCorrect,
  compareLetters,
  searchWords,
} from './logic.js';

// ---------- Элементы страницы ----------
const $ = (selector) => document.querySelector(selector);
const screens = {
  setup: $('#setup-screen'),
  training: $('#training-screen'),
  olympiad: $('#olympiad-screen'),
  list: $('#list-screen'),
  result: $('#result-screen'),
};

// ---------- Настройки (запоминаются в браузере) ----------
const SETTINGS_KEY = 'spelling-bee:settings';
const settings = {
  mode: 'training',
  level: levels[0].id,
  rounds: {}, // { [levelId]: string[] } — выбранные раунды
  count: 20,
  all: false,
  shuffle: true,
  voice: '',
  ...readSettings(),
};

function readSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Хранилище недоступно (например, приватный режим) — просто не запоминаем.
  }
}

// ---------- Озвучка: сначала готовый mp3, иначе голос браузера ----------
// Папка public/audio/spelling-bee/ после сборки лежит в корне сайта.
const audioBase = new URL('../../audio/spelling-bee/', window.location.href);
const audioLibraryPromise = createAudioLibrary(audioBase);
let browserVoices = [];

async function sayText(word, { slow = false } = {}) {
  const library = await audioLibraryPromise;
  if (library.has(word)) {
    try {
      await library.play(word, { rate: slow ? 0.7 : 1 });
      return;
    } catch {
      // Файл не загрузился — пробуем голос браузера.
    }
  }
  const voice = browserVoices.find((v) => v.name === settings.voice) ?? browserVoices[0] ?? null;
  await speak(word, { voice, rate: slow ? 0.55 : 0.85 }).catch(() => {
    // Озвучка не сработала — слово можно произнести вслух.
  });
}

async function setupSound() {
  const library = await audioLibraryPromise;
  const total = new Set(levels.flatMap((l) => collectWords(l).map((w) => w.word.toLowerCase())))
    .size;
  const status = $('#audio-status');
  status.textContent =
    library.size > 0
      ? `🎧 Британская озвучка ElevenLabs: ${library.size} из ${total} слов. Остальные озвучит браузер.`
      : '🎧 Готовые аудиофайлы ещё не загружены — слова озвучивает голос браузера (en-GB).';

  const select = $('#voice-select');
  if (!isSpeechSupported()) {
    select.disabled = true;
    $('#voice-warning').hidden = library.size > 0;
    return;
  }
  browserVoices = rankVoices(await loadVoices());
  select.innerHTML = '';
  for (const voice of browserVoices) {
    select.append(new Option(`${voice.name} (${voice.lang})`, voice.name));
  }
  if (browserVoices.length === 0) {
    select.append(new Option('Английские голоса не найдены', ''));
    select.disabled = true;
  }
  if (settings.voice && browserVoices.some((v) => v.name === settings.voice)) {
    select.value = settings.voice;
  }
  const hasBritish = browserVoices.some((v) => /en[-_]GB/i.test(v.lang));
  $('#voice-warning').hidden = hasBritish || library.size > 0;
  select.addEventListener('change', () => {
    settings.voice = select.value;
    saveSettings();
  });
}

$('#test-voice').addEventListener('click', () => sayText('Spelling Bee'));

// ---------- Экран настроек ----------
function renderLevels() {
  const group = $('#level-group');
  group.innerHTML = '';
  for (const level of levels) {
    const total = collectWords(level).length;
    const label = document.createElement('label');
    label.className = 'tile';
    label.innerHTML = `
      <input type="radio" name="level" value="${level.id}" />
      <span class="tile__icon" aria-hidden="true">${level.icon}</span>
      <strong>${level.title}</strong>
      <span class="muted">${total} слов</span>
    `;
    label.querySelector('input').checked = level.id === settings.level;
    group.append(label);
  }
}

function selectedLevel() {
  return levels.find((l) => l.id === settings.level) ?? levels[0];
}

function selectedRoundIds() {
  const level = selectedLevel();
  const saved = settings.rounds[level.id];
  const valid = (saved ?? []).filter((id) => level.rounds.some((r) => r.id === id));
  return valid.length > 0 ? valid : level.rounds.map((r) => r.id);
}

function renderRounds() {
  const level = selectedLevel();
  const chosen = selectedRoundIds();
  const group = $('#round-group');
  group.innerHTML = '';
  for (const round of level.rounds) {
    const label = document.createElement('label');
    label.className = 'chip';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = round.id;
    input.checked = chosen.includes(round.id);
    const text = document.createElement('span');
    text.textContent = `${round.title} · ${round.words.length}`;
    label.append(input, text);
    group.append(label);
  }
  updateRoundSummary();
}

function updateRoundSummary() {
  const count = collectWords(selectedLevel(), selectedRoundIds()).length;
  $('#round-summary').textContent = `Выбрано слов: ${count}`;
  $('#word-count').max = String(count);
}

function renderSetup() {
  document.querySelector(`input[name="mode"][value="${settings.mode}"]`).checked = true;
  renderLevels();
  renderRounds();
  $('#word-count').value = String(settings.count);
  $('#all-words').checked = settings.all;
  $('#shuffle').checked = settings.shuffle;
  updateModeOptions();
}

function updateModeOptions() {
  $('#round-options').hidden = settings.mode === 'list';
  $('#word-count').disabled = settings.all;
  $('#start-button').textContent = settings.mode === 'list' ? 'Открыть список' : 'Начать';
}

screens.setup.addEventListener('change', (event) => {
  const { name, value, checked, id } = event.target;
  if (name === 'mode') settings.mode = value;
  if (name === 'level') {
    settings.level = value;
    renderRounds();
  }
  if (event.target.closest('#round-group')) {
    const ids = [...document.querySelectorAll('#round-group input:checked')].map((i) => i.value);
    if (ids.length === 0) {
      event.target.checked = true; // хотя бы один раунд должен быть выбран
      return;
    }
    settings.rounds[settings.level] = ids;
    updateRoundSummary();
  }
  if (id === 'word-count') settings.count = Math.max(1, Number(value) || 1);
  if (id === 'all-words') settings.all = checked;
  if (id === 'shuffle') settings.shuffle = checked;
  updateModeOptions();
  saveSettings();
});

$('#start-button').addEventListener('click', () => {
  const words = collectWords(selectedLevel(), selectedRoundIds());
  if (settings.mode === 'list') {
    openList(words);
    return;
  }
  startRound(words, {
    count: settings.all ? words.length : settings.count,
    random: settings.shuffle,
  });
});

function showScreen(name) {
  window.speechSynthesis?.cancel();
  for (const [key, element] of Object.entries(screens)) {
    element.hidden = key !== name;
  }
}

for (const button of document.querySelectorAll('[data-action="stop"]')) {
  button.addEventListener('click', () => {
    if (round && round.results.length > 0 && screens.list.hidden) showResult();
    else showScreen('setup');
  });
}

// ---------- Раунд ----------
let round = null;
let lastRoundWords = [];
let lastRoundOptions = {};

function startRound(words, options) {
  lastRoundWords = words;
  lastRoundOptions = options;
  round = createRound(words, options);
  showScreen(settings.mode);
  showWord();
}

/** Полоска прогресса показывает, сколько слов уже отвечено. */
function updateProgressBar() {
  const bar = screens[settings.mode].querySelector('[data-progress-bar]');
  bar.style.width = `${(round.results.length / round.words.length) * 100}%`;
}

function updateProgress() {
  const total = round.words.length;
  const index = Math.min(round.index + 1, total);
  screens[settings.mode].querySelector('[data-progress]').textContent =
    `Слово ${index} из ${total}`;
  updateProgressBar();
}

function showWord() {
  const entry = currentWord(round);
  if (entry === null) {
    showResult();
    return;
  }
  updateProgress();

  if (settings.mode === 'training') {
    $('#answer-input').value = '';
    $('#answer-input').disabled = false;
    $('#answer-form').hidden = false;
    $('#feedback').hidden = true;
    $('#next-button').hidden = true;
    $('#hint').hidden = true;
    $('#hint').textContent = entry.translation || 'Перевода нет';
    $('#answer-input').focus();
    sayText(entry.word);
  } else {
    $('#olympiad-word').textContent = entry.word;
    $('#olympiad-translation').textContent = entry.translation;
    $('#olympiad-translation').hidden = true;
    $('#olympiad-score').textContent = String(summary(round).correct);
    $('#undo-button').disabled = round.results.length === 0;
  }
}

function sayCurrent(slow = false) {
  const entry = currentWord(round);
  if (entry) sayText(entry.word, { slow });
}

for (const button of document.querySelectorAll('[data-action="speak"]')) {
  button.addEventListener('click', () => sayCurrent());
}
for (const button of document.querySelectorAll('[data-action="speak-slow"]')) {
  button.addEventListener('click', () => sayCurrent(true));
}

// ---------- Режим тренировки ----------
$('#hint-button').addEventListener('click', () => {
  $('#hint').hidden = !$('#hint').hidden;
  $('#answer-input').focus();
});

$('#answer-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const answer = $('#answer-input').value;
  if (answer.trim() === '') return;

  const { word, translation } = currentWord(round);
  const correct = isCorrect(answer, word);
  recordResult(round, correct, answer.trim());
  updateProgressBar();

  $('#answer-input').disabled = true;
  $('#answer-form').hidden = true;
  const feedback = $('#feedback');
  feedback.hidden = false;
  feedback.innerHTML = '';
  if (correct) {
    feedback.className = 'feedback feedback--ok';
    feedback.append(`✓ Верно! `, strong(word));
  } else {
    feedback.className = 'feedback feedback--error';
    feedback.append(`✗ Ты написал «${answer.trim()}». Правильно: `, renderLetters(answer, word));
  }
  if (translation) {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = translation;
    feedback.append(note);
  }
  $('#next-button').hidden = false;
  $('#next-button').focus();
});

$('#next-button').addEventListener('click', showWord);

function strong(text) {
  const element = document.createElement('strong');
  element.textContent = text;
  return element;
}

/** Слово, в котором ошибочные буквы подсвечены. */
function renderLetters(answer, word) {
  const span = document.createElement('span');
  span.className = 'letters';
  for (const { letter, ok } of compareLetters(answer, word)) {
    const letterSpan = document.createElement('span');
    letterSpan.textContent = letter;
    if (!ok) letterSpan.className = 'letter--wrong';
    span.append(letterSpan);
  }
  return span;
}

// ---------- Режим олимпиады ----------
function verdict(correct) {
  if (!currentWord(round)) return;
  recordResult(round, correct);
  showWord();
}

for (const button of document.querySelectorAll('[data-verdict]')) {
  button.addEventListener('click', () => verdict(button.dataset.verdict === 'correct'));
}

$('#translation-button').addEventListener('click', toggleTranslation);
function toggleTranslation() {
  const element = $('#olympiad-translation');
  element.hidden = !element.hidden || element.textContent === '';
}

$('#undo-button').addEventListener('click', undo);
function undo() {
  if (undoLast(round)) showWord();
}

// Горячие клавиши для жюри.
document.addEventListener('keydown', (event) => {
  if (screens.olympiad.hidden || event.repeat) return;
  if (event.target.closest('input, select, textarea')) return;
  const actions = {
    ' ': () => sayCurrent(),
    1: () => verdict(true),
    2: () => verdict(false),
    t: toggleTranslation,
    е: toggleTranslation, // та же клавиша в русской раскладке
    z: undo,
    я: undo,
  };
  const action = actions[event.key.toLowerCase()];
  if (action) {
    event.preventDefault();
    action();
  }
});

// ---------- Список слов ----------
let listWords = [];

function openList(words) {
  round = null;
  listWords = words;
  const level = selectedLevel();
  const roundTitles = level.rounds
    .filter((r) => selectedRoundIds().includes(r.id))
    .map((r) => r.title);
  $('#list-title').textContent = `${level.title}: ${roundTitles.join(', ')}`;
  $('#list-search').value = '';
  renderList();
  showScreen('list');
  $('#list-search').focus();
}

function renderList() {
  const found = searchWords(listWords, $('#list-search').value);
  $('#list-count').textContent = `Слов: ${found.length}`;
  const list = $('#word-list');
  list.innerHTML = '';
  const fragment = document.createDocumentFragment();
  for (const { word, translation } of found) {
    const item = document.createElement('li');
    item.className = 'word-list__item';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-button';
    button.dataset.word = word;
    button.setAttribute('aria-label', `Произнести ${word}`);
    button.textContent = '🔊';
    const text = document.createElement('span');
    text.className = 'word-list__word';
    text.textContent = word;
    const note = document.createElement('span');
    note.className = 'muted';
    note.textContent = translation;
    item.append(button, text, note);
    fragment.append(item);
  }
  list.append(fragment);
}

$('#list-search').addEventListener('input', renderList);
$('#word-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-word]');
  if (button) sayText(button.dataset.word);
});

// ---------- Итоги ----------
function showResult() {
  const { correct, total, percent, mistakes } = summary(round);
  showScreen('result');
  $('#result-score').textContent = `${correct} из ${total}`;
  $('#result-percent').textContent = total > 0 ? `${percent}% верных ответов` : '';

  const block = $('#result-mistakes');
  block.innerHTML = '';
  $('#retry-mistakes').hidden = mistakes.length === 0;
  if (mistakes.length === 0) {
    if (total > 0) block.append(paragraph('🎉 Ни одной ошибки!'));
    return;
  }
  block.append(paragraph('Слова, которые стоит повторить:'));
  const list = document.createElement('ul');
  list.className = 'mistake-list';
  for (const { word, translation, answer } of mistakes) {
    const item = document.createElement('li');
    item.append(strong(word));
    if (translation) item.append(` — ${translation}`);
    if (answer) {
      const typed = document.createElement('span');
      typed.className = 'muted';
      typed.textContent = ` (было: ${answer})`;
      item.append(typed);
    }
    list.append(item);
  }
  block.append(list);
}

function paragraph(text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

$('#retry-mistakes').addEventListener('click', () => {
  const mistakes = summary(round).mistakes.map(({ word, translation }) => ({ word, translation }));
  startRound(mistakes, { random: true });
});
$('#restart-button').addEventListener('click', () => startRound(lastRoundWords, lastRoundOptions));
$('#settings-button').addEventListener('click', () => showScreen('setup'));

// ---------- Старт ----------
renderSetup();
setupSound();
