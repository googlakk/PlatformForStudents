// Разбор вывода ffmpeg silencedetect и нарезка пачки на слова.
// Вынесено отдельно, чтобы проверять тестами (tests/audio-segments.test.js).

/** Паузы из лога ffmpeg: [{ start, end }] в секундах. */
export function parseSilences(ffmpegLog, duration) {
  const silences = [];
  let start = null;
  for (const line of ffmpegLog.split('\n')) {
    const s = line.match(/silence_start: (-?[\d.]+)/);
    const e = line.match(/silence_end: ([\d.]+)/);
    if (s) start = Math.max(0, Number(s[1]));
    if (e && start !== null) {
      silences.push({ start, end: Number(e[1]) });
      start = null;
    }
  }
  if (start !== null) silences.push({ start, end: duration });
  return silences;
}

/**
 * Делит запись на count слов: режем по (count − 1) самым длинным паузам.
 * Паузы между словами всегда длиннее, чем паузы внутри слова, поэтому
 * так нарезка надёжнее, чем один общий порог.
 * @returns {{ start: number, end: number }[] | null} null — если пауз не хватает
 */
export function splitByLongestGaps(silences, duration, count) {
  const edge = 0.05;
  const lead = silences.find((s) => s.start <= edge);
  const tail = silences.find((s) => s.end >= duration - edge && s !== lead);
  const inner = silences.filter((s) => s !== lead && s !== tail);
  if (inner.length < count - 1) return null;

  const cuts = [...inner]
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .slice(0, count - 1)
    .sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = lead ? lead.end : 0;
  for (const cut of cuts) {
    segments.push({ start: cursor, end: cut.start });
    cursor = cut.end;
  }
  segments.push({ start: cursor, end: tail ? tail.start : duration });
  return segments;
}

/**
 * Ожидаемая длительность слова при медленном чтении (грубо, по числу букв).
 * Нужна, чтобы поймать «лишнее»: если модель добавила фразу, отрезок
 * получится намного длиннее ожидаемого.
 */
export function isSuspiciousLength(word, seconds) {
  const letters = word.replace(/[^a-z]/gi, '').length;
  const expected = 0.25 + 0.075 * letters;
  return seconds > expected * 2.2 + 0.5 || seconds < 0.12;
}
