// Звуки без файлов: короткий сигнал рисуем сами через Web Audio API.
// Озвучка чисел — голосом браузера (src/shared/speech.js), по-русски.
import { speak, isSpeechSupported } from '../../../src/shared/speech.js';
import { formatNumber } from '../logic/generator.ts';

let context: AudioContext | null = null;

/** Короткий «пип». Высокий — новое число, низкий — отсчёт. */
export function beep(kind: 'number' | 'countdown' = 'number'): void {
  try {
    context ??= new AudioContext();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'number' ? 880 : 520;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.25, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Браузер без Web Audio — просто без звука.
  }
}

export const canUseVoice = isSpeechSupported;

/** Произносит число по-русски: «−5» → «минус 5». */
export function sayNumber(n: number): void {
  const text = formatNumber(n).replace('−', 'минус ');
  speak(text, { lang: 'ru-RU', rate: 1.25 }).catch(() => {
    // Голоса нет — не страшно, число всё равно на экране.
  });
}

export function stopVoice(): void {
  if (isSpeechSupported()) window.speechSynthesis.cancel();
}
