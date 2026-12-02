// Кнопка «На весь экран» — для урока с проектором. Клавиша F делает то же самое.
import { isTyping } from './dom.ts';

const canFullscreen = (): boolean =>
  typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled;

/** Разметка кнопки. Если браузер не умеет (например, Safari на iPhone), кнопки нет. */
export function fullscreenButtonHtml(): string {
  if (!canFullscreen()) return '';
  return `<button class="button" id="fullscreen" type="button" aria-pressed="false"><span class="fs-text">На весь экран</span> <kbd>F</kbd></button>`;
}

function toggle(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(() => {});
}

// В полном экране прячем шапку и подвал (см. .is-fullscreen в style.css).
// Слушаем всегда, а не только на экране игры: из полного экрана можно выйти и в настройках.
document.addEventListener('fullscreenchange', () => {
  document.body.classList.toggle('is-fullscreen', Boolean(document.fullscreenElement));
});

/** Оживляет кнопку. Возвращает функцию «убрать» (обработчики снимаются, полный экран остаётся). */
export function bindFullscreen(): () => void {
  const button = document.querySelector<HTMLButtonElement>('#fullscreen');
  if (!button) return () => {};

  const sync = (): void => {
    const on = Boolean(document.fullscreenElement);
    button.setAttribute('aria-pressed', String(on));
    const text = button.querySelector('.fs-text');
    if (text) text.textContent = on ? 'Обычный экран' : 'На весь экран';
  };
  const onKey = (event: KeyboardEvent): void => {
    // «а» — та же клавиша F в русской раскладке.
    if (['f', 'F', 'а', 'А'].includes(event.key) && !isTyping(event)) {
      event.preventDefault();
      toggle();
    }
  };

  button.addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('keydown', onKey);
  sync();
  return () => {
    document.removeEventListener('fullscreenchange', sync);
    document.removeEventListener('keydown', onKey);
  };
}
