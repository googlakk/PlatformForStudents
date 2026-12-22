// Отчёт тестирования в виде листов Excel.
// Возвращает данные для библиотеки write-excel-file: [{ sheet, data, columns }].
// Сам файл создаётся в teacher.js — здесь только таблицы, чтобы их легко было проверить.
import { seconds } from './class-test.js';
import { multipliersText } from './test-settings.ts';

const BOLD = { fontWeight: 'bold' };
const HEAD = { fontWeight: 'bold', backgroundColor: '#EFE6DA' };
const STATUS = { done: 'прошёл', absent: 'не было', waiting: 'не проходил' };

const head = (titles) => titles.map((value) => ({ value, ...HEAD }));
const tablesText = (tables) => tables.map((t) => `× ${t}`).join(', ');

/**
 * test   — { config, createdAt, createdBy };
 * cls    — { name, examiner, pupils };
 * report — результат classReport(test, cls).
 */
export function reportSheets(test, cls, report) {
  const { config } = test;
  const date = new Date(test.createdAt).toLocaleDateString('ru-RU');

  // Лист 1: итоги по ученикам
  const summary = [
    [{ value: `Таблица умножения — отчёт по классу ${cls.name}`, ...BOLD, fontSize: 14 }],
    [`Дата: ${date}`],
    [`Проверяющий: ${cls.examiner || test.createdBy || '—'}`],
    [
      `Таблицы: ${tablesText(config.tables)} · на что умножаем: ${multipliersText(config)} · вопросов: ${config.count === 'all' ? 'все' : config.count} · ` +
        `время на вопрос: ${config.seconds ? `${config.seconds} с` : 'без лимита'}`,
    ],
    [
      `Средний результат: ${report.average ?? '—'}% · среднее время: ${seconds(report.avgMs)} с · ` +
        `прошли: ${report.done} из ${cls.pupils.length}`,
    ],
    [],
    head([
      '№',
      'Ученик',
      'Статус',
      'Верно',
      'Всего',
      'Результат, %',
      'Ср. время, с',
      'Слабые таблицы',
    ]),
    ...report.pupils.map((pupil, index) => [
      index + 1,
      pupil.name,
      pupil.status === 'done' && pupil.outdated
        ? 'прошёл по старым настройкам'
        : STATUS[pupil.status],
      pupil.status === 'done' ? pupil.right : null,
      pupil.status === 'done' ? pupil.total : null,
      pupil.status === 'done' ? pupil.percent : null,
      pupil.status === 'done' && pupil.avgMs !== null
        ? Number((pupil.avgMs / 1000).toFixed(1))
        : null,
      pupil.status === 'done' ? tablesText(pupil.weak) || '—' : null,
    ]),
  ];

  // Лист 2: все ответы каждого ученика
  const answers = [
    head(['Ученик', 'Пример', 'Ответ ученика', 'Верный ответ', 'Верно', 'Время, с']),
  ];
  for (const pupil of report.pupils.filter((p) => p.status === 'done')) {
    for (const answer of pupil.answers) {
      answers.push([
        pupil.name,
        `${answer.a} × ${answer.b}`,
        answer.given ?? 'не успел',
        answer.a * answer.b,
        answer.correct ? 'да' : 'нет',
        answer.timedOut ? null : Number((answer.ms / 1000).toFixed(1)),
      ]);
    }
  }

  // Лист 3: какие факты класс знает хуже всего
  const facts = [
    head(['Пример', 'Верно в классе, %', 'Ответов']),
    ...Object.entries(report.factPercent)
      .sort((x, y) => x[1] - y[1])
      .map(([key, percent]) => {
        const [a, b] = key.split('x');
        const total = report.pupils
          .filter((p) => p.status === 'done')
          .reduce((sum, p) => sum + p.answers.filter((answer) => answer.key === key).length, 0);
        return [`${a} × ${b}`, percent, total];
      }),
  ];

  return [
    {
      sheet: 'Итоги',
      data: summary,
      columns: [
        { width: 5 },
        { width: 28 },
        { width: 13 },
        {},
        {},
        { width: 13 },
        { width: 13 },
        { width: 18 },
      ],
    },
    {
      sheet: 'Ответы',
      data: answers,
      columns: [{ width: 28 }, { width: 10 }, { width: 15 }, { width: 14 }, {}, {}],
      stickyRowsCount: 1,
    },
    {
      sheet: 'Факты',
      data: facts,
      columns: [{ width: 10 }, { width: 18 }, {}],
      stickyRowsCount: 1,
    },
  ];
}

/** Имя файла: «Таблица умножения — 3Б — 2026-12-02.xlsx». */
export function reportFileName(cls, test) {
  const day = new Date(test.createdAt).toISOString().slice(0, 10);
  const name = cls.name.replace(/[\\/:*?"<>|«»]/g, '').trim();
  return `Таблица умножения — ${name} — ${day}.xlsx`;
}
