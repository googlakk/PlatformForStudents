// Готовые аудиофайлы со словами (голос диктора, сделанный в «Слово и счёт»).
//
// Файлы лежат в public/audio/<набор>/ и описаны в manifest.json:
//   { "voice": "...", "model": "...", "files": { "necessary": "necessary.mp3", ... } }
// Если для слова файла нет, тренажёр озвучит его голосом браузера (см. speech.js).

/** Имя файла для слова: только латиница, цифры и дефисы ("café" → "cafe"). */
export function wordToFileName(word) {
  const slug = word
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // убираем диакритику: é → e
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug}.mp3`;
}

/**
 * Создаёт проигрыватель слов из набора аудиофайлов.
 * @param {string} baseUrl — адрес папки с manifest.json и mp3 (оканчивается на "/")
 */
export async function createAudioLibrary(baseUrl) {
  let files = {};
  try {
    const response = await fetch(new URL('manifest.json', baseUrl));
    if (response.ok) files = (await response.json()).files ?? {};
  } catch {
    // Нет манифеста — значит, аудио ещё не сгенерировано. Это не ошибка.
  }

  let current = null;

  return {
    /** Сколько слов озвучено файлами. */
    size: Object.keys(files).length,

    /** Есть ли готовый файл для слова. */
    has(word) {
      return Object.hasOwn(files, word.toLowerCase());
    },

    /**
     * Проиграть слово.
     * @param {string} word
     * @param {{ rate?: number }} [options] — скорость, 0.5–1.5 (высота голоса не меняется)
     * @returns {Promise<void>} завершается, когда слово прозвучало
     */
    play(word, { rate = 1 } = {}) {
      const file = this.has(word) && files[word.toLowerCase()];
      if (!file) return Promise.reject(new Error(`Нет аудио для слова «${word}»`));
      this.stop();
      const audio = new Audio(new URL(file, baseUrl));
      audio.playbackRate = rate;
      audio.preservesPitch = true;

      return new Promise((resolve, reject) => {
        // При быстрой смене слова play() может отклониться раньше события pause.
        current = () => {
          resolve();
          audio.pause();
        };
        audio.onended = () => resolve();
        audio.onpause = () => resolve();
        audio.onerror = () => reject(new Error(`Не удалось загрузить ${file}`));
        audio.play().catch(reject);
      });
    },

    /** Остановить текущее слово. */
    stop() {
      if (current) {
        current();
        current = null;
      }
    },
  };
}
