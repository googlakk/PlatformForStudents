// SpellingBee: работа со страницей.
// Вся логика проверки слов — в logic.js, здесь только показ экранов и кнопки.
import { speak, isSpeechSupported } from '../../src/shared/speech.js';
import { levels } from './words/levels.js';
import {
  createRound,
  currentWord,
  recordResult,
  summary,
  isCorrect,
  compareLetters,
} from './logic.js';

// ---------- Элементы страницы ----------
const screens = {
  setup: document.querySelector('#setup-screen'),
  training: document.querySelector('#training-screen'),
  olympiad: document.querySelector('#olympiad-screen'),
  result: document.querySelector('#result-screen'),
};
const levelGroup = document.querySelector('#level-group');
const wordCountInput = document.querySelector('#word-count');
const answerForm = document.querySelector('#answer-form');
const answerInput = document.querySelector('#answer-input');
const feedback = document.querySelector('#feedback');
const nextButton = document.querySelector('#next-button');
const olympiadWord = document.querySelector('#olympiad-word');

// ---------- Состояние ----------
let mode = 'training';
let round = null;

// ---------- Экран настроек ----------
if (!isSpeechSupported()) {
  document.querySelector('#speech-warning').hidden = false;
}

levels.forEach((level, i) => {
  const label = document.createElement('label');
  label.className = 'choice';
  label.innerHTML = `
    <input type="radio" name="level" value="${level.id}" ${i === 0 ? 'checked' : ''} />
    <span><strong>${level.title}</strong><span class="muted">${level.words.length} слов</span></span>
  `;
  levelGroup.append(label);
});

document.querySelector('#start-button').addEventListener('click', startRound);
document.querySelector('#restart-button').addEventListener('click', () => showScreen('setup'));

function showScreen(name) {
  for (const [key, element] of Object.entries(screens)) {
    element.hidden = key !== name;
  }
}

function startRound() {
  mode = document.querySelector('input[name="mode"]:checked').value;
  const levelId = document.querySelector('input[name="level"]:checked').value;
  const level = levels.find((l) => l.id === levelId);
  const count = Math.max(1, Number(wordCountInput.value) || level.words.length);

  round = createRound(level.words, count);
  showScreen(mode);
  showWord();
}

// ---------- Общее для обоих режимов ----------
function showWord() {
  const word = currentWord(round);
  if (word === null) {
    showResult();
    return;
  }

  const progress = `Слово ${round.index + 1} из ${round.words.length}`;
  screens[mode].querySelector('[data-progress]').textContent = progress;

  if (mode === 'training') {
    answerInput.value = '';
    answerInput.disabled = false;
    feedback.hidden = true;
    nextButton.hidden = true;
    answerForm.hidden = false;
    answerInput.focus();
    sayWord();
  } else {
    olympiadWord.textContent = word;
  }
}

function sayWord(rate) {
  speak(currentWord(round), { rate }).catch(() => {
    // Озвучка не сработала — ничего страшного, слово можно произнести вслух.
  });
}

for (const button of document.querySelectorAll('[data-action="speak"]')) {
  button.addEventListener('click', () => sayWord());
}
document.querySelector('[data-action="speak-slow"]').addEventListener('click', () => sayWord(0.5));

// ---------- Режим тренировки ----------
answerForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const answer = answerInput.value;
  if (answer.trim() === '') return;

  const word = currentWord(round);
  const correct = isCorrect(answer, word);
  recordResult(round, correct, answer);

  answerInput.disabled = true;
  answerForm.hidden = true;
  feedback.hidden = false;
  if (correct) {
    feedback.className = 'feedback feedback--ok';
    feedback.textContent = `✓ Верно! ${word}`;
  } else {
    feedback.className = 'feedback feedback--error';
    feedback.innerHTML = '';
    feedback.append(`✗ Ты написал «${answer.trim()}». Правильно: `, renderLetters(answer, word));
  }
  nextButton.hidden = false;
  nextButton.focus();
});

nextButton.addEventListener('click', showWord);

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
for (const button of document.querySelectorAll('[data-verdict]')) {
  button.addEventListener('click', () => {
    recordResult(round, button.dataset.verdict === 'correct');
    showWord();
  });
}

// ---------- Итоги ----------
function showResult() {
  const { correct, total, mistakes } = summary(round);
  showScreen('result');
  document.querySelector('#result-score').textContent = `${correct} из ${total}`;

  const mistakesBlock = document.querySelector('#result-mistakes');
  mistakesBlock.innerHTML = '';
  if (mistakes.length > 0) {
    const title = document.createElement('p');
    title.textContent = 'Слова, которые стоит повторить:';
    const list = document.createElement('ul');
    for (const { word } of mistakes) {
      const item = document.createElement('li');
      item.textContent = word;
      list.append(item);
    }
    mistakesBlock.append(title, list);
  }
}
