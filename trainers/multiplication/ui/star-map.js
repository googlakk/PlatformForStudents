// Звёздная карта: таблица умножения, где каждая клетка — звезда.
// Чем лучше ученик знает факт, тем ярче клетка (классы .s0–.s3 в style.css).
import { levelOf, LEVEL } from '../logic/mastery.js';
import { factKey } from '../logic/facts.js';

const SPARK =
  '<svg class="spark" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0 6 4 10 5 6 6 5 10 4 6 0 5 4 4Z" fill="currentColor"/></svg>';
const LEVEL_NAMES = ['новый', 'учу', 'бегло', 'освоено'];

/**
 * HTML карты.
 *   numbers   — какие числа по краям (1–10 или 1–12);
 *   size      — 'big' (главный экран), 'mid', 'mini', 'tiny' (главная страница сайта);
 *   highlight — [a, b]: подсветить факт и его пару;
 *   fresh     — { [key]: true }: звёзды, которые только что зажглись.
 */
export function starMap(state, { numbers, size = 'big', highlight = null, fresh = {} } = {}) {
  const hlKey = highlight ? factKey(...highlight) : null;
  let html = `<div class="map map--${size}" style="--n:${numbers.length}" role="group" aria-label="Карта фактов таблицы умножения">`;
  html += '<span class="map__corner" aria-hidden="true">×</span>';
  for (const n of numbers) html += `<span class="map__head" aria-hidden="true">${n}</span>`;
  for (const a of numbers) {
    html += `<span class="map__head" aria-hidden="true">${a}</span>`;
    for (const b of numbers) {
      const key = factKey(a, b);
      const level = levelOf(state, key);
      const classes = ['star', `s${level}`];
      if (a === b) classes.push('is-square');
      if (key === hlKey) classes.push('is-hl');
      if (fresh[key]) classes.push('is-fresh');
      const label = `${a} × ${b} = ${a * b}, ${LEVEL_NAMES[level]}`;
      const inner = level === LEVEL.NEW ? '<i></i>' : a * b;
      html += `<span class="${classes.join(' ')}" data-a="${a}" data-b="${b}" tabindex="${size === 'big' ? 0 : -1}" aria-label="${label}">${inner}${level === LEVEL.MASTERED && size === 'big' ? SPARK : ''}</span>`;
    }
  }
  return `${html}</div>`;
}

/** Подпись под картой с количеством клеток каждого уровня. counts — [новые, учу, бегло, освоено]. */
export function legend(counts) {
  const item = (level, title, note = '') =>
    `<li><span class="star s${level} dot" aria-hidden="true"><i></i></span>${title} <b>${counts[level]}</b>${note ? `<em>${note}</em>` : ''}</li>`;
  return `<ul class="legend">${item(0, 'Новые')}${item(1, 'Учу')}${item(2, 'Бегло', 'до 6 с')}${item(3, 'Освоено', 'до 3 с')}</ul>`;
}
