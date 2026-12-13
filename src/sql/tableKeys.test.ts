import { describe, expect, test, vi } from 'vitest';
import { NotEditableReason } from './columnEditing';
import { RelationKind } from './dialect/metadata';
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

/** the relations of `shop`: `recent` is a view of `article`, `audience` a materialized one */
const RELATIONS = [
  ...Object.keys(PRIMARY_KEYS).map((name) => ({
    name,
    kind: RelationKind.Table,
  })),
  { name: 'recent', kind: RelationKind.View },
  { name: 'audience', kind: RelationKind.MaterializedView },
];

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
    primaryKeyColumns,
    async () => RELATIONS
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
        viewFields: [],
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
      keys: {
        byTable: {},
        withoutTable: NotEditableReason.UnknownColumn,
        viewFields: [],
      },
      asked: [],
    });
  });

  // the origins of a view's columns, as each engine names them
  describe('a view', () => {
    test("refuses the columns SQLite names after the view's table", async () => {
      const { keys, asked } = await keysOf(
        'SELECT id, titre FROM recent',
        [field('article', 'id'), field('article', 'titre')],
        DatabaseEngine.SQLite
      );

      expect(keys).toMatchObject({ byTable: {}, viewFields: [0, 1] });
      expect(asked).toEqual([]);
    });

    test('keeps its table editable beside it, keyed on the columns the table answers', async () => {
      const { keys } = await keysOf(
        'SELECT a.id, a.titre, v.titre FROM article a JOIN recent v ON v.id = a.id',
        [
          field('article', 'id'),
          field('article', 'titre'),
          field('article', 'titre'),
        ],
        DatabaseEngine.SQLite
      );

      expect(keys).toMatchObject({
        byTable: { article: { primaryKey: ['id'] } },
        viewFields: [2],
      });
    });

    test('never reads the key of the table from a column of the view', async () => {
      const { keys } = await keysOf(
        'SELECT v.id, a.titre FROM recent v JOIN article a ON a.id = v.id',
        [field('article', 'id'), field('article', 'titre')],
        DatabaseEngine.SQLite
      );

      expect(keys).toMatchObject({
        byTable: { article: { reason: NotEditableReason.KeyNotInResult } },
        viewFields: [0],
      });
    });

    // PostgreSQL names a materialized view as the table of its columns
    test('refuses the columns of a materialized view without asking its key', async () => {
      const { keys, asked } = await keysOf(
        'SELECT a.id, a.titre, m.vues FROM article a JOIN audience m ON m.article_id = a.id',
        [
          field('article', 'id'),
          field('article', 'titre'),
          tableField('shop', 'audience', 'vues', FieldKind.Number),
        ],
        DatabaseEngine.PostgreSQL
      );

      expect(keys).toMatchObject({
        byTable: { article: { primaryKey: ['id'] } },
        viewFields: [2],
      });
      expect(asked).toEqual(['article']);
    });

    // MariaDB names the view's alias as the table of its columns
    test('refuses its columns under the alias of a table', async () => {
      const { keys } = await keysOf(
        'SELECT a.id, article.titre FROM article a JOIN recent article ON article.id = a.id',
        [field('article', 'id'), field('article', 'titre')]
      );

      expect(keys).toMatchObject({
        byTable: { article: { primaryKey: ['id'] } },
        viewFields: [1],
      });
    });

    test('refuses every column the SELECT list does not tie, once a view is read', async () => {
      // `a.*` stands for two fields: the list's positions no longer match theirs
      const { keys } = await keysOf(
        'SELECT a.*, v.titre FROM article a JOIN recent v ON v.id = a.id',
        [
          field('article', 'id'),
          field('article', 'titre'),
          field('article', 'titre'),
        ],
        DatabaseEngine.SQLite
      );

      expect(keys.viewFields).toEqual([0, 1, 2]);
    });
  });

  test('trusts every column of a statement reading tables only', async () => {
    const { keys } = await keysOf('SELECT * FROM article', [
      field('article', 'id'),
      field('article', 'titre'),
    ]);

    expect(keys).toMatchObject({
      byTable: { article: { primaryKey: ['id'] } },
      viewFields: [],
    });
  });

  test("trusts a column its list ties to a table beside another database's", async () => {
    const { keys } = await keysOf(
      'SELECT a.id, a.titre, o.id FROM article a JOIN other.t o ON o.id = a.id',
      [
        field('article', 'id'),
        field('article', 'titre'),
        tableField('other', 't', 'id', FieldKind.Number),
      ]
    );

    expect(keys).toMatchObject({
      byTable: { article: { primaryKey: ['id'] } },
      viewFields: [],
    });
  });

  // MariaDB names the alias of a view as the table of its columns, SQLite the table a `temp` view reads
  test.each([
    [
      DatabaseEngine.MySQL,
      'SELECT * FROM article a JOIN other.recent article ON article.id = a.id',
    ],
    [
      DatabaseEngine.MySQL,
      'SELECT * FROM other.article JOIN article a ON other.article.id = a.id',
    ],
    [
      DatabaseEngine.MySQL,
      'SELECT * FROM article a JOIN other.t o ON o.id = a.id',
    ],
    [
      DatabaseEngine.SQLite,
      'SELECT * FROM article a JOIN temp.recent r ON r.id = a.id',
    ],
  ])(
    'refuses the columns it does not tie on %s once it reads another database: %s',
    async (engine, sql) => {
      const { keys } = await keysOf(
        sql,
        [
          field('article', 'id'),
          field('article', 'titre'),
          field('article', 'id'),
          field('article', 'titre'),
        ],
        engine
      );

      expect(keys.viewFields).toEqual([0, 1, 2, 3]);
    }
  );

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

  describe('a question the server does not answer', () => {
    const SQL =
      'SELECT a.titre, a.id AS article, au.id AS auteur FROM article a JOIN auteur au ON au.id = a.auteur_id';
    const FIELDS = [
      field('article', 'titre'),
      { ...field('article', 'id'), name: 'article' },
      { ...field('auteur', 'id'), name: 'auteur' },
    ];

    test('holds read-only the table whose key it is about, and it alone', async () => {
      const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const keys = await tableKeysOf(
        SQL,
        DatabaseEngine.MySQL,
        FIELDS,
        'shop',
        async (table) =>
          table === 'auteur'
            ? Promise.reject(new Error('denied'))
            : PRIMARY_KEYS[table],
        async () => RELATIONS
      );

      expect(keys.byTable).toEqual({
        article: { primaryKey: ['id'] },
        auteur: { reason: NotEditableReason.KeysUnread },
      });
      expect(logError).toHaveBeenCalled();
      logError.mockRestore();
    });

    test('holds every table read-only when the relations of the database are unknown', async () => {
      const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const keys = await tableKeysOf(
        SQL,
        DatabaseEngine.MySQL,
        FIELDS,
        'shop',
        async (table) => PRIMARY_KEYS[table],
        () => Promise.reject(new Error('denied'))
      );

      expect(keys).toEqual({
        byTable: {
          article: { reason: NotEditableReason.KeysUnread },
          auteur: { reason: NotEditableReason.KeysUnread },
        },
        withoutTable: NotEditableReason.UnknownColumn,
        viewFields: [],
      });
      logError.mockRestore();
    });
  });
});
