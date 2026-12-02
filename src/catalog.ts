// Каталог на главной: какой тренажёр показать в «Продолжить» и как разложить остальные по разделам.
// Здесь только расчёты — их проверяют тесты (tests/catalog.test.ts).

export interface Subject {
  id: string;
  title: string;
  star?: string;
}

export interface Trainer {
  id: string;
  title: string;
  description: string;
  icon: string;
  subject?: string;
  planet?: string;
  number?: string;
  tag?: string;
  start?: { text: string; query?: string };
}

export interface Section<T extends Trainer> {
  subject: Subject;
  trainers: T[];
}

/** Тренажёр для «Продолжить»: последний открытый, а если его нет (или он удалён) — первый в списке. */
export function pickContinue<T extends Trainer>(trainers: readonly T[], lastId: string | null): T {
  const found = trainers.find((t) => t.id === lastId);
  const first = trainers[0];
  if (!first) throw new Error('Список тренажёров пуст');
  return found ?? first;
}

/**
 * Раскладывает тренажёры по разделам в порядке subjects.
 * Тренажёр без раздела (или с неизвестным) попадает в «Другое» в конце.
 * Пустые разделы не показываем.
 */
export function groupBySubject<T extends Trainer>(
  trainers: readonly T[],
  subjects: readonly Subject[],
): Section<T>[] {
  const known = new Set(subjects.map((s) => s.id));
  const sections = subjects.map((subject) => ({
    subject,
    trainers: trainers.filter((t) => t.subject === subject.id),
  }));
  const other = trainers.filter((t) => !t.subject || !known.has(t.subject));
  if (other.length > 0)
    sections.push({ subject: { id: 'other', title: 'Другое' }, trainers: other });
  return sections.filter((section) => section.trainers.length > 0);
}

/** «Тренажёр №02 · Математика» */
export function tagText(trainer: Trainer): string {
  const number = trainer.number ? ` №${trainer.number}` : '';
  return `Тренажёр${number}${trainer.tag ? ` · ${trainer.tag}` : ''}`;
}
