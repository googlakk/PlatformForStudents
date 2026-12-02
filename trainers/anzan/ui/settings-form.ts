// Форма настроек Анзана: действие, разрядность, цифры, количество, скорость, звук.
// Форма из обычных <input type="radio|checkbox">, поэтому работает с клавиатуры
// и экранным диктором. Внешний вид «чипов» — в style.css.
import {
  ALL_DIGITS,
  LIMITS,
  canSpeak,
  formatInterval,
  normalizeSettings,
  type AnzanSettings,
  type Digit,
  type Mode,
} from '../logic/settings.ts';
import { $$ } from './dom.ts';

const MODES: { value: Mode; text: string; hint: string }[] = [
  { value: 'plus', text: '+', hint: 'Только сложение' },
  { value: 'minus', text: '−', hint: 'Только вычитание' },
  { value: 'mixed', text: '±', hint: 'Сложение и вычитание' },
];

const DEPTHS = Array.from({ length: LIMITS.digits.max }, (_, i) => i + 1);

function depthRow(name: 'digitsPlus' | 'digitsMinus', value: number): string {
  return DEPTHS.map(
    (d) =>
      `<label class="chip"><input type="radio" name="${name}" value="${d}" ${d === value ? 'checked' : ''} /><span>${d}</span></label>`,
  ).join('');
}

function digitsRow(name: 'allowedPlus' | 'allowedMinus', value: readonly Digit[]): string {
  return (
    ALL_DIGITS.map(
      (d) =>
        `<label class="chip chip--digit"><input type="checkbox" name="${name}" value="${d}" ${value.includes(d) ? 'checked' : ''} /><span>${d}</span></label>`,
    ).join('') + `<button type="button" class="chip chip--all" data-all="${name}">все</button>`
  );
}

function stepper(name: 'count' | 'intervalMs', label: string, text: string): string {
  return `<div class="stepper" data-stepper="${name}">
      <button type="button" class="stepper__btn" data-step="-1" aria-label="${label}: меньше">−</button>
      <output class="stepper__value" id="${name}-value">${text}</output>
      <button type="button" class="stepper__btn" data-step="1" aria-label="${label}: больше">+</button>
    </div>`;
}

export interface FormOptions {
  /** id формы: на странице может быть две формы (настройки и окно сложности игрока). */
  id?: string;
  /** true — только сложность (действие, разрядность, цифры), без скорости и звука. */
  difficultyOnly?: boolean;
}

/** Разметка формы. */
export function settingsFormHtml(
  s: AnzanSettings,
  { id = 'settings', difficultyOnly = false }: FormOptions = {},
): string {
  return `
    <form class="settings" id="${id}" data-mode="${s.mode}">
      <fieldset class="field">
        <legend>Действие</legend>
        <div class="segmented">
          ${MODES.map(
            (m) =>
              `<label class="segmented__item" title="${m.hint}"><input type="radio" name="mode" value="${m.value}" ${m.value === s.mode ? 'checked' : ''} /><span>${m.text}</span><small>${m.hint}</small></label>`,
          ).join('')}
        </div>
      </fieldset>

      <div class="field-pair">
        <fieldset class="field" data-for="plus">
          <legend>Разрядность <b class="op op--plus">+</b></legend>
          <div class="chips">${depthRow('digitsPlus', s.digitsPlus)}</div>
        </fieldset>
        <fieldset class="field" data-for="minus">
          <legend>Разрядность <b class="op op--minus">−</b></legend>
          <div class="chips">${depthRow('digitsMinus', s.digitsMinus)}</div>
        </fieldset>
      </div>

      <fieldset class="field" data-for="plus">
        <legend>Цифры в числах <b class="op op--plus">+</b></legend>
        <div class="chips">${digitsRow('allowedPlus', s.allowedPlus)}</div>
      </fieldset>
      <fieldset class="field" data-for="minus">
        <legend>Цифры в числах <b class="op op--minus">−</b></legend>
        <div class="chips">${digitsRow('allowedMinus', s.allowedMinus)}</div>
      </fieldset>
      <p class="muted small hint">Ноль добавляется сам — кроме первой цифры числа. Например, из цифры 5 получаются 5, 50, 55.</p>
      ${difficultyOnly ? '</form>' : speedFieldsHtml(s)}`;
}

/** Нижняя часть формы: количество, скорость, звук. */
function speedFieldsHtml(s: AnzanSettings): string {
  return `

      <div class="field-pair">
        <div class="field">
          <span class="legend">Сколько чисел</span>
          ${stepper('count', 'Сколько чисел', String(s.count))}
        </div>
        <div class="field">
          <span class="legend">Одно число горит</span>
          ${stepper('intervalMs', 'Скорость', formatInterval(s.intervalMs))}
        </div>
      </div>

      <div class="field toggles">
        <label class="switch"><input type="checkbox" name="sound" ${s.sound ? 'checked' : ''} /><span></span>Сигнал на каждое число</label>
        <label class="switch"><input type="checkbox" name="voice" ${s.voice ? 'checked' : ''} /><span></span>Озвучивать числа</label>
        <p class="muted small" id="voice-note"></p>
      </div>
    </form>`;
}

/** Читает настройки из формы. Значения степперов хранятся в data-атрибутах. */
export function readSettings(form: HTMLFormElement): AnzanSettings {
  const data = new FormData(form);
  const digits = (name: string) => data.getAll(name).map(Number) as Digit[];
  return normalizeSettings({
    mode: data.get('mode') as Mode,
    digitsPlus: Number(data.get('digitsPlus')),
    digitsMinus: Number(data.get('digitsMinus')),
    allowedPlus: digits('allowedPlus'),
    allowedMinus: digits('allowedMinus'),
    count: Number(form.dataset.count),
    intervalMs: Number(form.dataset.intervalMs),
    sound: data.get('sound') === 'on',
    voice: data.get('voice') === 'on',
  });
}

/**
 * Оживляет форму: степперы, кнопки «все», подсказка про озвучку.
 * `onChange` вызывается с новыми (уже проверенными) настройками после каждой правки.
 */
export function bindSettingsForm(
  form: HTMLFormElement,
  initial: AnzanSettings,
  onChange: (settings: AnzanSettings) => void,
): void {
  form.dataset.count = String(initial.count);
  form.dataset.intervalMs = String(initial.intervalMs);

  const update = (): void => {
    const settings = readSettings(form);
    form.dataset.mode = settings.mode;
    const countValue = form.querySelector('#count-value');
    if (countValue) countValue.textContent = String(settings.count);
    const intervalValue = form.querySelector('#intervalMs-value');
    if (intervalValue) intervalValue.textContent = formatInterval(settings.intervalMs);
    // Пустой набор цифр не даём: normalizeSettings вернул «все», показываем это.
    for (const name of ['allowedPlus', 'allowedMinus'] as const) {
      const boxes = $$<HTMLInputElement>(`input[name="${name}"]`, form);
      if (boxes.every((box) => !box.checked)) boxes.forEach((box) => (box.checked = true));
    }
    const voiceNote = form.querySelector('#voice-note');
    if (voiceNote)
      voiceNote.textContent =
        settings.voice && !canSpeak(settings)
          ? 'Голос сейчас молчит: он включается для одного ученика, от 1,1 с на число и для чисел до трёх цифр.'
          : '';
    onChange(settings);
  };

  form.addEventListener('change', update);
  form.addEventListener('submit', (event) => event.preventDefault());

  for (const box of $$('[data-stepper]', form)) {
    const name = box.dataset.stepper as 'count' | 'intervalMs';
    for (const button of $$<HTMLButtonElement>('[data-step]', box)) {
      button.addEventListener('click', () => {
        const step = Number(button.dataset.step) * (name === 'count' ? 1 : LIMITS.intervalMs.step);
        const { min, max } = LIMITS[name];
        const value = Number(form.dataset[name]) + step;
        form.dataset[name] = String(Math.min(max, Math.max(min, value)));
        update();
      });
    }
  }

  for (const button of $$<HTMLButtonElement>('[data-all]', form)) {
    button.addEventListener('click', () => {
      const boxes = $$<HTMLInputElement>(`input[name="${button.dataset.all}"]`, form);
      boxes.forEach((b) => (b.checked = true));
      update();
    });
  }

  update();
}
