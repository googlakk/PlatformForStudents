// Озвучка слов встроенным синтезом речи браузера (Web Speech API).
// Работает без интернета и бесплатно, но набор голосов зависит от браузера
// и операционной системы. Лучше всего — Chrome или Edge.

/** Поддерживает ли браузер озвучку. */
export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Произнести текст вслух.
 * @param {string} text — что произнести
 * @param {object} [options]
 * @param {string} [options.lang='en-US'] — язык голоса
 * @param {number} [options.rate=0.9] — скорость (1 = обычная)
 * @returns {Promise<void>} завершается, когда браузер договорил
 */
export function speak(text, { lang = 'en-US', rate = 0.9 } = {}) {
  return new Promise((resolve, reject) => {
    if (!isSpeechSupported()) {
      reject(new Error('Этот браузер не умеет озвучивать текст'));
      return;
    }
    window.speechSynthesis.cancel(); // останавливаем предыдущую фразу
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = rate;
    utterance.onend = () => resolve();
    utterance.onerror = (event) => reject(new Error(event.error));
    window.speechSynthesis.speak(utterance);
  });
}
