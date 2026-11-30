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
import { parseSilences, splitByLongestGaps, isSuspiciousLength } from './audio-segments.js';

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

async function detect(file, noise, minSilence) {
  const { stderr } = await run('ffmpeg', [
    '-hide_banner',
    '-i',
    file,
    '-af',
    `silencedetect=noise=${noise}dB:d=${minSilence}`,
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
  // Подбираем чувствительность: нужно найти хотя бы (слов − 1) пауз между словами.
  let segments = null;
  let found = 0;
  for (const [noise, minSilence] of [
    [-40, 0.12],
    [-35, 0.12],
    [-35, 0.08],
    [-30, 0.08],
    [-45, 0.08],
  ]) {
    const silences = parseSilences(await detect(source, noise, minSilence), total);
    found = Math.max(found, silences.length);
    segments = splitByLongestGaps(silences, total, batch.words.length);
    if (segments) {
      console.log(`  паузы: ${noise} dB, ${minSilence} с → ${silences.length}`);
      break;
    }
  }
  if (!segments) {
    throw new Error(`пауз меньше, чем слов (максимум ${found} на ${batch.words.length})`);
  }

  const files = {};
  for (const [i, word] of batch.words.entries()) {
    const { start, end } = segments[i];
    // Запас по краям, но не больше половины паузы до соседнего слова.
    const before = Math.min(0.1, (start - (segments[i - 1]?.end ?? 0)) / 2);
    const after = Math.min(0.15, ((segments[i + 1]?.start ?? total) - end) / 2);
    const file = wordToFileName(word);
    if (isSuspiciousLength(word, end - start)) {
      suspicious.push({ word, seconds: Number((end - start).toFixed(2)) });
      continue; // такое слово озвучит браузер, а в отчёте оно будет видно
    }
    await run('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-ss',
      String(Math.max(0, start - before)),
      '-to',
      String(Math.min(total, end + after)),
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
const suspicious = [];
const imported = [];
let ok = 0;
const failed = [];
const errors = [];
for (const [index, batch] of config.batches.entries()) {
  try {
    const files = await importBatch(batch, workDir, index);
    Object.assign(manifest.files, files);
    imported.push(...Object.keys(files));
    ok += Object.keys(files).length;
    console.log(`✓ пачка ${index + 1}: ${batch.words.length} слов`);
  } catch (error) {
    failed.push(batch);
    errors.push({ first: batch.words[0], error: error.message });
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
await writeFile(
  join(root, 'scripts/audio-import/report.json'),
  JSON.stringify({ imported, suspicious, failedBatches: failed.length, errors }, null, 2) + '\n',
);
if (suspicious.length > 0) console.warn('Подозрительные слова:', suspicious);
console.log(
  `Готово: ${ok} слов. Неудачных пачек: ${failed.length}. В манифесте: ${Object.keys(manifest.files).length}.`,
);
