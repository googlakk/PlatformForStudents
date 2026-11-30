import { describe, it, expect } from 'vitest';
import {
  parseSilences,
  splitByLongestGaps,
  isSuspiciousLength,
} from '../scripts/audio-segments.js';

const log = [
  '[silencedetect @ 0x1] silence_start: 0',
  '[silencedetect @ 0x1] silence_end: 0.2 | silence_duration: 0.2',
  '[silencedetect @ 0x1] silence_start: 0.5',
  '[silencedetect @ 0x1] silence_end: 0.6 | silence_duration: 0.1',
  '[silencedetect @ 0x1] silence_start: 1.0',
  '[silencedetect @ 0x1] silence_end: 1.5 | silence_duration: 0.5',
  '[silencedetect @ 0x1] silence_start: 2.0',
].join('\n');

describe('нарезка пачки на слова', () => {
  it('читает паузы из лога ffmpeg', () => {
    expect(parseSilences(log, 2.3)).toEqual([
      { start: 0, end: 0.2 },
      { start: 0.5, end: 0.6 },
      { start: 1.0, end: 1.5 },
      { start: 2.0, end: 2.3 },
    ]);
  });

  it('режет по самым длинным паузам, короткие паузы внутри слова не трогает', () => {
    const silences = parseSilences(log, 2.3);
    expect(splitByLongestGaps(silences, 2.3, 2)).toEqual([
      { start: 0.2, end: 1.0 },
      { start: 1.5, end: 2.0 },
    ]);
  });

  it('если пауз меньше, чем нужно, возвращает null', () => {
    expect(splitByLongestGaps(parseSilences(log, 2.3), 2.3, 5)).toBeNull();
  });

  it('замечает подозрительно длинный отрезок (модель добавила лишнее)', () => {
    expect(isSuspiciousLength('cat', 0.5)).toBe(false);
    expect(isSuspiciousLength('cat', 3)).toBe(true);
    expect(isSuspiciousLength('deinstitutionalization', 2.2)).toBe(false);
  });
});
