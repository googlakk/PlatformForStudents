// Большая экранная клавиатура с цифрами — для планшета и телефона.
// На компьютере с мышью она спрятана (см. .numpad в style.css): там удобнее обычная клавиатура.
import { pressKey, type NumpadKey } from '../logic/numpad.ts';

const KEYS: NumpadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', '⌫'];

/** Сенсорный ли экран: тогда системную клавиатуру не открываем, хватит нашей. */
export const touchFirst = (): boolean => window.matchMedia('(pointer: coarse)').matches;

const label = (key: NumpadKey): string => (key === '⌫' ? 'Стереть' : key === '−' ? 'Минус' : key);

export function numpadHtml(okText = 'Проверить'): string {
  return `<div class="numpad" role="group" aria-label="Клавиатура с цифрами">
      ${KEYS.map(
        (key) =>
          `<button type="button" class="numpad__key ${key === '⌫' || key === '−' ? 'numpad__key--soft' : ''}" data-key="${key}" aria-label="${label(key)}">${key}</button>`,
      ).join('')}
      <button type="button" class="numpad__key numpad__key--ok" data-key="ok">${okText}</button>
    </div>`;
}

/**
 * Оживляет клавиатуру. `target` — поле, куда печатать (в режиме класса — поле, где стоит курсор);
 * `onOk` — что делать по большой кнопке внизу.
 */
export function bindNumpad(
  root: ParentNode,
  target: () => HTMLInputElement | null,
  onOk: () => void,
): void {
  const pad = root.querySelector<HTMLElement>('.numpad');
  if (!pad) return;
  // preventDefault на pointerdown: фокус остаётся в поле, системная клавиатура не выскакивает.
  pad.addEventListener('pointerdown', (event) => event.preventDefault());
  pad.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-key]');
    if (!button) return;
    const key = button.dataset.key;
    if (key === 'ok') return onOk();
    const input = target();
    if (!input || input.readOnly) return;
    input.value = pressKey(input.value, key as NumpadKey);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
