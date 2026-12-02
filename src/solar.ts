// Звёздная карта на главной: каждый раздел — звёздная система, тренажёры — планеты,
// которые медленно летают по орбитам вокруг звезды. Нажатие на планету — «прыжок» в тренажёр.
//
// Как устроено, чтобы не тормозило:
//   - положение планет считает src/orbits.ts, здесь только переставляем элементы (transform);
//   - пока курсор над системой или в ней фокус, планеты стоят — по ним легко попасть;
//   - анимация останавливается, когда вкладка скрыта;
//   - если в системе включено «уменьшить движение», планеты стоят на месте и прыжка нет.
import { orbitFor, positionAt, type Orbit } from './orbits.ts';

const SVG = 'http://www.w3.org/2000/svg';
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Body {
  element: HTMLElement;
  orbit: Orbit;
}

interface Scene {
  root: HTMLElement;
  orbits: SVGSVGElement;
  bodies: Body[];
  paused: boolean;
  /** Секунды «полёта» этой системы: на паузе время стоит, поэтому планеты не прыгают. */
  time: number;
}

const scenes: Scene[] = [];

/** Единица орбит в пикселях: половина ширины сцены минус поле, чтобы планета не вылезала за край. */
const sceneUnit = (width: number): number => width / 2 - (width < 420 ? 40 : 60);

/** Рисует эллипсы орбит под текущий размер сцены. */
function drawOrbits(scene: Scene): void {
  const { width, height } = scene.root.getBoundingClientRect();
  const unit = sceneUnit(width);
  scene.orbits.setAttribute('viewBox', `0 0 ${width} ${height}`);
  scene.orbits.replaceChildren();
  const rings = new Map<number, Orbit>();
  for (const body of scene.bodies) rings.set(body.orbit.ring, body.orbit);
  for (const orbit of rings.values()) {
    const ellipse = document.createElementNS(SVG, 'ellipse');
    ellipse.setAttribute('cx', String(width / 2));
    ellipse.setAttribute('cy', String(height / 2));
    ellipse.setAttribute('rx', String(orbit.rx * unit));
    ellipse.setAttribute('ry', String(orbit.ry * unit));
    scene.orbits.append(ellipse);
  }
}

/** Ставит планеты сцены в положение на момент времени scene.time. */
function place(scene: Scene): void {
  const unit = sceneUnit(scene.root.clientWidth);
  for (const { element, orbit } of scene.bodies) {
    const p = positionAt(orbit, scene.time);
    element.style.transform = `translate(-50%, -50%) translate(${p.x * unit}px, ${p.y * unit}px) scale(${p.scale})`;
    // Звезда на z-index 10: передние планеты над ней, задние — под ней.
    element.style.zIndex = String(
      p.front ? 20 + Math.round(p.depth * 10) : Math.round(p.depth * 9),
    );
    element.style.setProperty('--depth', p.depth.toFixed(3));
  }
}

let last = 0;
let frame = 0;

function tick(now: number): void {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  for (const scene of scenes) {
    if (scene.paused) continue;
    scene.time += dt;
    place(scene);
  }
  frame = requestAnimationFrame(tick);
}

function start(): void {
  if (reducedMotion() || frame) return;
  last = 0;
  frame = requestAnimationFrame(tick);
}

function stop(): void {
  cancelAnimationFrame(frame);
  frame = 0;
}

document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

/**
 * «Прыжок» к планете: шар планеты разрастается на весь экран, потом открывается тренажёр.
 * Ссылка работает и без этого (средняя кнопка, Ctrl+клик, отключённая анимация).
 */
function warp(link: HTMLAnchorElement, event: MouseEvent): void {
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

/**
 * Превращает контейнер в звёздную систему.
 * @param root — пустой элемент сцены
 * @param planets — элементы планет (ссылки и «скоро»), по порядку от звезды
 */
export function mountSystem(root: HTMLElement, planets: HTMLElement[]): void {
  const orbits = document.createElementNS(SVG, 'svg');
  orbits.setAttribute('class', 'scene__orbits');
  orbits.setAttribute('aria-hidden', 'true');
  const star = document.createElement('span');
  star.className = 'scene__star';
  root.append(orbits, star, ...planets);

  const scene: Scene = {
    root,
    orbits,
    bodies: planets.map((element, i) => ({ element, orbit: orbitFor(i, planets.length) })),
    paused: false,
    time: 0,
  };
  scenes.push(scene);

  const pause = (value: boolean) => () => {
    scene.paused = value || root.matches(':hover, :focus-within');
  };
  root.addEventListener('pointerenter', pause(true));
  root.addEventListener('pointerleave', pause(false));
  root.addEventListener('focusin', pause(true));
  root.addEventListener('focusout', () => setTimeout(pause(false)));
  for (const planet of planets) {
    if (planet instanceof HTMLAnchorElement) {
      planet.addEventListener('click', (event) => warp(planet, event));
    }
  }

  new ResizeObserver(() => {
    drawOrbits(scene);
    place(scene);
  }).observe(root);
  drawOrbits(scene);
  place(scene);
  start();
}
