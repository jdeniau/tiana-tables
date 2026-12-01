import { describe, expect, test } from 'vitest';
import { ForeignKeysHelper } from '../../sql/ForeignKeysHelper';
import { getDialect } from '../../sql/dialect';
import { DatabaseEngine } from '../../sql/engine';
import { FieldKind } from '../../sql/resultField';
import { referencingRowsOf, rowReferencingRows } from './referencingRows';

const mysql = getDialect(DatabaseEngine.MySQL);

const ARTICLE = {
  database: 'tiana_dev',
  table: 'article',
  columns: [{ column: 'auteur_id', referencedColumn: 'id' }],
};
const ENVOI = {
  database: 'tiana_dev',
  table: 'envoi_newsletter',
  columns: [
    { column: 'article_une_id', referencedColumn: 'article_id' },
    { column: 'media_une_id', referencedColumn: 'media_id' },
  ],
};

function whereOf(to: string): string | null {
  return new URL(to, 'http://app').searchParams.get('where');
}

describe('referencingRowsOf', () => {
  test('counts and opens the rows holding the value of the row', () => {
    const [rows] = referencingRowsOf(
      mysql,
      'le-fil',
      [ARTICLE],
      (column) => ({ id: 4, nom: 'Laurent' })[column]
    );

    expect(rows.count).toEqual({
      database: 'tiana_dev',
      table: 'article',
      key: [{ column: 'auteur_id', value: 4 }],
    });
    expect(rows.to).toBe(
      '/connections/le-fil/tiana_dev/tables/article?where=%60auteur_id%60%20%3D%204'
    );
  });

  test('filters a composite key on every one of its columns', () => {
    const [rows] = referencingRowsOf(
      mysql,
      'le-fil',
      [ENVOI],
      (column) => ({ article_id: 1, media_id: '7' })[column]
    );

    expect(rows.count.key).toEqual([
      { column: 'article_une_id', value: 1 },
      { column: 'media_une_id', value: '7' },
    ]);
    expect(whereOf(rows.to)).toBe(
      "`article_une_id` = 1 AND `media_une_id` = '7'"
    );
  });

  test('quotes a text value as a literal', () => {
    const [rows] = referencingRowsOf(
      mysql,
      'le-fil',
      [
        {
          database: 'tiana_dev',
          table: 'abonne',
          columns: [{ column: 'auteur_email', referencedColumn: 'email' }],
        },
      ],
      () => "o'neil@lefil.fr"
    );

    expect(whereOf(rows.to)).toBe("`auteur_email` = 'o\\'neil@lefil.fr'");
  });

  // NULL points at nothing, bytes are only ever shown decoded, a SQL result may lack the column
  test.each([
    ['NULL', null],
    ['bytes', new Uint8Array([1, 2])],
    ['a column the row lacks', undefined],
    // a PostgreSQL boolean has a literal, but no key binds it
    ['a boolean', true],
  ])('leaves out a key whose value is %s', (_name, value) => {
    expect(
      referencingRowsOf(mysql, 'le-fil', [ARTICLE, ENVOI], (column) =>
        column === 'media_id' ? 7 : value
      )
    ).toEqual([]);
  });
});

describe('rowReferencingRows', () => {
  const foreignKeys = new ForeignKeysHelper(
    [
      ['fk_article_auteur', 'article', 'auteur_id', 'auteur'],
      ['fk_commentaire_article', 'commentaire', 'article_id', 'article'],
    ].map(([constraintName, table, column, referencedTable]) => ({
      constraintName,
      table,
      column,
      referencedDatabase: 'tiana_dev',
      referencedTable,
      referencedColumn: 'id',
    })),
    'tiana_dev'
  );

  const field = (table: string | null, name: string) => ({
    name,
    table,
    kind: FieldKind.Number,
  });

  // `SELECT article.id, auteur.id, 1 AS id FROM article JOIN auteur …`
  test('reads each key from the fields of the table it points at', () => {
    const rows = rowReferencingRows(mysql, 'le-fil', foreignKeys, [
      { field: field('article', 'id'), value: 132 },
      { field: field('auteur', 'id'), value: 4 },
      { field: field(null, 'id'), value: 1 },
    ]);

    expect(rows.map(({ count }) => count)).toEqual([
      {
        database: 'tiana_dev',
        table: 'commentaire',
        key: [{ column: 'article_id', value: 132 }],
      },
      {
        database: 'tiana_dev',
        table: 'article',
        key: [{ column: 'auteur_id', value: 4 }],
      },
    ]);
  });

  // `SELECT nom FROM auteur`: nothing says which author the row is
  test('offers no key whose column the row lacks', () => {
    expect(
      rowReferencingRows(mysql, 'le-fil', foreignKeys, [
        { field: field('auteur', 'nom'), value: 'Laurent' },
      ])
    ).toEqual([]);
  });
});
