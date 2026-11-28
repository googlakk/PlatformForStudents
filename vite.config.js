import { defineConfig } from 'vite';
import { readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Каждый тренажёр живёт в своей папке: trainers/<имя>/index.html.
// Этот код сам находит все тренажёры, поэтому при добавлении нового
// тренажёра менять этот файл НЕ нужно.
// Папки, имя которых начинается с "_" (например, _template), пропускаются.
const trainersDir = resolve(import.meta.dirname, 'trainers');

const trainerPages = Object.fromEntries(
  readdirSync(trainersDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .filter((entry) => existsSync(resolve(trainersDir, entry.name, 'index.html')))
    .map((entry) => [entry.name, resolve(trainersDir, entry.name, 'index.html')]),
);

export default defineConfig({
  // Относительные пути, чтобы сайт работал на GitHub Pages в любой папке.
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        ...trainerPages,
      },
    },
  },
});
