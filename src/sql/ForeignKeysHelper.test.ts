import { describe, expect, test } from 'vitest';
import { ForeignKeysHelper } from './ForeignKeysHelper';
import type { ForeignKey } from './dialect/metadata';

const FOREIGN_KEYS: Array<ForeignKey> = [
  {
    constraintName: 'fk_employee_title',
    table: 'employee',
    column: 'title_id',
    referencedDatabase: 'db',
    referencedTable: 'title',
    referencedColumn: 'id',
  },
  {
    constraintName: 'fk_planning_employee',
    table: 'planning',
    column: 'employee_id',
    referencedDatabase: 'db',
    referencedTable: 'employee',
    referencedColumn: 'id',
  },
];

describe('ForeignKeysHelper', () => {
  test('getForeignKey', () => {
    const helper = new ForeignKeysHelper(FOREIGN_KEYS, 'db');

    expect(helper.getForeignKey('employee', 'title_id')).toEqual({
      referencedDatabaseName: 'db',
      referencedTableName: 'title',
      referencedColumnName: 'id',
    });

    expect(helper.getForeignKey('employee', 'id')).toEqual(null);
  });

  // keys of `envoi_newsletter` as the dev servers list them: by constraint name, then position
  describe('getWholeForeignKey', () => {
    const envoi = (
      constraintName: string,
      column: string,
      referencedTable: string,
      referencedColumn: string
    ): ForeignKey => ({
      constraintName,
      table: 'envoi_newsletter',
      column,
      referencedDatabase: 'db',
      referencedTable,
      referencedColumn,
    });
    const helper = new ForeignKeysHelper(
      [
        envoi('fk_envoi_article', 'article_une_id', 'article', 'id'),
        envoi(
          'fk_envoi_media_une',
          'article_une_id',
          'article_media',
          'article_id'
        ),
        envoi(
          'fk_envoi_media_une',
          'media_une_id',
          'article_media',
          'media_id'
        ),
        // PostgreSQL lets another table name a key alike
        {
          ...envoi('fk_envoi_media_une', 'media_id', 'media', 'id'),
          table: 'article_media',
        },
      ],
      'db'
    );

    test('a key of one column is one pair', () => {
      expect(
        new ForeignKeysHelper(FOREIGN_KEYS, 'db').getWholeForeignKey(
          'employee',
          'title_id'
        )
      ).toEqual({
        referencedDatabase: 'db',
        referencedTable: 'title',
        columns: [{ column: 'title_id', referencedColumn: 'id' }],
      });
    });

    test('a composite key holds every column, in its order', () => {
      expect(
        helper.getWholeForeignKey('envoi_newsletter', 'media_une_id')
      ).toEqual({
        referencedDatabase: 'db',
        referencedTable: 'article_media',
        columns: [
          { column: 'article_une_id', referencedColumn: 'article_id' },
          { column: 'media_une_id', referencedColumn: 'media_id' },
        ],
      });
    });

    test('a column of two keys gets the first one listed', () => {
      expect(
        helper.getWholeForeignKey('envoi_newsletter', 'article_une_id')
      ).toEqual({
        referencedDatabase: 'db',
        referencedTable: 'article',
        columns: [{ column: 'article_une_id', referencedColumn: 'id' }],
      });
    });

    test('a column of no key has none', () => {
      expect(helper.getWholeForeignKey('envoi_newsletter', 'id')).toBeNull();
    });

    test('getWholeForeignKeys lists every key of the table, each whole, and no key of another table named alike', () => {
      expect(helper.getWholeForeignKeys('envoi_newsletter')).toEqual([
        {
          referencedDatabase: 'db',
          referencedTable: 'article',
          columns: [{ column: 'article_une_id', referencedColumn: 'id' }],
        },
        {
          referencedDatabase: 'db',
          referencedTable: 'article_media',
          columns: [
            { column: 'article_une_id', referencedColumn: 'article_id' },
            { column: 'media_une_id', referencedColumn: 'media_id' },
          ],
        },
      ]);
      expect(helper.getWholeForeignKeys('newsletter')).toEqual([]);
    });
  });

  test('getLinkBetweenTables', () => {
    const helper = new ForeignKeysHelper(FOREIGN_KEYS, 'db');

    expect(
      helper.getLinkBetweenTables('employee', [
        { tableName: 'title', alias: 't' },
      ])
    ).toEqual({
      columnName: 'id',
      referencedColumnName: 'title_id',
      referencedTableName: 'title',
      alias: 't',
    });

    expect(
      helper.getLinkBetweenTables('employee', [
        { tableName: 'title', alias: 't' },
        { tableName: 'planning', alias: 'p' },
      ])
    ).toEqual({
      columnName: 'id',
      referencedColumnName: 'title_id',
      referencedTableName: 'title',
      alias: 't',
    });

    expect(
      helper.getLinkBetweenTables('employee', [
        { tableName: 'planning', alias: 'p' },
      ])
    ).toEqual({
      columnName: 'employee_id',
      referencedColumnName: 'id',
      referencedTableName: 'planning',
      alias: 'p',
    });
  });

  // a query names the current database's tables bare, where a namesake would be joined on the wrong key
  describe('a key to another database', () => {
    const helper = new ForeignKeysHelper(
      [
        {
          constraintName: 'fk_orders_users',
          table: 'orders',
          column: 'user_id',
          referencedDatabase: 'accounts',
          referencedTable: 'users',
          referencedColumn: 'id',
        },
      ],
      'db'
    );

    test('is still followed from its column', () => {
      expect(helper.getForeignKey('orders', 'user_id')).toEqual({
        referencedDatabaseName: 'accounts',
        referencedTableName: 'users',
        referencedColumnName: 'id',
      });
    });

    test('joins nothing to the table holding it', () => {
      expect(
        helper.getLinkBetweenTables('orders', [
          { tableName: 'users', alias: 'u' },
        ])
      ).toBeNull();
    });

    test('joins nothing to a table named like its target', () => {
      expect(
        helper.getLinkBetweenTables('users', [
          { tableName: 'orders', alias: 'o' },
        ])
      ).toBeNull();
    });
  });

  // the keys of "Le Fil" pointing at `auteur`, `article_media` and `categorie`
  describe('getTablesReachedFrom', () => {
    const key = (
      constraintName: string,
      table: string,
      column: string,
      referencedTable: string,
      referencedDatabase = 'shop'
    ): ForeignKey => ({
      constraintName,
      table,
      column,
      referencedDatabase,
      referencedTable,
      referencedColumn: 'id',
    });
    const helper = new ForeignKeysHelper(
      [
        key('fk_commentaire_article', 'commentaire', 'article_id', 'article'),
        key('fk_commentaire_lecteur', 'commentaire', 'lecteur_id', 'lecteur'),
        key('fk_article_categorie', 'article', 'categorie_id', 'categorie'),
        key('fk_article_auteur', 'article', 'auteur_id', 'auteur', 'archive'),
        key('fk_categorie_parent', 'categorie', 'parent_id', 'categorie'),
        // the local `auteur`, whose key the one of `archive` must not lend
        key('fk_auteur_ville', 'auteur', 'ville_id', 'ville'),
        key('fk_envoi_article', 'envoi', 'article_une_id', 'article'),
        key('fk_envoi_media', 'envoi', 'article_une_id', 'article_media'),
      ],
      'shop'
    );
    const from = (table: string, column: string, database = 'shop') =>
      helper.getTablesReachedFrom({ database, table, column });

    test('follows the keys of each table reached, once each, and those of the column alone', () => {
      expect(from('commentaire', 'article_id')).toEqual([
        { database: 'shop', table: 'article' },
        { database: 'shop', table: 'categorie' },
        { database: 'archive', table: 'auteur' },
      ]);
    });

    test('follows every key holding the column', () => {
      expect(from('envoi', 'article_une_id')).toEqual([
        { database: 'shop', table: 'article' },
        { database: 'shop', table: 'categorie' },
        { database: 'archive', table: 'auteur' },
        { database: 'shop', table: 'article_media' },
      ]);
    });

    test.each([
      ['a column of no key', 'commentaire', 'texte', 'shop'],
      ['a column of another database', 'commentaire', 'article_id', 'archive'],
    ])('reaches nothing from %s', (_case, table, column, database) => {
      expect(from(table, column, database)).toEqual([]);
    });
  });

  describe('getReferencingKeys', () => {
    const key = (
      constraintName: string,
      table: string,
      column: string,
      referencedTable: string,
      referencedColumn = 'id'
    ): ForeignKey => ({
      constraintName,
      table,
      column,
      referencedDatabase: 'db',
      referencedTable,
      referencedColumn,
    });
    const helper = new ForeignKeysHelper(
      [
        key('fk_media_auteur', 'media', 'auteur_id', 'auteur'),
        key('fk_article_auteur', 'article', 'auteur_id', 'auteur'),
        key('fk_commentaire_moderateur', 'commentaire', 'modere_par', 'auteur'),
        key('fk_commentaire_parent', 'commentaire', 'parent_id', 'commentaire'),
        key('fk_categorie_parent', 'categorie', 'parent_id', 'categorie'),
        key(
          'fk_envoi_article',
          'envoi_newsletter',
          'article_une_id',
          'article'
        ),
        key(
          'fk_envoi_media_une',
          'envoi_newsletter',
          'article_une_id',
          'article_media',
          'article_id'
        ),
        key(
          'fk_envoi_media_une',
          'envoi_newsletter',
          'media_une_id',
          'article_media',
          'media_id'
        ),
        // PostgreSQL lets another table name a key alike
        key(
          'fk_envoi_media_une',
          'lettre',
          'article_id',
          'article_media',
          'article_id'
        ),
        key('fk_revision_auteur', 'article_revision', 'auteur_id', 'auteur'),
        // a table named alike in another database
        {
          ...key('fk_ext_auteur', 'abonne', 'auteur_id', 'auteur'),
          referencedDatabase: 'other',
        },
      ],
      'db'
    );

    test('lists every key pointing at the table, by table', () => {
      expect(helper.getReferencingKeys('auteur')).toEqual([
        {
          database: 'db',
          table: 'article',
          columns: [{ column: 'auteur_id', referencedColumn: 'id' }],
        },
        {
          database: 'db',
          table: 'article_revision',
          columns: [{ column: 'auteur_id', referencedColumn: 'id' }],
        },
        {
          database: 'db',
          table: 'commentaire',
          columns: [{ column: 'modere_par', referencedColumn: 'id' }],
        },
        {
          database: 'db',
          table: 'media',
          columns: [{ column: 'auteur_id', referencedColumn: 'id' }],
        },
      ]);
    });

    test('keeps the columns of a composite key together, apart from a key named alike', () => {
      expect(helper.getReferencingKeys('article_media')).toEqual([
        {
          database: 'db',
          table: 'envoi_newsletter',
          columns: [
            { column: 'article_une_id', referencedColumn: 'article_id' },
            { column: 'media_une_id', referencedColumn: 'media_id' },
          ],
        },
        {
          database: 'db',
          table: 'lettre',
          columns: [{ column: 'article_id', referencedColumn: 'article_id' }],
        },
      ]);
    });

    test('lists a key of the table to itself', () => {
      expect(helper.getReferencingKeys('categorie')).toEqual([
        {
          database: 'db',
          table: 'categorie',
          columns: [{ column: 'parent_id', referencedColumn: 'id' }],
        },
      ]);
    });

    test('lists nothing for a table no key points at', () => {
      expect(helper.getReferencingKeys('tag')).toEqual([]);
    });

    test('a composite key points at the first column it references only', () => {
      const tablesAt = (column: string) =>
        helper
          .getReferencingKeysAt('article_media', column)
          .map(({ table }) => table);

      expect(tablesAt('article_id')).toEqual(['envoi_newsletter', 'lettre']);
      expect(tablesAt('media_id')).toEqual([]);
    });
  });
});
