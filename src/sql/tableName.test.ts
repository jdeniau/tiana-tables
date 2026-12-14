import { describe, expect, test } from 'vitest';
import { DatabaseEngine } from './engine';
import {
  extractOuterTableAliases,
  extractTableAliases,
  generateTableAlias,
  readsOf,
} from './tableName';

describe('tableName', () => {
  test.each([
    ['tablename', 't'],
    ['Tablename', 't'],
    ['TableName', 'tn'],
    ['table_name', 'tn'],
    ['Table_Name', 'tn'],
    ['TABLENAME', 't'],
    ['TABLE_NAME', 'tn'],
    ['TaBlE_nAmE', 'tbenae'],
    ['contingent', 'c'],
  ])('should generate alias', (tableName, expectedAlias) => {
    expect(generateTableAlias(tableName, [])).toBe(expectedAlias);
  });

  test.each([
    ['available_story', 'as_2'],
    ['illegal_nurse', 'in_2'],
    // reserved by PostgreSQL alone
    ['item_list_index_key_entry', 'ilike_2'],
  ])(
    'should generate alias that is not a SQL reserved word',
    (tableName, expectedAlias) => {
      expect(generateTableAlias(tableName, [])).toBe(expectedAlias);
    }
  );

  test.each([
    ['tablename', ['t'], 'ta'],
    ['tablename', ['t', 'ta'], 'tab'],
    ['tab', ['t', 'ta'], 'tab'],
    ['tab', ['t', 'ta', 'tab'], 't_2'],
  ])(
    'should generate another alias adding letters if already used and table name is simple',
    (tableName, usedAliases, expectedAlias) => {
      expect(generateTableAlias(tableName, usedAliases)).toBe(expectedAlias);
    }
  );

  test.each([
    ['table_name', ['tn'], 'tn_2'],
    ['table_name', ['tn', 'tn_2'], 'tn_3'],
    ['table_name', ['tn', 'tn_2', 'tn_3'], 'tn_4'],
  ])(
    'should generate another alias adding numbers if already used and table name is not a simple word',
    (tableName, usedAliases, expectedAlias) => {
      expect(generateTableAlias(tableName, usedAliases)).toBe(expectedAlias);
    }
  );
});

describe('extractTableAliases', () => {
  test.each([
    ['SELECT * FROM ', {}],
    ['SELECT * FROM tablename', { tablename: 'tablename' }],
    ['SELECT * FROM   tablename t', { t: 'tablename' }],
    ['SELECT * FROM tablename  AS t', { t: 'tablename' }],
    ['SELECT * FROM t1 JOIN t2', { t1: 't1', t2: 't2' }],
    ['SELECT * FROM db1.t1 JOIN db2.t2 AS t_2', { t1: 't1', t_2: 't2' }],
    ['SELECT * FROM db1.t1 t_ JOIN db2.t2 AS t_2', { t_: 't1', t_2: 't2' }],
    [
      `SELECT *
    FROM db1.t1 JOIN db2.t2 t2
    INNER JOIN t3  AS t3
    RIGHT OUTER JOIN t4`,
      { t1: 't1', t2: 't2', t3: 't3', t4: 't4' },
    ],
    ['SELECT * FROM table_name ', { table_name: 'table_name' }],
    ['SELECT * FROM table_name t ', { t: 'table_name' }],
    ['SELECT * FROM table_name t JOIN ', { t: 'table_name' }],
    [
      'SELECT * FROM table_name t JOIN table2 ',
      { t: 'table_name', table2: 'table2' },
    ],
    [
      'SELECT * FROM table_name t JOIN table2 t2 ',
      { t: 'table_name', t2: 'table2' },
    ],
    [
      'SELECT * FROM table_name t JOIN table2 t2 JOIN ',
      { t: 'table_name', t2: 'table2' },
    ],
    ['SELECT ticketing. FROM ticketing LIMIT 10;', { ticketing: 'ticketing' }],
  ])('table aliases', (sql, expected) => {
    expect(extractTableAliases(sql, DatabaseEngine.MySQL)).toEqual(expected);
  });

  // The editor parses on every keystroke, so the query is usually unfinished.
  // A syntax error makes the parser drop the whole statement, tables included,
  // hence the trimming in `collectEntities`.
  test.each([
    ['SELECT * FROM t1 a JOIN ', { a: 't1' }],
    ['SELECT * FROM t1 a JOIN t2 b ON ', { a: 't1', b: 't2' }],
    ['SELECT * FROM t1 a WHERE ', { a: 't1' }],
    ['SELECT * FROM t1 a WHERE x = ', { a: 't1' }],
    ['SELECT * FROM t1 a ORDER BY ', { a: 't1' }],
    ['SELECT * FROM t1 a GROUP ', { a: 't1' }],
    ['SELECT * FROM t1 a LIMIT ', { a: 't1' }],
    ['SELECT FROM t1 a', { a: 't1' }],
    ['SELECT 1', {}],
    ['', {}],
    ['SELECT * FROM t1 a; SELECT * FROM t2 b JOIN ', { a: 't1', b: 't2' }],
  ])('table aliases in unfinished query %j', (sql, expected) => {
    expect(extractTableAliases(sql, DatabaseEngine.MySQL)).toEqual(expected);
  });

  // MySQL's recovery keeps a closed subquery and drops the statement around it
  describe.each([DatabaseEngine.MySQL, DatabaseEngine.PostgreSQL])(
    'on %s',
    (engine) => {
      test.each([
        'SELECT * FROM article a WHERE a.id IN (SELECT article_id FROM commentaire c) AND ',
        'SELECT * FROM article a WHERE a.id IN (SELECT article_id FROM commentaire c) AND a.',
        'SELECT * FROM article a WHERE EXISTS (SELECT 1 FROM commentaire c) AND a.',
        // still open: the outer alias, in a correlated subquery
        'SELECT * FROM article a WHERE EXISTS (SELECT 1 FROM commentaire c WHERE c.article_id = a.',
      ])('keeps the tables of the outer query in %j', (sql) => {
        expect(extractTableAliases(sql, engine)).toEqual({
          a: 'article',
          c: 'commentaire',
        });
      });

      // Monaco closes the parenthesis: the caret sits before it
      test('keeps the tables of the outer query while a subquery names none', () => {
        expect(
          extractTableAliases(
            'SELECT * FROM article a WHERE a.id IN (SELECT c.article_id FROM )',
            engine
          )
        ).toEqual({ a: 'article' });
      });

      // the shorter prefix `… JOIN auteur` reads no alias on PostgreSQL
      test('keeps an alias that a shorter prefix cuts off', () => {
        expect(
          extractTableAliases('SELECT * FROM article a JOIN auteur au ', engine)
        ).toEqual({ a: 'article', au: 'auteur' });
      });

      test('keeps the tables of the outer query after a derived table', () => {
        expect(
          extractTableAliases(
            'SELECT * FROM article a JOIN (SELECT article_id FROM commentaire) c ON c.article_id = a.',
            engine
          )
        ).toMatchObject({ a: 'article', commentaire: 'commentaire' });
      });

      // the recovery inserts a missing table name, empty
      test('reads no table in a name still to type', () => {
        expect(extractTableAliases('INSERT INTO ', engine)).toEqual({});
      });
    }
  );
});

describe('extractOuterTableAliases', () => {
  test.each([
    [
      'SELECT * FROM article a WHERE a.id IN (SELECT article_id FROM commentaire c) ORDER BY a.id',
      { a: 'article' },
    ],
    [
      'SELECT * FROM article a WHERE EXISTS (SELECT 1 FROM commentaire c WHERE c.article_id = a.id) ORDER BY a.id',
      { a: 'article' },
    ],
    ["SELECT * FROM article a WHERE a.titre = '(' AND ", { a: 'article' }],
  ])('table aliases outside parentheses %j', (sql, expected) => {
    expect(extractOuterTableAliases(sql, DatabaseEngine.MySQL)).toEqual(
      expected
    );
  });

  test('names a table without alias as the query writes it, quotes kept', () => {
    expect(
      extractOuterTableAliases(
        'SELECT * FROM `ligne-commande` JOIN blog.`Tag` ON 1 JOIN auteur',
        DatabaseEngine.MySQL
      )
    ).toEqual({
      '`ligne-commande`': 'ligne-commande',
      '`Tag`': 'Tag',
      auteur: 'auteur',
    });
  });
});

// dt-sql-parser also gives the INSERT's table the alias of a table its SELECT reads
describe.each([DatabaseEngine.MySQL, DatabaseEngine.PostgreSQL])(
  'an INSERT … SELECT on %s',
  (engine) => {
    test.each([
      [
        'INSERT INTO article_tag (article_id, tag_id) SELECT a.id, t.id FROM article a JOIN tag t ON true',
        { article_tag: 'article_tag', a: 'article', t: 'tag' },
      ],
      [
        'INSERT INTO article_tag SELECT d.id, 1 FROM (SELECT id FROM article) d',
        {
          article_tag: 'article_tag',
          article: 'article',
          d: '(SELECT id FROM article)',
        },
      ],
    ])('keeps each alias on its own table in %j', (sql, expected) => {
      expect(extractTableAliases(sql, engine)).toEqual(expected);
    });
  }
);

describe.each([
  { engine: DatabaseEngine.MySQL, quote: '`', values: 'VALUES ROW(1)' },
  { engine: DatabaseEngine.PostgreSQL, quote: '"', values: 'VALUES (1)' },
])('readsOf on $engine', ({ engine, quote, values }) => {
  test.each([
    [
      'SELECT a.id, a.titre, au.nom FROM article a JOIN auteur au ON au.id = a.auteur_id',
      { article: 1, auteur: 1 },
    ],
    [
      'SELECT a.id, b.titre FROM article a JOIN article b ON b.id = a.parent_id',
      { article: 2 },
    ],
    ['SELECT article.id FROM article', { article: 1 }],
    ['SELECT id FROM shop.article', { article: 1 }],
    [
      `SELECT id FROM ${quote}shop${quote}.${quote}article${quote}`,
      { article: 1 },
    ],
    ['SELECT id FROM other.article', {}],
    // a qualified name is read by the lexer: spaces, a line break or a comment around its dot
    [
      'SELECT a.id, b.titre FROM article a JOIN shop . article b ON b.id = a.parent_id',
      { article: 2 },
    ],
    [
      `SELECT id FROM ${quote}shop${quote} . ${quote}article${quote}`,
      { article: 1 },
    ],
    ['SELECT id FROM shop\n.article', { article: 1 }],
    ['SELECT id FROM shop./* c */article', { article: 1 }],
    ['SELECT id FROM other . article', {}],
    ['SELECT Article.id FROM Article', { article: 1 }],
    ["SELECT 'union', 'select' FROM article", { article: 1 }],
  ])('%s reads %j', (sql, expected) => {
    expect(
      Object.fromEntries(readsOf(sql, engine, 'shop')?.counts ?? [])
    ).toEqual(expected);
  });

  test.each([
    `WITH x AS (${values}) SELECT id FROM article`,
    'SELECT id FROM article UNION TABLE auteur',
    'SELECT id FROM article INTERSECT TABLE auteur',
    'SELECT id FROM article EXCEPT TABLE auteur',
    'SELECT x.id FROM (SELECT id FROM article) x',
    'SELECT x.id FROM (WITH v AS (TABLE article) TABLE v) x',
    'SELECT id FROM article WHERE auteur_id IN (SELECT id FROM auteur)',
    'SELECT id FROM article WHERE',
  ])('trusts no origin in %s', (sql) => {
    expect(readsOf(sql, engine, 'shop')).toBeNull();
  });

  test.each([
    [
      'SELECT a.id, v.titre AS t, a.*, x, a.id + 1, UPPER(v.titre) FROM article a JOIN vue v ON v.id = a.id',
      ['article', 'vue', 'article', null, null, null],
    ],
    [
      `SELECT A.id, ${quote}v${quote}.${quote}titre${quote} FROM Article A JOIN vue v ON v.id = A.id`,
      ['article', 'vue'],
    ],
    [
      'SELECT article.id, shop.vue.titre FROM article JOIN shop.vue ON vue.id = article.id',
      ['article', 'vue'],
    ],
  ])('%s ties its columns to %j', (sql, columns) => {
    expect(readsOf(sql, engine, 'shop')).toEqual({
      counts: expect.any(Map),
      columns,
      readsAnotherDatabase: false,
    });
  });

  test('ties no column to a relation of another database', () => {
    expect(
      readsOf(
        'SELECT a.id, o.titre, other.t.x FROM article a JOIN other.vue o ON o.id = a.id JOIN other.t ON t.id = a.id',
        engine,
        'shop'
      )
    ).toEqual({
      counts: new Map([['article', 1]]),
      columns: ['article', null, null],
      readsAnotherDatabase: true,
    });
  });

  // MariaDB names the alias of a view as the table of its columns
  test.each([
    'SELECT * FROM article a JOIN other.vue article ON article.id = a.id',
    'SELECT * FROM other.vue article JOIN article a ON article.id = a.id',
    'SELECT * FROM article a JOIN other.article ON other.article.id = a.id',
    'SELECT * FROM other.article JOIN article a ON other.article.id = a.id',
    'SELECT * FROM article a JOIN other.t o ON o.id = a.id',
  ])('reads another database in %s', (sql) => {
    expect(readsOf(sql, engine, 'shop')?.readsAnotherDatabase).toBe(true);
  });

  test.each([
    'SELECT article.titre FROM other.article JOIN article ON other.article.id = article.id',
    'SELECT article.titre FROM article JOIN other.article ON other.article.id = article.id',
  ])('ties a column to no relation two of them name alike in %s', (sql) => {
    expect(readsOf(sql, engine, 'shop')?.columns).toEqual([null]);
  });
});

test.each([
  ['SELECT * FROM article a JOIN temp.recent r ON r.id = a.id', true],
  ['SELECT * FROM article a JOIN TEMP.recent r ON r.id = a.id', true],
  ['SELECT * FROM article a JOIN aux.t o ON o.id = a.id', true],
])('readsOf on SQLite reads another database in %s: %s', (sql, other) => {
  expect(
    readsOf(sql, DatabaseEngine.SQLite, 'main')?.readsAnotherDatabase
  ).toBe(other);
});

// SQLite reads a string as a name where a name is expected
test('readsOf counts a table named by a string on SQLite', () => {
  expect(
    readsOf(
      "SELECT a.id, b.titre FROM article a JOIN 'article' b ON b.id = a.parent_id",
      DatabaseEngine.SQLite,
      'main'
    )?.counts
  ).toEqual(new Map([['article', 2]]));
});

test.each([
  [
    DatabaseEngine.MySQL,
    'SELECT auteur_id, COUNT(*) FROM article GROUP BY auteur_id WITH ROLLUP',
  ],
  [
    DatabaseEngine.PostgreSQL,
    'SELECT id, CAST(publie_le AS timestamp with time zone) FROM article',
  ],
  [
    DatabaseEngine.PostgreSQL,
    'SELECT a.id, t.n FROM article a, unnest(a.tags) WITH ORDINALITY t(tag, n)',
  ],
])('readsOf on %s reads a WITH that opens no query: %s', (engine, sql) => {
  expect(readsOf(sql, engine, 'shop')?.counts).toEqual(
    new Map([['article', 1]])
  );
});

test('readsOf counts the tables beside a function', () => {
  expect(
    readsOf(
      'SELECT a.id, g FROM article a, generate_series(1, 3) g',
      DatabaseEngine.PostgreSQL,
      'public'
    )?.counts
  ).toEqual(new Map([['article', 1]]));
});
