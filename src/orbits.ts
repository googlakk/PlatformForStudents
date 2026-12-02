// Математика звёздной карты: где находится планета-тренажёр на своей орбите в момент времени t.
// Только расчёты, без страницы — их проверяют тесты (tests/catalog.test.ts).
//
// Орбита — эллипс (круг, на который смотрят сбоку), поэтому y сжат.
// Планета внизу эллипса ближе к нам: она крупнее и рисуется поверх звезды.

/** Сколько разных орбит рисуем в одной системе. Больше планет — делят орбиты. */
export const MAX_ORBITS = 3;

/** Во сколько раз эллипс ниже, чем шире (наклон «взгляда»). */
export const TILT = 0.46;

/** Сколько секунд длится один оборот на ближней орбите. Дальние — медленнее (как у Кеплера). */
export const BASE_PERIOD_S = 70;

export interface Orbit {
  /** Номер орбиты: 0 — ближняя к звезде. */
  ring: number;
  /** Полуоси эллипса в долях от половины ширины сцены. */
  rx: number;
  ry: number;
  /** Начальный угол (радианы), чтобы планеты не стояли в одну линию. */
  phase: number;
  /** Секунд на один оборот. */
  period: number;
}

/** Орбита для i-й планеты из count. */
export function orbitFor(index: number, count: number): Orbit {
  const rings = Math.min(MAX_ORBITS, Math.max(1, count));
  const ring = index % rings;
  const lap = Math.floor(index / rings); // сколько планет уже на этой орбите
  const rx = 0.55 + ring * 0.22;
  return {
    ring,
    rx,
    ry: rx * TILT,
    // Сдвигаем каждую следующую орбиту на 2π/3, а соседей на одной орбите — на половину круга.
    phase: ring * ((2 * Math.PI) / 3) + lap * Math.PI + 0.6,
    period: BASE_PERIOD_S * Math.pow(rx / 0.55, 1.5),
  };
}

export interface Position {
  /** Смещение от центра сцены в долях от половины ширины (x) — и в тех же единицах (y). */
  x: number;
  y: number;
  /** Глубина от 0 (дальний край орбиты) до 1 (ближний). */
  depth: number;
  /** Масштаб планеты: дальняя чуть меньше. */
  scale: number;
  /** Перед звездой (true) или за ней. */
  front: boolean;
}

/** Положение планеты на орбите через t секунд после открытия страницы. */
export function positionAt(orbit: Orbit, t: number): Position {
  const angle = orbit.phase + (2 * Math.PI * t) / orbit.period;
  const sin = Math.sin(angle);
  const depth = (sin + 1) / 2;
  return {
    x: orbit.rx * Math.cos(angle),
    y: orbit.ry * sin,
    depth,
    scale: 0.8 + 0.25 * depth,
    front: sin > 0,
  };
}
