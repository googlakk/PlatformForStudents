// Мелкие помощники для работы со страницей.

/** Находит элемент или падает с понятной ошибкой (значит, ошибка в разметке экрана). */
export function $<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`На странице нет элемента ${selector}`);
  return element;
}

export const $$ = <T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T[] => [...root.querySelectorAll<T>(selector)];

/**
 * Экранирует текст перед вставкой в HTML.
 * ОБЯЗАТЕЛЬНО для всего, что ввёл человек (имена игроков),
 * иначе можно «сломать» страницу или вставить в неё чужой код.
 */
export function esc(text: unknown): string {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Показывает экран: заменяет содержимое <main id="app"> и прокручивает наверх. */
export function render(html: string): HTMLElement {
  const app = $('#app');
  app.innerHTML = html;
  window.scrollTo(0, 0);
  return app;
}

/** Набирает ли человек сейчас текст (тогда горячие клавиши не перехватываем). */
export function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
}

/** Открыто ли окно поверх экрана (тогда Esc и пробел относятся к окну, а не к игре). */
export function modalOpen(): boolean {
  return document.querySelector('dialog[open]') !== null;
}
