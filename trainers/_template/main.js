// Логика тренажёра. Общие инструменты (например, озвучка) берём из src/shared.
import { speak, isSpeechSupported } from '../../src/shared/speech.js';

const button = document.querySelector('#say-hello');

if (!isSpeechSupported()) {
  button.disabled = true;
  button.textContent = 'Озвучка не поддерживается в этом браузере';
}

button.addEventListener('click', () => {
  speak('Hello');
});
