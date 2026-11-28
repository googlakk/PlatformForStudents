// Главная страница: рисует карточку для каждого тренажёра из src/trainers.js.
import { trainers } from './trainers.js';

const list = document.querySelector('#trainer-list');

if (trainers.length === 0) {
  list.innerHTML = '<p class="muted">Тренажёров пока нет. Скоро появятся!</p>';
}

for (const trainer of trainers) {
  const card = document.createElement('a');
  card.className = 'card trainer-card';
  card.href = `./trainers/${trainer.id}/`;

  const icon = document.createElement('div');
  icon.className = 'trainer-card__icon';
  icon.textContent = trainer.icon;

  const title = document.createElement('h2');
  title.className = 'trainer-card__title';
  title.textContent = trainer.title;

  const description = document.createElement('p');
  description.className = 'muted';
  description.textContent = trainer.description;

  card.append(icon, title, description);
  list.append(card);
}
