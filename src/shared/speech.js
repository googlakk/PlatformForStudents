// Озвучка слов встроенным синтезом речи браузера (Web Speech API).
//
// Работает без интернета и бесплатно, но набор голосов зависит от браузера
// и операционной системы. Мы по умолчанию ищем британский голос (en-GB):
// лучше всего звучат «естественные» голоса Microsoft Edge (Sonia, Ryan, Libby…)
// и голоса Google в Chrome («Google UK English Female/Male»).

/** Язык по умолчанию — британский английский. */
export const DEFAULT_LANG = 'en-GB';

/** Поддерживает ли браузер озвучку. */
export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Приводит код языка к одному виду: "en_GB" и "en-gb" → "en-GB". */
export function normalizeLang(lang = '') {
  const [language = '', region = ''] = lang.replace('_', '-').split('-');
  return region ? `${language.toLowerCase()}-${region.toUpperCase()}` : language.toLowerCase();
}

/**
 * Оценка голоса: чем больше число, тем лучше голос подходит.
 * Чистая функция, поэтому её легко проверить тестами.
 * @param {{ name: string, lang: string, localService?: boolean }} voice
 * @param {string} [lang] — какой язык нужен
 */
export function scoreVoice(voice, lang = DEFAULT_LANG) {
  const voiceLang = normalizeLang(voice.lang);
  const wanted = normalizeLang(lang);
  let score = 0;
  if (voiceLang === wanted) score += 100;
  else if (voiceLang.split('-')[0] === wanted.split('-')[0]) score += 10;
  else return 0; // другой язык нам не подходит

  const name = voice.name.toLowerCase();
  if (name.includes('natural')) score += 30; // нейросетевые голоса Edge
  if (name.includes('google')) score += 20;
  if (/sonia|ryan|libby|maisie|thomas|daniel|serena|kate|arthur|martha/.test(name)) score += 10;
  if (name.includes('compact') || name.includes('eloquence')) score -= 15; // роботизированные
  return score;
}

/**
 * Список голосов для нужного языка, лучшие — первыми.
 * @param {SpeechSynthesisVoice[]} voices
 */
export function rankVoices(voices, lang = DEFAULT_LANG) {
  return voices
    .map((voice) => ({ voice, score: scoreVoice(voice, lang) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name))
    .map(({ voice }) => voice);
}

/**
 * Получить голоса браузера. В Chrome список приходит не сразу,
 * поэтому ждём событие voiceschanged (но не дольше 1,5 секунды).
 * @returns {Promise<SpeechSynthesisVoice[]>}
 */
export function loadVoices() {
  if (!isSpeechSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const ready = synth.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);

  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener('voiceschanged', done);
      clearTimeout(timer);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(done, 1500);
    synth.addEventListener('voiceschanged', done);
  });
}

/**
 * Произнести текст вслух.
 * @param {string} text — что произнести
 * @param {object} [options]
 * @param {SpeechSynthesisVoice | null} [options.voice] — конкретный голос
 * @param {string} [options.lang='en-GB'] — язык, если голос не выбран
 * @param {number} [options.rate=0.85] — скорость (1 = обычная)
 * @returns {Promise<void>} завершается, когда браузер договорил
 */
export function speak(text, { voice = null, lang = DEFAULT_LANG, rate = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    if (!isSpeechSupported()) {
      reject(new Error('Этот браузер не умеет озвучивать текст'));
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel(); // останавливаем предыдущую фразу
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang ?? lang;
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.onend = () => resolve();
    utterance.onerror = (event) => {
      // "interrupted" и "canceled" — это мы сами остановили фразу, не ошибка.
      if (event.error === 'interrupted' || event.error === 'canceled') resolve();
      else reject(new Error(event.error));
    };
    synth.speak(utterance);
  });
}
