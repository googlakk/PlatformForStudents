// Уровни олимпиады Spelling Bee 2026–27 и их списки слов.
//
// Каждый JSON-файл — один уровень:
//   { id, title, rounds: [ { id, title, words: [ { word, translation } ] } ] }
//
// Чтобы добавить уровень: создай JSON-файл в том же формате и допиши его сюда.
import kids from './kids.json';
import junior from './junior.json';
import senior from './senior.json';
import champion from './champion.json';

/**
 * Подписи уровней для экрана выбора.
 * badge — буква на значке уровня. Цвет уровня задан в src/shared/styles.css (--kids, --junior…).
 */
const meta = {
  kids: { badge: 'K', icon: '🐣', subtitle: 'Для младших школьников' },
  junior: { badge: 'J', icon: '🐝', subtitle: 'Средний уровень' },
  senior: { badge: 'S', icon: '🦉', subtitle: 'Старшие школьники' },
  champion: { badge: '★', icon: '🏆', subtitle: 'Абсолютный чемпион' },
};

export const levels = [kids, junior, senior, champion].map((level) => ({
  ...level,
  ...meta[level.id],
}));
