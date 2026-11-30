// Импорт озвучки слов SpellingBee, сгенерированной в ElevenLabs.
//
// Как это работает:
//   1. Слова озвучиваются пачками (по ~100 слов) через коннектор ElevenLabs:
//      «word. <break time="1.2s" /> word. …» — между словами длинная пауза.
//   2. Ссылки на готовые mp3 пачек записываются в scripts/audio-import/batches.json.
//   3. Workflow «Import audio» запускает этот скрипт: он скачивает каждую пачку,
//      находит паузы (ffmpeg silencedetect) и режет запись на отдельные слова.
//   4. Готовые файлы и manifest.json попадают в public/audio/spelling-bee/.
//
// Если число найденных слов в пачке не совпало с ожидаемым, пачка пропускается
// (такие слова озвучит голос браузера), а в логе пишется предупреждение.
//
// Нужен ffmpeg. Запуск: node scripts/import-audio.mjs
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { wordToFileName } from '../src/shared/audio.js';
import { speechSegments } from './audio-segments.js';

const run = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const batchesPath = join(root, 'scripts/audio-import/batches.json');
const outDir = join(root, 'public/audio/spelling-bee');
const manifestPath = join(outDir, 'manifest.json');

async function duration(file) {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    file,
  ]);
  return Number(stdout.trim());
}

async function detect(file, minSilence) {
  const { stderr } = await run('ffmpeg', [
    '-hide_banner',
    '-i',
    file,
    '-af',
    `silencedetect=noise=-45dB:d=${minSilence}`,
    '-f',
    'null',
    '-',
  ]);
  return stderr;
}

async function importBatch(batch, workDir, index) {
  const source = join(workDir, `batch-${index}.mp3`);
  const response = await fetch(batch.url);
  if (!response.ok) throw new Error(`скачивание: HTTP ${response.status}`);
  await writeFile(source, Buffer.from(await response.arrayBuffer()));

  const total = await duration(source);
  // Пробуем несколько порогов паузы: внутри слова пауз длиннее 0.5 с не бывает.
  let segments = [];
  for (const minSilence of [0.7, 0.6, 0.8, 0.5, 0.9]) {
    segments = speechSegments(await detect(source, minSilence), total);
    if (segments.length === batch.words.length) break;
  }
  if (segments.length !== batch.words.length) {
    throw new Error(`нашлось ${segments.length} слов вместо ${batch.words.length}`);
  }

  const files = {};
  for (const [i, word] of batch.words.entries()) {
    const { start, end } = segments[i];
    const file = wordToFileName(word);
    await run('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-ss',
      String(Math.max(0, start - 0.1)),
      '-to',
      String(Math.min(total, end + 0.15)),
      '-i',
      source,
      '-ac',
      '1',
      '-ar',
      '44100',
      '-b:a',
      '64k',
      join(outDir, file),
    ]);
    files[word.toLowerCase()] = file;
  }
  return files;
}

const config = JSON.parse(await readFile(batchesPath, 'utf8'));
await mkdir(outDir, { recursive: true });
let manifest = { files: {} };
try {
  manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
} catch {
  // манифеста ещё нет — создадим
}

const workDir = await mkdtemp(join(tmpdir(), 'audio-'));
let ok = 0;
const failed = [];
for (const [index, batch] of config.batches.entries()) {
  try {
    const files = await importBatch(batch, workDir, index);
    Object.assign(manifest.files, files);
    ok += Object.keys(files).length;
    console.log(`✓ пачка ${index + 1}: ${batch.words.length} слов`);
  } catch (error) {
    failed.push(batch);
    console.warn(`✗ пачка ${index + 1} (${batch.words[0]}…): ${error.message}`);
  }
}

manifest.voice = config.voice ?? manifest.voice;
manifest.model = config.model ?? manifest.model;
manifest.files = Object.fromEntries(
  Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)),
);
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

// Неудачные пачки остаются в файле, чтобы их было видно и можно было переделать.
config.batches = failed;
await writeFile(batchesPath, JSON.stringify(config, null, 2) + '\n');
console.log(
  `Готово: ${ok} слов. Неудачных пачек: ${failed.length}. В манифесте: ${Object.keys(manifest.files).length}.`,
);
