import { describe, it, expect } from 'vitest';
import { normalizeLang, scoreVoice, rankVoices } from '../src/shared/speech.js';
import { wordToFileName } from '../src/shared/audio.js';

describe('выбор британского голоса', () => {
  it('приводит коды языков к одному виду', () => {
    expect(normalizeLang('en_GB')).toBe('en-GB');
    expect(normalizeLang('EN-gb')).toBe('en-GB');
  });

  it('ставит британские голоса выше американских, а другие языки отбрасывает', () => {
    const voices = [
      { name: 'Samantha', lang: 'en-US' },
      { name: 'Milena', lang: 'ru-RU' },
      { name: 'Google UK English Female', lang: 'en-GB' },
      { name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)', lang: 'en-GB' },
    ];
    expect(rankVoices(voices).map((v) => v.name)).toEqual([
      'Microsoft Sonia Online (Natural) - English (United Kingdom)',
      'Google UK English Female',
      'Samantha',
    ]);
    expect(scoreVoice({ name: 'Milena', lang: 'ru-RU' })).toBe(0);
  });
});

describe('имена аудиофайлов', () => {
  it('делает безопасные имена', () => {
    expect(wordToFileName('Necessary')).toBe('necessary.mp3');
    expect(wordToFileName('café')).toBe('cafe.mp3');
    expect(wordToFileName('polar bear')).toBe('polar-bear.mp3');
  });
});
