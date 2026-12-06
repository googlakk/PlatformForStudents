// Быстрые настройки на экране игры: сколько чисел и как быстро, без возврата в настройки.
// Пока числа вспыхивают, кнопки выключены — правка применится к следующему примеру.
import { formatInterval, stepSetting, type AnzanSettings } from '../logic/settings.ts';
import { $$ } from './dom.ts';

type Key = 'count' | 'intervalMs';

const text = (settings: AnzanSettings, key: Key): string =>
  key === 'count' ? String(settings.count) : formatInterval(settings.intervalMs);

function control(settings: AnzanSettings, key: Key, label: string): string {
  return `<div class="quick" data-quick="${key}">
      <span class="quick__label">${label}</span>
      <button type="button" class="quick__btn" data-dir="-1" aria-label="${label}: меньше">−</button>
      <output class="quick__value">${text(settings, key)}</output>
      <button type="button" class="quick__btn" data-dir="1" aria-label="${label}: больше">+</button>
    </div>`;
}

/** Разметка: «Чисел − 5 +» и «Горит − 1 с +». */
export function quickControlsHtml(settings: AnzanSettings): string {
  return control(settings, 'count', 'Чисел') + control(settings, 'intervalMs', 'Горит');
}

export interface QuickControls {
  /** Включить или выключить кнопки (выключены, пока идёт показ). */
  setEnabled(enabled: boolean): void;
}

/**
 * Оживляет кнопки. `get` — текущие настройки, `onChange` — сохранить новые.
 * «Горит +» значит «число горит дольше», то есть медленнее, — так же, как в настройках.
 */
export function bindQuickControls(
  get: () => AnzanSettings,
  onChange: (settings: AnzanSettings) => void,
): QuickControls {
  const boxes = $$('[data-quick]');
  for (const box of boxes) {
    const key = box.dataset.quick as Key;
    for (const button of $$<HTMLButtonElement>('[data-dir]', box)) {
      button.addEventListener('click', () => {
        const next = stepSetting(get(), key, Number(button.dataset.dir) as 1 | -1);
        onChange(next);
        for (const other of boxes) {
          const value = other.querySelector('output');
          if (value) value.textContent = text(next, other.dataset.quick as Key);
        }
      });
    }
  }
  return {
    setEnabled(enabled) {
      for (const button of $$<HTMLButtonElement>('.quick__btn')) button.disabled = !enabled;
    },
  };
}
