import { describe, expect, test } from 'vitest';
import { NotEditableReason } from '../../../../sql/columnEditing';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import { tableField } from '../../../../sql/resultField.testing';
import type { TableKeys } from '../../../../sql/tableKeys';
import type { ResultRow } from '../../../../sql/types';
import {
  type ResultDiff,
  RowChange,
  RowMatching,
  diffResults,
} from './resultDiff';

const FIELDS: Array<ResultField> = [
  tableField('shop', 'article', 'id', FieldKind.Number),
  tableField('shop', 'article', 'titre', FieldKind.String),
  tableField('shop', 'article', 'prix', FieldKind.Number),
];

const KEYED: TableKeys = {
  byTable: { article: { primaryKey: ['id'] } },
  withoutTable: NotEditableReason.UnknownColumn,
  viewFields: [],
};

const UNKEYED: TableKeys = {
  byTable: { article: { reason: NotEditableReason.KeyNotInResult } },
  withoutTable: NotEditableReason.UnknownColumn,
  viewFields: [],
};

const result = (rows: Array<Array<unknown>>, fields = FIELDS) => ({
  rows: rows as Array<unknown> as Array<ResultRow>,
  fields,
});

/** each row shown, its change, and the values it held where it changed */
const shown = (diff: ResultDiff<ResultRow> | null) =>
  diff?.rows.map((row, index) => {
    const { change, was } = diff.diffs[index];

    return was ? [row, change, Object.fromEntries(was)] : [row, change];
  });

describe('diffResults', () => {
  test('matches the rows by primary key, each removed one after the row it followed', () => {
    const diff = diffResults(
      result([
        [1, 'Le Fil', 12],
        [2, 'La Trame', 8],
        [3, 'La Navette', 5],
        [4, 'Le Métier', 20],
      ]),
      result([
        [1, 'Le Fil', 14],
        [3, 'La Navette', 5],
        [5, 'La Bobine', 3],
      ]),
      true,
      KEYED,
      'shop'
    );

    expect(diff?.matching).toBe(RowMatching.PrimaryKey);
    expect(shown(diff)).toEqual([
      [[1, 'Le Fil', 14], RowChange.Changed, { 2: 12 }],
      [[2, 'La Trame', 8], RowChange.Removed],
      [[3, 'La Navette', 5], RowChange.Same],
      [[4, 'Le Métier', 20], RowChange.Removed],
      [[5, 'La Bobine', 3], RowChange.Added],
    ]);
    expect(diff?.currentIndexes).toEqual([0, -1, 1, -1, 2]);
    expect(diff?.counts).toEqual({
      [RowChange.Added]: 1,
      [RowChange.Removed]: 2,
      [RowChange.Changed]: 1,
      [RowChange.Same]: 1,
    });
  });

  test('puts a removed row that led the kept result first', () => {
    const diff = diffResults(
      result([
        [1, 'Le Fil', 12],
        [2, 'La Trame', 8],
      ]),
      result([[2, 'La Trame', 8]]),
      true,
      KEYED,
      'shop'
    );

    expect(shown(diff)).toEqual([
      [[1, 'Le Fil', 12], RowChange.Removed],
      [[2, 'La Trame', 8], RowChange.Same],
    ]);
  });

  test('follows the order of the current result when the rows moved', () => {
    const diff = diffResults(
      result([
        [1, 'Le Fil', 12],
        [2, 'La Trame', 8],
        [3, 'La Navette', 5],
      ]),
      result([
        [3, 'La Navette', 5],
        [1, 'Le Fil', 12],
      ]),
      true,
      KEYED,
      'shop'
    );

    expect(shown(diff)).toEqual([
      [[3, 'La Navette', 5], RowChange.Same],
      [[1, 'Le Fil', 12], RowChange.Same],
      [[2, 'La Trame', 8], RowChange.Removed],
    ]);
  });

  test('matches by content without a primary key: a changed row is removed and added, a repeated row matched once each', () => {
    const diff = diffResults(
      result([
        [1, 'Le Fil', 12],
        [1, 'Le Fil', 12],
        [2, 'La Trame', 8],
      ]),
      result([
        [1, 'Le Fil', 12],
        [2, 'La Trame', 9],
      ]),
      true,
      UNKEYED,
      'shop'
    );

    expect(diff?.matching).toBe(RowMatching.Content);
    expect(shown(diff)).toEqual([
      [[1, 'Le Fil', 12], RowChange.Same],
      [[1, 'Le Fil', 12], RowChange.Removed],
      [[2, 'La Trame', 8], RowChange.Removed],
      [[2, 'La Trame', 9], RowChange.Added],
    ]);
    expect(
      shown(
        diffResults(
          result([[1, 'Le Fil', 12]]),
          result([
            [1, 'Le Fil', 12],
            [1, 'Le Fil', 12],
          ]),
          true,
          UNKEYED,
          'shop'
        )
      )
    ).toEqual([
      [[1, 'Le Fil', 12], RowChange.Same],
      [[1, 'Le Fil', 12], RowChange.Added],
    ]);
  });

  test('matches by content when a key shows twice in a result, as an article per tag', () => {
    const diff = diffResults(
      result([
        [1, 'Le Fil', 12],
        [1, 'Le Fil', 12],
      ]),
      result([[1, 'Le Fil', 14]]),
      true,
      KEYED,
      'shop'
    );

    expect(diff?.matching).toBe(RowMatching.Content);
  });

  test('matches by content when a key column is read through a view', () => {
    const diff = diffResults(
      result([[1, 'Le Fil', 12]]),
      result([[1, 'Le Fil', 14]]),
      true,
      { ...KEYED, viewFields: [0] },
      'shop'
    );

    expect(diff?.matching).toBe(RowMatching.Content);
  });

  test('matches by the keys of every table the result reads', () => {
    const fields = [
      tableField('shop', 'article', 'id', FieldKind.Number),
      tableField('shop', 'tag', 'id', FieldKind.Number),
      tableField('shop', 'tag', 'titre', FieldKind.String),
    ];
    const diff = diffResults(
      result(
        [
          [1, 10, 'presse'],
          [1, 11, 'tissu'],
        ],
        fields
      ),
      result(
        [
          [1, 10, 'presse'],
          [1, 11, 'laine'],
        ],
        fields
      ),
      true,
      {
        ...KEYED,
        byTable: {
          article: { primaryKey: ['id'] },
          tag: { primaryKey: ['id'] },
        },
      },
      'shop'
    );

    expect(diff?.matching).toBe(RowMatching.PrimaryKey);
    expect(shown(diff)?.[1]).toEqual([
      [1, 11, 'laine'],
      RowChange.Changed,
      { 2: 'tissu' },
    ]);
  });

  test('tells apart a number from its text, NULL from an empty text, and bytes by their content', () => {
    const fields = [
      tableField('shop', 'article', 'id', FieldKind.Number),
      tableField('shop', 'article', 'code', FieldKind.String),
      tableField('shop', 'article', 'note', FieldKind.String),
      tableField('shop', 'article', 'hash', FieldKind.Binary),
    ];
    const diff = diffResults(
      result([[1, 7, null, new Uint8Array([1, 2])]], fields),
      result([[1, '7', '', new Uint8Array([1, 2])]], fields),
      true,
      KEYED,
      'shop'
    );

    expect(shown(diff)).toEqual([
      [
        [1, '7', '', new Uint8Array([1, 2])],
        RowChange.Changed,
        { 1: 7, 2: null },
      ],
    ]);
  });

  test('reads the rows by field name when they are not arrays', () => {
    const diff = diffResults(
      {
        rows: [{ id: 1, titre: 'Le Fil', prix: 12 }],
        fields: FIELDS,
      },
      {
        rows: [{ id: 1, titre: 'Le Fil', prix: 14 }],
        fields: FIELDS,
      },
      false,
      KEYED,
      'shop'
    );

    expect(shown(diff)).toEqual([
      [{ id: 1, titre: 'Le Fil', prix: 14 }, RowChange.Changed, { 2: 12 }],
    ]);
  });

  test('compares nothing once the columns changed', () => {
    expect(
      diffResults(
        result([[1, 'Le Fil', 12]]),
        result([[1, 'Le Fil']], FIELDS.slice(0, 2)),
        true,
        KEYED,
        'shop'
      )
    ).toBeNull();
    expect(
      diffResults(
        result([[1, 'Le Fil', 12]]),
        result(
          [[1, 'Le Fil', 12]],
          FIELDS.with(
            2,
            tableField('shop', 'article', 'prix', FieldKind.String)
          )
        ),
        true,
        KEYED,
        'shop'
      )
    ).toBeNull();
  });

  test('lists the rows removed in a time that grows with their count, not its square', () => {
    const rows = Array.from({ length: 50_000 }, (_, id) => [id, 'Le Fil', 12]);
    const started = performance.now();
    const diff = diffResults(result(rows), result([]), true, KEYED, 'shop');

    // 0.07 s, 5.7 s when each removed row copied those before it
    expect(performance.now() - started).toBeLessThan(1000);
    expect(diff?.counts[RowChange.Removed]).toBe(50_000);
  });

  test('compares an expression whose kind SQLite read from other values', () => {
    const doubled = (kind: FieldKind) =>
      FIELDS.with(2, { name: 'double', origin: null, kind });

    expect(
      shown(
        diffResults(
          result([], doubled(FieldKind.Unknown)),
          result([[1, 'Le Fil', 24]], doubled(FieldKind.Number)),
          true,
          KEYED,
          'shop'
        )
      )
    ).toEqual([[[1, 'Le Fil', 24], RowChange.Added]]);
  });
});
