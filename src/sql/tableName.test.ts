import { describe, expect, test } from 'vitest';
import { DatabaseEngine } from './engine';
import {
  extractOuterTableAliases,
  extractTableAliases,
  generateTableAlias,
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
    // Known limitation: the first statement parses on its own, which stops the
    // trimming before the unfinished one is reached. Statements are meant to be
    // split and handled independently, keeping only the one under the caret —
    // see the "SQL statements" rule in CLAUDE.md.
    ['SELECT * FROM t1 a; SELECT * FROM t2 b JOIN ', { a: 't1' }],
  ])('table aliases in unfinished query %j', (sql, expected) => {
    expect(extractTableAliases(sql, DatabaseEngine.MySQL)).toEqual(expected);
  });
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
