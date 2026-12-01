// Космический фон всех страниц: туманности, звёзды в три слоя (медленно плывут
// справа налево), несколько мерцающих звёзд и падающая звезда раз в 15 секунд.
//
// Как устроено, чтобы сайт не тормозил:
//   - туманности — обычный CSS-градиент (класс .space в styles.css), их не рисуем;
//   - каждый слой звёзд рисуется ОДИН раз в отдельный холст;
//   - в каждом кадре слои только сдвигаются (4 drawImage на слой);
//   - на слабом компьютере качество само снижается: сначала чёткость,
//     потом частота кадров (см. adapt());
//   - анимация останавливается, когда вкладка скрыта;
//   - если в системе включено «уменьшить движение», фон рисуется один раз и стоит.
//
// Подключение: import '../../src/shared/space.js' в main.js страницы.
// Холст создаётся сам; стиль .space задан в src/shared/styles.css.

const SHOOTING_STAR_EVERY = 15; // секунд
const FIRST_SHOOTING_STAR = 3; // секунд после открытия страницы

/** Слои звёзд: sp — скорость (px/с), n — плотность, big — доля крупных звёзд. */
const LAYERS = [
  { sp: 4, n: 1 / 2200, big: 0.2 },
  { sp: 9, n: 1 / 3600, big: 0.45 },
  { sp: 18, n: 1 / 9000, big: 0.8 },
];
const DIR = { x: -0.85, y: 0.53 }; // дрейф: справа налево и чуть вниз
const TINTS = ['255,214,160', '210,220,255', '255,255,255'];

function startSpace() {
  const canvas = document.createElement('canvas');
  canvas.className = 'space';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let frameStep = 1; // 1 — рисуем каждый кадр, 2 — через кадр (слабый компьютер)
  let width = 0;
  let height = 0;
  let layers = [];
  let twinkles = [];

  // Свой генератор случайных чисел: картина звёзд одинаковая при каждом открытии.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function makeCanvas() {
    const c = document.createElement('canvas');
    c.width = width * dpr;
    c.height = height * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [c, g];
  }

  function build() {
    width = window.innerWidth;
    height = window.innerHeight;
    seed = 7;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    twinkles = [];
    layers = LAYERS.map((layer, index) => {
      const [c, lg] = makeCanvas();
      const count = Math.round(width * height * layer.n);
      for (let i = 0; i < count; i += 1) {
        const x = rnd() * width;
        const y = rnd() * height;
        const m = rnd() ** 3 * (0.4 + layer.big);
        const r = 0.35 + m * 1.4;
        const a = 0.25 + m * 0.75;
        const roll = rnd();
        const tint = roll < 0.25 ? TINTS[0] : roll < 0.5 ? TINTS[1] : TINTS[2];
        if (m > 0.5 && twinkles.length < 60) {
          twinkles.push({
            x,
            y,
            r,
            a,
            tint,
            layer: index,
            ph: rnd() * 6.28,
            sp: 0.6 + rnd() * 1.6,
          });
          continue;
        }
        lg.fillStyle = `rgba(${tint},${a})`;
        lg.beginPath();
        lg.arc(x, y, r, 0, Math.PI * 2);
        lg.fill();
      }
      return { ...layer, canvas: c };
    });
  }

  const wrap = (v, m) => ((v % m) + m) % m;

  // ---------- Падающая звезда ----------
  let shot = null;
  let nextShot = FIRST_SHOOTING_STAR;

  function launch(t) {
    const fromLeft = rnd() < 0.5;
    const x = width * (fromLeft ? 0.1 + rnd() * 0.4 : 0.5 + rnd() * 0.4);
    const y = height * rnd() * 0.35;
    const angle = (fromLeft ? 0.45 : Math.PI - 0.45) + (rnd() - 0.5) * 0.2;
    const speed = Math.max(width, height) * (0.9 + rnd() * 0.4);
    shot = {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      t0: t,
      life: 0.9 + rnd() * 0.4,
    };
  }

  function drawShot(t) {
    const p = (t - shot.t0) / shot.life;
    if (p >= 1) {
      shot = null;
      return;
    }
    const hx = shot.x + shot.vx * p * shot.life * 0.5;
    const hy = shot.y + shot.vy * p * shot.life * 0.5;
    const len = 180 * Math.sin(Math.PI * Math.min(1, p * 1.2));
    const n = Math.hypot(shot.vx, shot.vy);
    const tx = hx - (shot.vx / n) * len;
    const ty = hy - (shot.vy / n) * len;
    const fade = Math.sin(Math.PI * p);

    const tail = ctx.createLinearGradient(hx, hy, tx, ty);
    tail.addColorStop(0, `rgba(255,240,215,${0.95 * fade})`);
    tail.addColorStop(0.3, `rgba(217,160,102,${0.45 * fade})`);
    tail.addColorStop(1, 'rgba(217,160,102,0)');
    ctx.strokeStyle = tail;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    const head = ctx.createRadialGradient(hx, hy, 0, hx, hy, 7);
    head.addColorStop(0, `rgba(255,245,225,${fade})`);
    head.addColorStop(1, 'rgba(255,245,225,0)');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(hx, hy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---------- Кадр ----------
  const start = performance.now();
  let running = false;

  function draw(now) {
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, width, height);

    const offsets = layers.map((layer) => [
      wrap(DIR.x * layer.sp * t, width),
      wrap(DIR.y * layer.sp * t, height),
    ]);
    layers.forEach((layer, i) => {
      const [ox, oy] = offsets[i];
      ctx.drawImage(layer.canvas, ox - width, oy - height, width, height);
      ctx.drawImage(layer.canvas, ox, oy - height, width, height);
      ctx.drawImage(layer.canvas, ox - width, oy, width, height);
      ctx.drawImage(layer.canvas, ox, oy, width, height);
    });

    for (const star of twinkles) {
      const x = wrap(star.x + offsets[star.layer][0], width);
      const y = wrap(star.y + offsets[star.layer][1], height);
      const k = 0.55 + 0.45 * Math.sin(t * star.sp + star.ph);
      ctx.fillStyle = `rgba(${star.tint},${star.a * k})`;
      ctx.beginPath();
      ctx.arc(x, y, star.r * (0.8 + 0.3 * k), 0, Math.PI * 2);
      ctx.fill();
      if (star.r > 1.2) {
        const halo = star.r * 5;
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, halo);
        gradient.addColorStop(0, `rgba(${star.tint},${0.18 * k})`);
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(x - halo, y - halo, halo * 2, halo * 2);
      }
    }

    if (!reduceMotion) {
      if (t > nextShot) {
        launch(t);
        nextShot = t + SHOOTING_STAR_EVERY;
      }
      if (shot) drawShot(t);
    }
  }

  // Замер скорости: первые 2 секунды после старта (и после каждого снижения качества).
  let probeStart = 0;
  let probeFrames = 0;
  let tick = 0;

  function adapt(now) {
    if (!probeStart) probeStart = now;
    probeFrames += 1;
    if (now - probeStart < 2000) return;
    const fps = (probeFrames * 1000) / (now - probeStart);
    probeStart = 0;
    probeFrames = 0;
    if (fps >= 45) return;
    if (dpr > 1) {
      dpr = 1; // чуть менее чёткие звёзды, зато в 2–4 раза меньше работы
      build();
    } else if (frameStep === 1 && fps < 40) {
      frameStep = 2; // 30 кадров в секунду — звёзды плывут медленно, разницы не видно
    }
  }

  function frame(now) {
    if (document.hidden) {
      running = false;
      return;
    }
    if (frameStep === 1 || ++tick % frameStep === 0) {
      draw(now);
      adapt(now);
    }
    requestAnimationFrame(frame);
  }

  function play() {
    if (reduceMotion) {
      draw(start);
      return;
    }
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }

  build();
  play();
  // На телефоне высота окна меняется при прокрутке (прячется адресная строка) —
  // ради этого звёзды не перерисовываем, только при заметном изменении размера.
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth === width && Math.abs(window.innerHeight - height) < 120) return;
      build();
      if (reduceMotion) draw(start);
    }, 150);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) play();
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') startSpace();
