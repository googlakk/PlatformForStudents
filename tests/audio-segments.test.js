import { describe, it, expect } from 'vitest';
import { speechSegments } from '../scripts/audio-segments.js';

describe('нарезка пачки на слова', () => {
  it('находит речь между паузами', () => {
    const log = [
      '[silencedetect @ 0x1] silence_start: 0',
      '[silencedetect @ 0x1] silence_end: 0.2 | silence_duration: 0.2',
      '[silencedetect @ 0x1] silence_start: 1.0',
      '[silencedetect @ 0x1] silence_end: 2.2 | silence_duration: 1.2',
      '[silencedetect @ 0x1] silence_start: 3.1',
    ].join('\n');
    expect(speechSegments(log, 3.5)).toEqual([
      { start: 0.2, end: 1.0 },
      { start: 2.2, end: 3.1 },
    ]);
  });

  it('без пауз — вся запись одно слово', () => {
    expect(speechSegments('', 1.2)).toEqual([{ start: 0, end: 1.2 }]);
  });
});
