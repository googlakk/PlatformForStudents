// Короткое знакомство с картой фактов: 4 шага поверх страницы.
// Показывается один раз при первом входе, потом — по кнопке «?» над картой.
import { $, $$ } from './dom.js';

const SEEN_KEY = 'multiplication:tour-seen';

/** Маленькая клеточка-звезда для картинок в шагах. level — 0–3. */
const cell = (level, text = '') =>
  `<span class="star s${level}">${level === 0 ? '<i></i>' : text}</span>`;

/**
 * Шаги знакомства.
 *   target — что подсвечиваем на странице;
 *   mark   — какие клеточки карты обвести (пример 3 × 4);
 *   demo   — картинка внутри подсказки.
 */
const STEPS = [
  {
    target: '.mapcard',
    mark: '.map--big .star[data-a="3"][data-b="4"], .map--big .star[data-a="4"][data-b="3"]',
    title: 'Это твоя таблица умножения',
    text: 'Каждая клеточка — пример. Найди строку 3 и столбец 4: там живёт 3 × 4 = 12.',
  },
  {
    target: '.mapcard',
    title: 'Клеточки загораются',
    text: 'Сначала клеточки тёмные. Ответишь верно — клеточка загорится звездой.',
    demo: `${cell(0)}<span class="tour__arrow">→</span>${cell(2, '12')}`,
  },
  {
    target: '.mapcard',
    title: 'Быстрее — ярче',
    text: 'Чем быстрее ответ, тем ярче звезда. Ответил быстро два дня подряд — звезда засияет золотом.',
    demo: `<figure>${cell(1, '12')}<figcaption>думал долго</figcaption></figure>
      <figure>${cell(2, '12')}<figcaption>быстро</figcaption></figure>
      <figure>${cell(3, '12')}<figcaption>золото</figcaption></figure>`,
  },
  {
    target: '.daily',
    title: 'Ошибся — не страшно',
    text: 'Звезда немного потускнеет, и пример вернётся в тренировку. Занимайся 3 минуты в день и зажги все 100 звёзд!',
    last: true,
  },
];

/** Видел ли ученик знакомство на этом устройстве. */
export function tourSeen(storage = globalThis.localStorage) {
  try {
    return storage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // хранилище недоступно — не надоедаем каждый раз
  }
}

function markSeen() {
  try {
    globalThis.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // ничего страшного
  }
}

/** Запускает знакомство. onStart — что сделать по кнопке «Начать тренировку» в последнем шаге. */
export function startTour({ onStart } = {}) {
  let index = 0;
  const backdrop = document.createElement('div');
  backdrop.className = 'tour-backdrop';
  const box = document.createElement('div');
  box.className = 'tour card';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'tour-title');
  // Затемнение кладём внутрь <main>: у него свой «слой» (z-index), и подсвеченная
  // карточка может подняться над затемнением только внутри этого же слоя.
  ($('main') ?? document.body).append(backdrop);
  document.body.append(box);
  const before = document.activeElement;

  function clear() {
    $$('.is-spot').forEach((el) => el.classList.remove('is-spot'));
    $$('.is-tour-mark').forEach((el) => el.classList.remove('is-tour-mark'));
  }

  function close() {
    clear();
    backdrop.remove();
    box.remove();
    document.removeEventListener('keydown', onKey);
    markSeen();
    before?.focus?.({ preventScroll: true });
  }

  function show() {
    const step = STEPS[index];
    clear();
    const target = $(step.target);
    target?.classList.add('is-spot');
    if (step.mark) $$(step.mark).forEach((el) => el.classList.add('is-tour-mark'));
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });

    box.innerHTML = `
      <p class="label">Как работает карта · ${index + 1} из ${STEPS.length}</p>
      <h2 class="tour__title" id="tour-title">${step.title}</h2>
      <p class="tour__text">${step.text}</p>
      ${step.demo ? `<div class="tour__demo" aria-hidden="true">${step.demo}</div>` : ''}
      <div class="tour__dots" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i === index ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tour__actions">
        <button class="button" type="button" id="tour-skip">${step.last ? 'Закрыть' : 'Пропустить'}</button>
        ${index > 0 ? '<button class="button" type="button" id="tour-back">Назад</button>' : ''}
        <button class="button button--bronze" type="button" id="tour-next">${step.last ? 'Начать тренировку' : 'Дальше'} <span class="arrow">→</span></button>
      </div>`;
    $('#tour-skip', box).addEventListener('click', close);
    $('#tour-back', box)?.addEventListener('click', () => go(-1));
    $('#tour-next', box).addEventListener('click', () => {
      if (!step.last) return go(1);
      close();
      onStart?.();
    });
    $('#tour-next', box).focus({ preventScroll: true });
  }

  function go(delta) {
    index = Math.min(STEPS.length - 1, Math.max(0, index + delta));
    show();
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowRight' && !STEPS[index].last) go(1);
    if (event.key === 'ArrowLeft') go(-1);
  }

  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('click', close);
  show();
}
