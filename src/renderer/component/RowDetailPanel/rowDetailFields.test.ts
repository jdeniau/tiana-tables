import { describe, expect, test } from 'vitest';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import { tableField } from '../../../sql/resultField.testing';
import type { ResultRow } from '../../../sql/types';
import {
  filterRowDetailFields,
  rowDetailFields,
  rowKeyText,
} from './rowDetailFields';

const field = (name: string, kind: FieldKind): ResultField =>
  tableField('shop', 'article', name, kind);

const FIELDS: Array<ResultField> = [
  field('title', FieldKind.String),
  field('id', FieldKind.Number),
  field('deleted_at', FieldKind.DateTime),
  field('meta', FieldKind.Json),
];

const ROW = {
  title: 'Tramway',
  id: 12,
  deleted_at: null,
  meta: '{"a":1}',
};

/** the label the grid shows after `author_id`, by its column id */
const AUTHOR_LABELS = new Map([
  ['author_id', (row: ResultRow) => `Author ${String(row.author_id)}`],
]);

describe('rowDetailFields', () => {
  test('leads with the key, and keeps each field at its position in the result', () => {
    expect(
      rowDetailFields(ROW, FIELDS, 'shop', ['id'], false).map(
        ({ field, fieldIndex }) => [field.name, fieldIndex]
      )
    ).toEqual([
      ['id', 1],
      ['title', 0],
      ['deleted_at', 2],
      ['meta', 3],
    ]);
  });

  test('reads a row of an array by position, homonyms included', () => {
    const fields = [
      field('id', FieldKind.Number),
      field('id', FieldKind.Number),
    ];
    const row = [1, 2] as unknown as ResultRow;

    expect(
      rowDetailFields(row, fields, 'shop', undefined, true).map(
        ({ value }) => value
      )
    ).toEqual([1, 2]);
  });

  test('gives a foreign key the label the grid shows after it', () => {
    expect(
      rowDetailFields(
        { ...ROW, author_id: 4 },
        [field('author_id', FieldKind.Number), ...FIELDS],
        'shop',
        ['id'],
        false,
        AUTHOR_LABELS
      ).map(({ field, label }) => [field.name, label])
    ).toEqual([
      ['id', undefined],
      ['author_id', 'Author 4'],
      ['title', undefined],
      ['deleted_at', undefined],
      ['meta', undefined],
    ]);
  });

  test('finds the label of a row of an array by the position of its field', () => {
    const fields = [
      field('author_id', FieldKind.Number),
      field('author_id', FieldKind.Number),
      field('title', FieldKind.String),
    ];
    const row = [4, 5, 'Tramway'] as unknown as ResultRow;
    const labels = new Map([
      ['1:author_id', (one: ResultRow) => `Author ${String(one[1])}`],
    ]);

    expect(
      rowDetailFields(row, fields, 'shop', undefined, true, labels).map(
        ({ label }) => label
      )
    ).toEqual([undefined, 'Author 5', undefined]);
  });

  // `SELECT id AS article, archive.article.id, 1 AS n FROM article, archive.article`
  test('gives a field the column it is read from, only in a table of the database', () => {
    const fields = [
      { ...field('id', FieldKind.Number), name: 'article' },
      tableField('archive', 'article', 'id', FieldKind.Number),
      { name: 'n', kind: FieldKind.Number, origin: null },
    ];
    const row = [12, 3, 1] as unknown as ResultRow;

    expect(
      rowDetailFields(row, fields, 'shop', undefined, true).map(
        ({ origin }) => origin
      )
    ).toEqual([
      { database: 'shop', table: 'article', column: 'id' },
      null,
      null,
    ]);
  });

  test('gives the text the detail modal shows', () => {
    expect(
      rowDetailFields(ROW, FIELDS, 'shop', undefined, false).map(
        ({ text }) => text
      )
    ).toEqual(['Tramway', '12', '', '{\n  "a": 1\n}']);
  });
});

describe('filterRowDetailFields', () => {
  const all = rowDetailFields(ROW, FIELDS, 'shop', undefined, false);
  const names = (query: string) =>
    filterRowDetailFields(all, query).map(({ field }) => field.name);

  test('keeps the fields whose name holds the query, whatever the case', () => {
    expect(names(' DEL ')).toEqual(['deleted_at']);
  });

  test('keeps the fields whose value holds the query', () => {
    expect(names('tram')).toEqual(['title']);
  });

  test('ignores the accents, and takes the words in any order', () => {
    expect(names('trâm')).toEqual(['title']);
    expect(names('tramway title')).toEqual(['title']);
  });

  test('keeps the fields whose label holds the query', () => {
    const labelled = rowDetailFields(
      { ...ROW, author_id: 4 },
      [...FIELDS, field('author_id', FieldKind.Number)],
      'shop',
      undefined,
      false,
      AUTHOR_LABELS
    );

    expect(
      filterRowDetailFields(labelled, 'AUTHOR 4').map(({ field }) => field.name)
    ).toEqual(['author_id']);
  });
});

describe('rowKeyText', () => {
  test('names a row by its key', () => {
    expect(rowKeyText({ a: 1, b: 'x' }, ['a', 'b'])).toBe('a = 1, b = x');
  });

  test('names nothing without a key', () => {
    expect(rowKeyText(ROW, [])).toBeNull();
    expect(rowKeyText(ROW, undefined)).toBeNull();
  });
});
