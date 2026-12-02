// Мелкие помощники для работы со страницей.

/** Короткая запись document.querySelector. */
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/**
 * Экранирует текст перед вставкой в HTML.
 * ОБЯЗАТЕЛЬНО для всего, что ввёл человек (имена учеников, название класса),
 * иначе можно «сломать» страницу или вставить в неё чужой код.
 */
export function esc(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Слово в нужной форме: plural(5, ['звезда', 'звезды', 'звёзд']) → «звёзд». */
export function plural(n, [one, few, many]) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return one;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}

/** Показывает экран: заменяет содержимое <main id="app"> и прокручивает наверх. */
export function render(html) {
  const app = $('#app');
  app.innerHTML = html;
  window.scrollTo(0, 0);
  return app;
}

/** Дата для отчёта: «2 декабря 2026». */
export function longDate(value) {
  return new Date(value).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
