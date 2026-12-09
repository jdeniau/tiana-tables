import { describe, expect, test, vi } from 'vitest';
import { NotEditableReason } from './columnEditing';
import { DatabaseEngine } from './engine';
import { FieldKind, type ResultField } from './resultField';
import { tableField } from './resultField.testing';
import { tableKeysOf } from './tableKeys';

const PRIMARY_KEYS: Record<string, Array<string>> = {
  article: ['id'],
  auteur: ['id'],
  article_tag: ['article_id', 'tag_id'],
  journal: [],
};

/** the keys of `fields`, read in the database `shop`, and the tables whose primary key was asked */
async function keysOf(
  sql: string,
  fields: Array<ResultField>,
  engine = DatabaseEngine.MySQL
) {
  const primaryKeyColumns = vi.fn(async (table: string) => PRIMARY_KEYS[table]);
  const keys = await tableKeysOf(
    sql,
    engine,
    fields,
    'shop',
    primaryKeyColumns
  );

  return { keys, asked: primaryKeyColumns.mock.calls.map(([table]) => table) };
}

const field = (table: string, column: string) =>
  tableField('shop', table, column, FieldKind.String);

describe('tableKeysOf', () => {
  test('finds the key of each table by the column a field is read from, whatever its alias', async () => {
    await expect(
      keysOf(
        'SELECT a.titre, a.id AS article, au.id AS auteur FROM article a JOIN auteur au ON au.id = a.auteur_id',
        [
          field('article', 'titre'),
          { ...field('article', 'id'), name: 'article' },
          { ...field('auteur', 'id'), name: 'auteur' },
        ]
      )
    ).resolves.toEqual({
      keys: {
        byTable: {
          article: { primaryKey: ['id'] },
          auteur: { primaryKey: ['id'] },
        },
        withoutTable: NotEditableReason.UnknownColumn,
      },
      asked: ['article', 'auteur'],
    });
  });

  test.each([
    [
      'a key column left out of the result',
      'SELECT article_id FROM article_tag',
      [field('article_tag', 'article_id')],
      NotEditableReason.KeyNotInResult,
    ],
    [
      'a table without a primary key',
      'SELECT id FROM journal',
      [field('journal', 'id')],
      NotEditableReason.NoPrimaryKey,
    ],
  ])('refuses %s', async (_, sql, fields, reason) => {
    const { keys } = await keysOf(sql, fields);

    expect(Object.values(keys.byTable)).toEqual([{ reason }]);
  });

  test.each([
    [
      'a table read twice',
      'SELECT a.id, b.titre FROM article a JOIN article b ON b.id = a.parent_id',
      NotEditableReason.TableReadTwice,
    ],
    [
      'a table read through a view',
      'SELECT id, titre FROM recent',
      NotEditableReason.IndirectRead,
    ],
    [
      'a set operation',
      'SELECT id, titre FROM article UNION TABLE recent',
      NotEditableReason.IndirectRead,
    ],
  ])('refuses %s without asking its key', async (_, sql, reason) => {
    const { keys, asked } = await keysOf(sql, [
      field('article', 'id'),
      field('article', 'titre'),
    ]);

    expect(keys.byTable).toEqual({ article: { reason } });
    expect(asked).toEqual([]);
  });

  test('leaves out a table of another database, and an expression', async () => {
    await expect(
      keysOf('SELECT id, count(*) FROM other.article', [
        tableField('other', 'article', 'id', FieldKind.Number),
        { name: 'count(*)', origin: null, kind: FieldKind.Number },
      ])
    ).resolves.toEqual({
      keys: { byTable: {}, withoutTable: NotEditableReason.UnknownColumn },
      asked: [],
    });
  });

  // MySQL and PostgreSQL name no table for the columns of a `UNION`
  test('refuses a column of no table for the queries its statement holds', async () => {
    const { keys } = await keysOf(
      'SELECT id FROM article WHERE id = 1 UNION SELECT id FROM article WHERE id = 2',
      [{ name: 'id', origin: null, kind: FieldKind.Number }]
    );

    expect(keys.withoutTable).toBe(NotEditableReason.IndirectRead);
  });

  test('keeps a column of no table unknown in a statement the grammar does not parse', async () => {
    const { keys } = await keysOf(
      'PRAGMA table_info(article)',
      [{ name: 'cid', origin: null, kind: FieldKind.Number }],
      DatabaseEngine.SQLite
    );

    expect(keys.withoutTable).toBe(NotEditableReason.UnknownColumn);
  });
});
