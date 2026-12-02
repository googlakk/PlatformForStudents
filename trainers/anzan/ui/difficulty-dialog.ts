// Окно «Сложность игрока»: своя разрядность, действие и цифры для одного ученика.
// Как в memoreMee: сильный ученик считает трёхзначные, новичок — однозначные, в одной игре.
import {
  difficultyOf,
  sameDifficulty,
  withDifficulty,
  type AnzanSettings,
  type Difficulty,
} from '../logic/settings.ts';
import { $, esc } from './dom.ts';
import { bindSettingsForm, settingsFormHtml } from './settings-form.ts';

export interface DifficultyRequest {
  /** Имя игрока для заголовка. */
  name: string;
  /** Общие настройки игры. */
  base: AnzanSettings;
  /** Текущая сложность игрока; null — «как у всех». */
  current: Difficulty | null;
}

/**
 * Открывает окно. Результат: новая сложность, null — «как у всех»,
 * undefined — окно закрыли без изменений.
 */
export function editDifficulty({
  name,
  base,
  current,
}: DifficultyRequest): Promise<Difficulty | null | undefined> {
  const dialog = document.createElement('dialog');
  dialog.className = 'card level-dialog';
  dialog.innerHTML = `
    <header class="level-dialog__head">
      <p class="label">Сложность игрока</p>
      <h2>${esc(name)}</h2>
      <p class="muted small">Скорость и количество чисел у всех общие: числа вспыхивают одновременно.</p>
    </header>
    ${settingsFormHtml(withDifficulty(base, current), { id: 'level-form', difficultyOnly: true })}
    <footer class="level-dialog__actions">
      <button class="button" type="button" data-act="reset">Как у всех</button>
      <span class="playbar__spacer"></span>
      <button class="button" type="button" data-act="cancel">Отмена</button>
      <button class="button button--bronze" type="button" data-act="save">Сохранить</button>
    </footer>`;
  document.body.append(dialog);

  let picked: Difficulty = difficultyOf(withDifficulty(base, current));
  bindSettingsForm(
    $<HTMLFormElement>('#level-form', dialog),
    withDifficulty(base, current),
    (s) => {
      picked = difficultyOf(s);
    },
  );

  return new Promise((resolve) => {
    let result: Difficulty | null | undefined;
    dialog.addEventListener('click', (event) => {
      const act = (event.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'save') result = sameDifficulty(picked, difficultyOf(base)) ? null : picked;
      if (act === 'reset') result = null;
      dialog.close();
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(result);
    });
    dialog.showModal();
  });
}
