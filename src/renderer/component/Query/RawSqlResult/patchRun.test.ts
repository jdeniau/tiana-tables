import { describe, expect, test } from 'vitest';
import { NotEditableReason } from '../../../../sql/columnEditing';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import { tableField } from '../../../../sql/resultField.testing';
import type { ResultRow } from '../../../../sql/types';
import type { SqlActionReturnTypes, StatementRun } from './RowDataPacketResult';
import { patchRun } from './patchRun';

const RAN_AT = Temporal.Instant.from('2026-12-18T16:52:05Z');

const field = (table: string, column: string, name = column): ResultField => ({
  ...tableField('shop', table, column, FieldKind.String),
  name,
});

/** a statement answering `rows`, as arrays: the page asks for them so */
function selected(
  fields: Array<ResultField>,
  rows: Array<Array<unknown>>,
  viewFields: Array<number> = []
): StatementRun {
  return {
    sql: 'SELECT …',
    statement: 'SELECT …',
    runId: 'statement-run',
    kept: [],
    result: [rows as Array<unknown> as Array<ResultRow>, fields],
    hasLimit: false,
    durationMs: 1,
    ranAt: RAN_AT,
    tableKeys: {
      byTable: {},
      withoutTable: NotEditableReason.UnknownColumn,
      viewFields,
    },
  };
}

const rowsOf = (outcome: StatementRun | undefined) => outcome?.result?.[0];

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
          'Le Fil rouge',
          []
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
      'La Chaîne',
      []
    );

    expect(patched.runId).toBe('run');
    expect(patched.outcomes[1].runId).toBe('statement-run');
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
          'Le Fil rouge',
          []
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
          9,
          []
        ).outcomes[0]
      )
    ).toEqual([
      [1, 7],
      [1, 9],
    ]);
  });

  describe('marks the fields that may show the value it replaced', () => {
    // SELECT a.id, a.categorie_id, count(*) AS total, c.id, c.nom FROM article a JOIN categorie c ON c.id = a.categorie_id GROUP BY a.id
    const BY_CATEGORY = selected(
      [
        field('article', 'id'),
        field('article', 'categorie_id'),
        { name: 'total', origin: null, kind: FieldKind.Number },
        field('categorie', 'id'),
        field('categorie', 'nom'),
      ],
      [
        [2, 4, 1, 4, 'International'],
        [3, 18, 1, 18, 'Numérique'],
      ]
    );
    // categorie behind another table: every table reached counts, not the first alone
    const CATEGORIE = [
      { database: 'shop', table: 'auteur' },
      { database: 'shop', table: 'categorie' },
    ];
    const moveToCategory5 = (
      run: SqlActionReturnTypes,
      article: number,
      reached: Parameters<typeof patchRun>[6]
    ) =>
      patchRun(
        run,
        0,
        'shop',
        { database: 'shop', table: 'article', column: 'categorie_id' },
        [{ column: 'id', value: article }],
        5,
        reached
      );

    test('in the written rows: those of the tables its foreign keys reach, and those without a table', () => {
      expect(
        moveToCategory5({ outcomes: [BY_CATEGORY], runId: 'run' }, 2, CATEGORIE)
          .outcomes[0]?.staleFields
      ).toEqual({ 0: [2, 3, 4] });
    });

    test.each([
      ['no foreign key', []],
      [
        'a foreign key to its own table',
        [{ database: 'shop', table: 'article' }],
      ],
      [
        'a foreign key to another database',
        [{ database: 'archive', table: 'categorie' }],
      ],
    ])('only those without a table, for a column of %s', (_, reached) => {
      expect(
        moveToCategory5({ outcomes: [BY_CATEGORY], runId: 'run' }, 2, reached)
          .outcomes[0]?.staleFields
      ).toEqual({ 0: [2] });
    });

    test('those of a table named like the written one, in another database', () => {
      // SELECT a.id, a.archive_id, aa.titre FROM article a JOIN archive.article aa ON aa.id = a.archive_id
      const BY_ARCHIVE = selected(
        [
          field('article', 'id'),
          field('article', 'archive_id'),
          tableField('archive', 'article', 'titre', FieldKind.String),
        ],
        [[2, 7, 'Le Fil']]
      );

      expect(
        patchRun(
          { outcomes: [BY_ARCHIVE], runId: 'run' },
          0,
          'shop',
          { database: 'shop', table: 'article', column: 'archive_id' },
          [{ column: 'id', value: 2 }],
          8,
          [{ database: 'archive', table: 'article' }]
        ).outcomes[0]?.staleFields
      ).toEqual({ 0: [2] });
    });

    test('keeps the marks of the rows written before, as they were', () => {
      const once = moveToCategory5(
        { outcomes: [BY_CATEGORY], runId: 'run' },
        2,
        CATEGORIE
      );
      const twice = moveToCategory5(once, 3, CATEGORIE);

      expect(twice.outcomes[0]?.staleFields).toEqual({
        0: [2, 3, 4],
        1: [2, 3, 4],
      });
      expect(twice.outcomes[0]?.staleFields?.[0]).toBe(
        once.outcomes[0]?.staleFields?.[0]
      );
    });
  });
});
