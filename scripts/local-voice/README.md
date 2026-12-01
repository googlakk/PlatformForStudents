# Локальная озвучка слов (голос из «Слова и счёта»)

Так сделаны mp3 в `public/audio/spelling-bee/` и `public/audio/tak-tabysh/`.
Нужен проект «Слово и счёт» (`~/spelling-bee`) с его окружением `tts/.venv`
(OmniVoice, ffmpeg) и видеокарта с ~4 ГБ памяти. Скачивать ничего не нужно.

- `export_english.py` — английские слова из `manifest.json`. Берёт запись из кэша
  `~/.cache/spelling-bee-tts`, а если слова там нет — озвучивает его тем же кодом и тем же
  образцом голоса (`tts/refs/en.wav`), скорость 0,88. Сохраняет `<слово>.mp3` с тишиной 0,25 с
  перед словом и 0,4 с после.

  ```bash
  PLAT=/путь/к/этому/репозиторию OUTDIR=/куда/сохранить \
    ~/spelling-bee/tts/.venv/bin/python scripts/local-voice/export_english.py
  ```

  Две копии можно запустить параллельно (на 8 ГБ видеокарты — две, не больше):
  `NSHARD=2 SHARD=0` и `NSHARD=2 SHARD=1`. Уже готовые файлы пропускаются.

- `export_kyrgyz.py` — 36 слов «Так табыш» из кэша (видеокарта не нужна):
  `python scripts/local-voice/export_kyrgyz.py /путь/к/репозиторию`.

Workflow «Generate audio» (ElevenLabs) эти файлы перезапишет — запускать его не нужно.
