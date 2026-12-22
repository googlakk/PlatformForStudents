// Уровень «Так табыш»: кыргызские слова из проекта «Слово и счёт» (три раунда по 12 слов).
// Формат тот же, что у Spelling Bee: { id, title, rounds: [ { id, title, words: [ { word, translation } ] } ] }.
import tabysh from './tabysh.json';

export const levels = [
  {
    ...tabysh,
    badge: 'Т',
    icon: '🏔️',
    subtitle: 'Кыргызские слова',
  },
];
