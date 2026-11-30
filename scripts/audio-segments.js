// Разбор вывода ffmpeg silencedetect: где в записи речь, а где паузы.
// Вынесено отдельно, чтобы проверять тестами (tests/audio-segments.test.js).

/** Найти отрезки речи между паузами. Возвращает [{ start, end }] в секундах. */
export function speechSegments(ffmpegLog, duration) {
  const silences = [];
  let start = null;
  for (const line of ffmpegLog.split('\n')) {
    const s = line.match(/silence_start: (-?[\d.]+)/);
    const e = line.match(/silence_end: ([\d.]+)/);
    if (s) start = Math.max(0, Number(s[1]));
    if (e && start !== null) {
      silences.push([start, Number(e[1])]);
      start = null;
    }
  }
  if (start !== null) silences.push([start, duration]);

  const segments = [];
  let cursor = 0;
  for (const [s, e] of silences) {
    if (s - cursor > 0.15) segments.push({ start: cursor, end: s });
    cursor = e;
  }
  if (duration - cursor > 0.15) segments.push({ start: cursor, end: duration });
  return segments;
}
