// Memory mee: логика без работы со страницей (проверяется тестами, см. tests/memory-mee.test.js).
//
// Числа появляются по одному, у каждого своё действие (+ − × ÷). Считать надо по порядку,
// шаг за шагом. Результат каждого шага — целое число не меньше 0; деление всегда нацело.

/** Режимы: какие действия бывают, обязательное действие (need) и подпись. */
export const MODES = {
  plus: { ops: ['+'], desc: 'Числа появляются по одному — сложите их в уме' },
  pm: { ops: ['+', '−'], desc: 'Прибавляйте и вычитайте по порядку, шаг за шагом' },
  mul: {
    ops: ['+', '−', '×'],
    need: '×',
    desc: 'Плюс, минус и умножение — считайте по порядку, шаг за шагом',
  },
  mulOnly: {
    ops: ['×'],
    desc: 'Умножайте результат на каждое новое число. Цепочка короче, чтобы ответ не стал огромным',
  },
  div: {
    ops: ['+', '−', '÷'],
    need: '÷',
    desc: 'Плюс, минус и деление — считайте по порядку. Всё делится нацело',
  },
  divOnly: { ops: ['÷'], desc: 'Делите результат на каждое новое число. Всё делится нацело' },
  all: {
    ops: ['+', '−', '×', '÷'],
    need: '×÷',
    desc: 'Все четыре действия — считайте по порядку, шаг за шагом',
  },
};

/** Целое число от lo до hi включительно. */
const rnd = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));

/** Применяет шаг { op, n } к текущему результату. */
export function apply(total, { op, n }) {
  if (op === '+') return total + n;
  if (op === '−') return total - n;
  if (op === '×') return total * n;
  return total / n;
}

/** Как шаг выглядит на экране: первое число — просто число, остальные — с действием. */
export function show(step, index) {
  return index === 0 ? String(step.n) : `${step.op}${step.n}`;
}

/** Пересчитывает цепочку шаг за шагом: [{ step, total }], последний total — ответ. */
export function walk(seq) {
  let total = seq[0].n;
  return seq.map((step, i) => {
    if (i > 0) total = apply(total, step);
    return { step, total };
  });
}

/**
 * Строит цепочку: идёт вперёд и выбирает разрешённые действия так, чтобы результат оставался
 * целым, не меньше 0 и не огромным. «Только деление» строится с конца — от ответа назад,
 * поэтому каждый шаг делится нацело.
 * @returns {{ seq: { op: string, n: number }[], sum: number }}
 */
export function buildChain({ op: mode, count, digits }, rng = Math.random) {
  const M = MODES[mode];
  const one = digits === 1;
  const lo = one ? 1 : 10;
  const hi = one ? 9 : 99;
  const LIMIT = one ? 999 : 9999;
  let last = null;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (mode === 'divOnly') {
      const answer = rnd(1, one ? 9 : 20, rng);
      const divs = [];
      let start = answer;
      while (divs.length < count - 1) {
        const d = rnd(2, one ? 5 : 9, rng);
        if (start * d > (one ? 5000 : 200000)) break;
        divs.push(d);
        start *= d;
      }
      if (divs.length < Math.min(2, count - 1)) continue;
      return {
        seq: [{ op: '', n: start }, ...divs.reverse().map((d) => ({ op: '÷', n: d }))],
        sum: answer,
      };
    }
    let total = mode === 'mulOnly' ? rnd(2, one ? 5 : 12, rng) : rnd(lo, hi, rng);
    const seq = [{ op: '', n: total }];
    while (seq.length < count) {
      const ops = [...M.ops].sort(() => rng() - 0.5);
      let placed = false;
      for (const op of ops) {
        for (let tryN = 0; tryN < 6 && !placed; tryN += 1) {
          let n;
          let next;
          if (op === '+') {
            n = rnd(lo, hi, rng);
            next = total + n;
            if (next > LIMIT) continue;
          } else if (op === '−') {
            if (total < 1) continue;
            n = Math.min(rnd(lo, hi, rng), total);
            next = total - n;
          } else if (op === '×') {
            if (total < 1) continue;
            n = rnd(2, 9, rng);
            next = total * n;
            if (next > LIMIT) continue;
          } else {
            const ds = [];
            for (let d = 2; d <= 9; d += 1) if (total % d === 0 && total / d >= 1) ds.push(d);
            if (!ds.length) continue;
            n = ds[rnd(0, ds.length - 1, rng)];
            next = total / n;
          }
          const prev = seq[seq.length - 1];
          if (prev.op === op && prev.n === n) continue; // два одинаковых шага подряд не нужны
          seq.push({ op, n });
          total = next;
          placed = true;
        }
        if (placed) break;
      }
      if (!placed) break;
    }
    last = { seq, sum: total };
    const short = seq.length < Math.min(count, 3);
    const missing = M.need && ![...M.need].some((o) => seq.some((s) => s.op === o));
    if (!short && !missing) return last;
  }
  return last;
}
