// Уровни сложности и их списки слов.
// Чтобы добавить уровень: создай JSON-файл со списком слов и допиши его сюда.
import easy from './easy.json';
import medium from './medium.json';
import hard from './hard.json';

export const levels = [
  { id: 'easy', title: 'Лёгкий', words: easy },
  { id: 'medium', title: 'Средний', words: medium },
  { id: 'hard', title: 'Сложный', words: hard },
];
