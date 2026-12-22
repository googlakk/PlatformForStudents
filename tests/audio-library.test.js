import { afterEach, expect, it, vi } from 'vitest';
import { createAudioLibrary } from '../src/shared/audio.js';

afterEach(() => vi.unstubAllGlobals());

it('остановка во время загрузки не вызывает резервную озвучку', async () => {
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    json: async () => ({ files: { cat: 'cat.mp3' } }),
  }));
  vi.stubGlobal(
    'Audio',
    class {
      play() {
        return new Promise((_, reject) => {
          this.pause = () => reject(new Error('interrupted'));
        });
      }
    },
  );
  const library = await createAudioLibrary('https://example.org/audio/');
  expect(library.has('constructor')).toBe(false);
  const playback = library.play('Cat');
  library.stop();
  await expect(playback).resolves.toBeUndefined();
});
