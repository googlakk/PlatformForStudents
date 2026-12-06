// Запускает расписание показа (logic/timeline.ts) на настоящих таймерах.
import type { Step } from '../logic/timeline.ts';

export interface FlashHandlers {
  countdown(text: string): void;
  number(index: number): void;
  blank(): void;
  done(): void;
}

/** Запускает показ. Возвращает функцию «стоп» — например, если ученик вышел с экрана. */
export function runTimeline(steps: readonly Step[], handlers: FlashHandlers): () => void {
  const started = performance.now();
  let timer = 0;
  let next = 0;

  const tick = (): void => {
    const now = performance.now() - started;
    // Выполняем все шаги, время которых наступило (если вкладка «подвисла», догоняем).
    while (next < steps.length && (steps[next]?.at ?? Infinity) <= now + 4) {
      const step = steps[next] as Step;
      next += 1;
      if (step.show === 'countdown') handlers.countdown(step.text);
      else if (step.show === 'number') handlers.number(step.index);
      else if (step.show === 'blank') handlers.blank();
      else handlers.done();
    }
    const upcoming = steps[next];
    // Считаем задержку от начала, а не от прошлого шага, — так ошибки таймера не копятся.
    if (upcoming)
      timer = window.setTimeout(tick, Math.max(0, upcoming.at - (performance.now() - started)));
  };

  tick();
  return () => window.clearTimeout(timer);
}
