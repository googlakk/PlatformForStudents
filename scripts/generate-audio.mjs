// Генерирует mp3 со словами SpellingBee британским голосом ElevenLabs.
//
// Запуск (нужен ключ API ElevenLabs):
//   ELEVENLABS_API_KEY=... node scripts/generate-audio.mjs
//
// Обычно скрипт запускается не вручную, а в GitHub Actions
// (.github/workflows/generate-audio.yml), где ключ хранится как секрет.
//
// Скрипт озвучивает только слова, для которых ещё нет файла, поэтому
// после добавления новых слов его можно просто запустить ещё раз.
// Настройки через переменные окружения:
//   ELEVENLABS_VOICE_ID — голос (по умолчанию Alice, британский акцент)
//   ELEVENLABS_MODEL_ID — модель (по умолчанию eleven_multilingual_v2)
//   AUDIO_LIMIT         — озвучить не больше N слов (для пробного запуска)
import { readFile, writeFile, readdir, mkdir, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { wordToFileName } from '../src/shared/audio.js';

const root = resolve(import.meta.dirname, '..');
const wordsDir = join(root, 'trainers/spelling-bee/words');
const outDir = join(root, 'public/audio/spelling-bee');

const apiKey = process.env.ELEVENLABS_API_KEY;
const voiceId = process.env.ELEVENLABS_VOICE_ID || 'Xb7hH8MSUJpSbSDYk0k2'; // Alice — British
const modelId = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';
const limit = Number(process.env.AUDIO_LIMIT) || Infinity;
const CONCURRENCY = 4;

if (!apiKey) {
  console.error('Нет ключа: задай переменную окружения ELEVENLABS_API_KEY');
  process.exit(1);
}

/** Все уникальные слова из всех уровней. */
async function collectAllWords() {
  const words = new Map(); // ключ — слово в нижнем регистре
  for (const name of await readdir(wordsDir)) {
    if (!name.endsWith('.json')) continue;
    const level = JSON.parse(await readFile(join(wordsDir, name), 'utf8'));
    for (const round of level.rounds) {
      for (const { word } of round.words) words.set(word.toLowerCase(), word);
    }
  }
  return words;
}

const exists = (path) =>
  access(path).then(
    () => true,
    () => false,
  );

/** Один запрос к ElevenLabs, с повтором при перегрузке (429/5xx). */
async function synthesize(text, attempt = 1) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_64`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: modelId,
      language_code: modelId.includes('multilingual_v2') ? undefined : 'en',
      voice_settings: { stability: 0.75, similarity_boost: 0.75, speed: 0.9 },
    }),
  });
  if ((response.status === 429 || response.status >= 500) && attempt < 5) {
    await new Promise((r) => setTimeout(r, 2000 * attempt));
    return synthesize(text, attempt + 1);
  }
  if (!response.ok) {
    throw new Error(`ElevenLabs ${response.status}: ${await response.text()}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

const words = await collectAllWords();
await mkdir(outDir, { recursive: true });

// Проверяем, что у двух разных слов не получилось одно имя файла.
const byFile = new Map();
for (const key of words.keys()) {
  const file = wordToFileName(key);
  if (byFile.has(file)) throw new Error(`Одно имя файла для «${byFile.get(file)}» и «${key}»`);
  byFile.set(file, key);
}

const manifestPath = join(outDir, 'manifest.json');
const manifest = (await exists(manifestPath))
  ? JSON.parse(await readFile(manifestPath, 'utf8'))
  : { files: {} };

const todo = [];
for (const [key, word] of words) {
  const file = wordToFileName(key);
  if (await exists(join(outDir, file))) manifest.files[key] = file;
  else todo.push({ key, word, file });
}
const queue = todo.slice(0, limit);
console.log(
  `Слов всего: ${words.size}. Уже озвучено: ${words.size - todo.length}. Сейчас: ${queue.length}.`,
);

let done = 0;
let failed = 0;
async function worker() {
  while (queue.length > 0) {
    const { key, word, file } = queue.shift();
    try {
      await writeFile(join(outDir, file), await synthesize(`${word}.`));
      manifest.files[key] = file;
      done += 1;
      if (done % 50 === 0) console.log(`…озвучено ${done}`);
    } catch (error) {
      failed += 1;
      console.error(`✗ ${word}: ${error.message}`);
      if (String(error.message).includes('quota')) queue.length = 0; // кредиты кончились
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// Сортируем, чтобы в git были аккуратные диффы.
manifest.voice = voiceId;
manifest.model = modelId;
manifest.files = Object.fromEntries(
  Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)),
);
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `Готово: ${done} новых, ошибок: ${failed}. В манифесте: ${Object.keys(manifest.files).length}.`,
);
if (failed > 0) process.exitCode = 1;
