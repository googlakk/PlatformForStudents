// «Кыргыз асманы» — космические уровни и раунды Spelling Bee.
//
// Каждый уровень — созвездие или звезда из кыргызского неба:
//   Kids     → Үркөр (Плеяды)          — маленькие звёзды держатся вместе
//   Junior   → Жетиген (Большая Медведица) — семь звёзд, первый настоящий путь
//   Senior   → Темир Казык (Полярная звезда) — звезда, по которой держат курс
//   Champion → Чолпон (Венера)          — самая яркая звезда на небе
//
// Раунды — этапы полёта к этой звезде: Взлёт → Орбита → Цель (+ Дальний космос).

export interface SkyStar {
  x: number;
  y: number;
  /** Радиус звезды в единицах viewBox 120×64. */
  r: number;
}

export interface SkyLevel {
  /** Название на кыргызском — главный заголовок карточки. */
  name: string;
  /** Короткий перевод/смысл под заголовком. */
  meaning: string;
  stars: SkyStar[];
  /** Линии созвездия: пары индексов звёзд. */
  lines: [number, number][];
}

export const skyLevels: Record<string, SkyLevel> = {
  kids: {
    name: 'Үркөр',
    meaning: 'Плеяды · звёзды держатся вместе',
    stars: [
      { x: 50, y: 22, r: 2.6 },
      { x: 62, y: 16, r: 2.2 },
      { x: 70, y: 26, r: 2.8 },
      { x: 58, y: 32, r: 3.2 },
      { x: 46, y: 38, r: 2 },
      { x: 72, y: 40, r: 2.2 },
      { x: 62, y: 46, r: 1.8 },
    ],
    lines: [],
  },
  junior: {
    name: 'Жетиген',
    meaning: 'Большая Медведица · семь звёзд',
    stars: [
      { x: 12, y: 18, r: 2.2 },
      { x: 30, y: 14, r: 2.4 },
      { x: 46, y: 20, r: 2.4 },
      { x: 60, y: 28, r: 2.2 },
      { x: 64, y: 46, r: 2.6 },
      { x: 90, y: 50, r: 2.6 },
      { x: 94, y: 30, r: 2.4 },
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  senior: {
    name: 'Темир Казык',
    meaning: 'Полярная звезда · держит курс',
    stars: [
      { x: 20, y: 14, r: 4 },
      { x: 36, y: 20, r: 1.8 },
      { x: 50, y: 26, r: 1.8 },
      { x: 64, y: 30, r: 2 },
      { x: 68, y: 48, r: 2.2 },
      { x: 90, y: 50, r: 2.4 },
      { x: 86, y: 32, r: 2 },
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  champion: {
    name: 'Чолпон',
    meaning: 'Венера · самая яркая звезда',
    stars: [
      { x: 60, y: 32, r: 6 },
      { x: 24, y: 16, r: 1.4 },
      { x: 98, y: 14, r: 1.6 },
      { x: 92, y: 52, r: 1.2 },
      { x: 30, y: 50, r: 1.2 },
    ],
    lines: [],
  },
};

export interface SkyRound {
  /** Этап полёта — подпись над названием раунда. */
  stage: string;
  /** Вид точки на траектории. */
  kind: 'start' | 'orbit' | 'target' | 'deep';
}

export const skyRounds: Record<string, SkyRound> = {
  'round-1': { stage: 'Взлёт', kind: 'start' },
  'semi-final': { stage: 'Орбита', kind: 'orbit' },
  final: { stage: 'Цель', kind: 'target' },
  'additional-words': { stage: 'Дальний космос', kind: 'deep' },
  'absolute-champion': { stage: 'Орбита Чолпон', kind: 'orbit' },
  'super-absolute': { stage: 'Сверхновая', kind: 'target' },
};

/** SVG-картинка созвездия уровня. Цвет берётся из CSS (currentColor). */
export function constellationSvg(levelId: string): string {
  const sky = skyLevels[levelId];
  if (!sky) return '';
  const lines = sky.lines
    .map(([a, b]) => {
      const s = sky.stars[a];
      const e = sky.stars[b];
      if (!s || !e) return '';
      return `<line x1="${s.x}" y1="${s.y}" x2="${e.x}" y2="${e.y}" />`;
    })
    .join('');
  const stars = sky.stars
    .map(
      (s, i) =>
        `<circle class="sky__glow" cx="${s.x}" cy="${s.y}" r="${s.r * 2.2}" />` +
        `<circle class="sky__star" style="--i:${i}" cx="${s.x}" cy="${s.y}" r="${s.r}" />`,
    )
    .join('');
  const rays =
    levelId === 'champion'
      ? '<path class="sky__rays" d="M60 14 L62 30 L78 32 L62 34 L60 50 L58 34 L42 32 L58 30 Z" />'
      : '';
  return `<svg class="sky" viewBox="0 0 120 64" aria-hidden="true"><g class="sky__lines">${lines}</g>${rays}${stars}</svg>`;
}
