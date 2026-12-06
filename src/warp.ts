// «Прыжок» в тренажёр: при нажатии на планету её шар разрастается на весь экран,
// потом открывается тренажёр. Если в системе включено «уменьшить движение» — обычный переход.

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * «Прыжок» к планете: шар планеты разрастается на весь экран, потом открывается тренажёр.
 * Ссылка работает и без этого (средняя кнопка, Ctrl+клик, отключённая анимация).
 */
export function warp(link: HTMLAnchorElement, event: MouseEvent): void {
  if (reducedMotion() || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey)
    return;
  const sphere = link.querySelector('.planet__sphere');
  if (!sphere) return;
  event.preventDefault();
  const rect = sphere.getBoundingClientRect();
  const overlay = document.createElement('div');
  overlay.className = `warp ${[...link.classList].find((c) => c.startsWith('planet--')) ?? ''}`;
  const size = rect.width;
  overlay.style.left = `${rect.left + size / 2}px`;
  overlay.style.top = `${rect.top + size / 2}px`;
  overlay.style.width = overlay.style.height = `${size}px`;
  // Во сколько раз увеличить шар, чтобы он закрыл самый дальний угол экрана.
  const far = Math.hypot(
    Math.max(rect.left, window.innerWidth - rect.left),
    Math.max(rect.top, window.innerHeight - rect.top),
  );
  overlay.style.setProperty('--grow', String((far * 2.2) / size));
  document.body.append(overlay);
  document.body.classList.add('is-warping');
  overlay.addEventListener('animationend', () => {
    window.location.href = link.href;
  });
}

// Вернулись кнопкой «Назад» — страница могла восстановиться из кэша вместе с оверлеем.
window.addEventListener('pageshow', () => {
  document.querySelectorAll('.warp').forEach((node) => node.remove());
  document.body.classList.remove('is-warping');
});

/** Включает прыжок для всех ссылок-планет внутри root. */
export function enableWarp(root: ParentNode): void {
  root.querySelectorAll<HTMLAnchorElement>('a.planet-link').forEach((link) => {
    link.addEventListener('click', (event) => warp(link, event));
  });
}
