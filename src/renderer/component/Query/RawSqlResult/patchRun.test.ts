import { describe, expect, test } from 'vitest';
import { NotEditableReason } from '../../../../sql/columnEditing';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import { tableField } from '../../../../sql/resultField.testing';
import type { ResultRow } from '../../../../sql/types';
import type { StatementOutcome } from './RowDataPacketResult';
import { patchRun } from './patchRun';

const field = (table: string, column: string, name = column): ResultField => ({
  ...tableField('shop', table, column, FieldKind.String),
  name,
});

/** a statement answering `rows`, as arrays: the page asks for them so */
function selected(
  fields: Array<ResultField>,
  rows: Array<Array<unknown>>,
  viewFields: Array<number> = []
): StatementOutcome {
  return {
    sql: 'SELECT …',
    result: [rows as Array<unknown> as Array<ResultRow>, fields],
    hasLimit: false,
    durationMs: 1,
    tableKeys: {
      byTable: {},
      withoutTable: NotEditableReason.UnknownColumn,
      viewFields,
    },
  };
}

const rowsOf = (outcome: StatementOutcome | undefined) => outcome?.result?.[0];

describe('patchRun', () => {
  // an article per tag it holds: article 1 shows twice
  const BY_TAG = selected(
    [
      field('article', 'id', 'article'),
      field('article', 'titre'),
      field('article', 'titre', 'heading'),
      field('tag', 'titre', 'tag'),
      tableField('archive', 'article', 'titre', FieldKind.String),
    ],
    [
      [1, 'Le Fil', 'Le Fil', 'presse', 'Le Fil'],
      [2, 'La Trame', 'La Trame', 'presse', 'La Trame'],
      [1, 'Le Fil', 'Le Fil', 'tissu', 'Le Fil'],
    ]
  );

  test("writes the value in every field read from the column, in every row holding the written row's key", () => {
    const run = { outcomes: [BY_TAG], runId: 'run' };

    expect(
      rowsOf(
        patchRun(
          run,
          0,
          'shop',
          { database: 'shop', table: 'article', column: 'titre' },
          [{ column: 'id', value: 1 }],
          'Le Fil rouge'
        ).outcomes[0]
      )
    ).toEqual([
      [1, 'Le Fil rouge', 'Le Fil rouge', 'presse', 'Le Fil'],
      [2, 'La Trame', 'La Trame', 'presse', 'La Trame'],
      [1, 'Le Fil rouge', 'Le Fil rouge', 'tissu', 'Le Fil'],
    ]);
  });

  test('keeps the run, and the other statements as they were', () => {
    const run = { outcomes: [BY_TAG, BY_TAG], runId: 'run' };
    const patched = patchRun(
      run,
      1,
      'shop',
      { database: 'shop', table: 'article', column: 'titre' },
      [{ column: 'id', value: 2 }],
      'La Chaîne'
    );

    expect(patched.runId).toBe('run');
    expect(patched.outcomes[0]).toBe(BY_TAG);
    expect(rowsOf(patched.outcomes[1])).toEqual([
      [1, 'Le Fil', 'Le Fil', 'presse', 'Le Fil'],
      [2, 'La Chaîne', 'La Chaîne', 'presse', 'La Trame'],
      [1, 'Le Fil', 'Le Fil', 'tissu', 'Le Fil'],
    ]);
  });

  // SQLite names `article` as the table of a view's columns: `SELECT v.id, v.titre, a.id, a.titre FROM recent v JOIN article a`
  test('neither reads the key from a field a view may have answered, nor writes in it', () => {
    const throughView = selected(
      [
        field('article', 'id'),
        field('article', 'titre'),
        field('article', 'id'),
        field('article', 'titre'),
      ],
      [
        [2, 'La Trame', 1, 'Le Fil'],
        [1, 'Le Fil', 2, 'La Trame'],
      ],
      [0, 1]
    );

    expect(
      rowsOf(
        patchRun(
          { outcomes: [throughView], runId: 'run' },
          0,
          'shop',
          { database: 'shop', table: 'article', column: 'titre' },
          [{ column: 'id', value: 1 }],
          'Le Fil rouge'
        ).outcomes[0]
      )
    ).toEqual([
      [2, 'La Trame', 1, 'Le Fil rouge'],
      [1, 'Le Fil', 2, 'La Trame'],
    ]);
  });

  test('finds a row by every column of its key', () => {
    const tagged = selected(
      [field('article_tag', 'article_id'), field('article_tag', 'tag_id')],
      [
        [1, 7],
        [1, 8],
      ]
    );

    expect(
      rowsOf(
        patchRun(
          { outcomes: [tagged], runId: 'run' },
          0,
          'shop',
          { database: 'shop', table: 'article_tag', column: 'tag_id' },
          [
            { column: 'article_id', value: 1 },
            { column: 'tag_id', value: 8 },
          ],
          9
        ).outcomes[0]
      )
    ).toEqual([
      [1, 7],
      [1, 9],
    ]);
  });
});
