import { type EntityContext, EntityContextType } from 'dt-sql-parser';
import {
  AttrName,
  type CommonEntityContext,
} from 'dt-sql-parser/dist/parser/common/entityCollector';
import { getDialect } from './dialect';
import type { DatabaseEngine } from './engine';
import { SQL_RESERVED_KEYWORDS } from './keywords';
import {
  CODE_CHANNEL,
  type SqlParser,
  codeTokens,
  collectEntities,
  getParser,
} from './parser';

export function generateTableAlias(
  tableName: string,
  usedAliases: Array<string>
): string {
  const isAliasForbidden = (alias: string) =>
    usedAliases.includes(alias) ||
    SQL_RESERVED_KEYWORDS.includes(alias.toUpperCase());

  // detect :
  // - the first letter
  // - letters after a `_`
  // -capital letters after a lowercase letter
  const alias = tableName
    .match(/^[a-zA-Z]|(?<=_)[a-zA-Z]|(?<=[a-z])[A-Z]/g)
    ?.join('')
    .toLowerCase();

  if (!alias) {
    throw new Error(
      `Could not generate alias for ${tableName}. This should not happen.`
    );
  }

  if (!isAliasForbidden(alias)) {
    // alias is not used: perfect, return it
    return alias;
  }

  // main alias already exist, let's try to add characters
  if (alias.length === 1) {
    // if alias is one letter long, add the following lettters
    const tableNameAsArray = tableName.substring(1).split('');
    let newAlias = alias;

    while (
      // alias is still used, add one more letter
      isAliasForbidden(newAlias) &&
      // break if the alias is the table name
      newAlias !== tableName
    ) {
      newAlias += tableNameAsArray.shift();
    }

    if (!isAliasForbidden(newAlias)) {
      // if the alias is not used, return it, else, it does mean that the alias is the table name AND that it is already used !
      return newAlias;
    }
  }

  // if the alias is more than one letter long, or we couldn't make an alias already, add a number at the end
  let newAlias = alias;
  let i = 2;

  while (isAliasForbidden(newAlias)) {
    newAlias = `${alias}_${i}`;
    i++;
  }

  return newAlias;
}

type Alias = string;
type TableName = string;

/** `` `t1` `` and `"t1"` both name the table `t1` */
export function unquote(name: string): string {
  return name.replace(/^[`"[]|[`"\]]$/g, '');
}

/**
 * The names of a path, unquoted, as the lexer splits it: `shop . "Article"` is `shop`, `Article`,
 * and SQLite's `'article'` is `article`; `null` for any other text.
 */
function pathOf(parser: SqlParser, text: string): Array<string> | null {
  const tokens = codeTokens(parser, text);
  const isPath =
    tokens.length % 2 === 1 &&
    tokens.every((token, index) => (index % 2 === 1) === (token.text === '.'));

  return isPath
    ? tokens
        .filter((_token, index) => index % 2 === 0)
        .map((name) => unquote(name.text?.replace(/^'|'$/g, '') ?? ''))
    : null;
}

/** `db1.t1` and `` `t1` `` both refer to the table `t1` */
function unqualify(tableNamePath: string): TableName {
  return unquote(lastSegment(tableNamePath));
}

/** `` db1.`t1` `` is `` `t1` `` once its database is left out */
function lastSegment(tableNamePath: string): string {
  return tableNamePath.split('.').at(-1) ?? tableNamePath;
}

/**
 * Extract all table names from the given query, indexed by their alias (or by
 * their own name when they have none).
 *
 * This function does not check that the tables exist, it only reads the SQL.
 * Incomplete queries are expected: the parser reports syntax errors instead of
 * throwing, and still returns the entities it managed to resolve.
 */
export function extractTableAliases(
  sql: string,
  engine: DatabaseEngine
): Record<Alias, TableName> {
  return aliasesOf(tableEntities(getParser(engine), sql));
}

/**
 * The tables of a query outside any parenthesis, those of a subquery being out of its scope,
 * by what qualifies their columns: their alias, or their name as written, quotes kept (`"Article".statut`).
 */
export function extractOuterTableAliases(
  sql: string,
  engine: DatabaseEngine
): Record<Alias, TableName> {
  const parser = getParser(engine);
  const parentheses = parser
    .getAllTokens(sql)
    .filter(
      (token) =>
        token.channel === CODE_CHANNEL &&
        (token.text === '(' || token.text === ')')
    );
  const depthAt = (index: number): number =>
    parentheses
      .filter((token) => token.start < index)
      .reduce((depth, token) => depth + (token.text === '(' ? 1 : -1), 0);

  return aliasesOf(
    tableEntities(parser, sql).filter(
      (table) => depthAt(table.position.startIndex) === 0
    ),
    lastSegment
  );
}

/**
 * The tables of a query, each with the alias written after it only:
 * dt-sql-parser also gives an INSERT's table the alias of a table its SELECT reads.
 */
export function tableEntities(
  parser: SqlParser,
  sql: string
): Array<EntityContext> {
  return withOwnAliases(collectEntities(parser, sql));
}

/** The tables among `entities`, each with the alias written after it only. */
function withOwnAliases(
  entities: ReadonlyArray<EntityContext>
): Array<EntityContext> {
  const tables = entities.filter(
    (entity) => entity.entityContextType === EntityContextType.TABLE
  );

  return tables.map((table) => {
    const alias = table[AttrName.alias];
    // by their ends: a derived table `(SELECT … FROM x) d` starts before `x`
    const followsAnotherTable =
      alias &&
      tables.some(
        (other) =>
          other.position.endIndex > table.position.endIndex &&
          other.position.endIndex < alias.startIndex
      );

    return followsAnotherTable ? { ...table, [AttrName.alias]: null } : table;
  });
}

/** a statement holding one of these answers rows that no single table holds */
const COMBINING_KEYWORDS: ReadonlySet<string> = new Set([
  'UNION',
  'INTERSECT',
  'EXCEPT',
]);

/** Whether a statement holds more than one query: a `WITH`, a `UNION`, `INTERSECT` or `EXCEPT`, a subquery. */
export function holdsSeveralQueries(
  sql: string,
  engine: DatabaseEngine
): boolean {
  const words = getParser(engine)
    .getAllTokens(sql)
    .filter((token) => token.channel === CODE_CHANNEL)
    .map((token) => token.text?.toUpperCase() ?? '');

  return (
    words.some((word, index) =>
      // a query's `WITH` opens it: `timestamp with time zone` and `WITH ROLLUP` hold none
      word === 'WITH'
        ? index === 0 || words[index - 1] === '('
        : COMBINING_KEYWORDS.has(word)
    ) || words.filter((word) => word === 'SELECT').length > 1
  );
}

/** What a statement reads, its names in lower case. */
export interface StatementReads {
  /** how many times it reads each relation of `database`, by its name */
  counts: Map<string, number>;
  /**
   * The relation of `database` each column of its result is read from, in the order of the `SELECT` list:
   * `null` for a column the list ties to none (a bare column, an expression) or to a relation of another database.
   */
  columns: Array<string | null>;
  /**
   * Whether it reads a relation of another database whose columns may name one of `database` as their origin:
   * one under the name of a relation it reads, MariaDB naming a view's alias, or one of SQLite's `temp`, whose views read `main`.
   */
  readsElsewhereAsOwn: boolean;
}

/**
 * What a statement reads from `database`, or `null` when a column's origin may name another row than the one its value comes from:
 * a statement holding several queries, or one the grammar does not parse.
 */
export function readsOf(
  sql: string,
  engine: DatabaseEngine,
  database: string
): StatementReads | null {
  if (holdsSeveralQueries(sql, engine)) {
    return null;
  }

  const parser = getParser(engine);

  // one parse: the parser keeps the tree of its last input, and its errors with it
  if (parser.validate(sql).length > 0) {
    return null;
  }

  const entities = parser.getAllEntities(sql) ?? [];
  const ofDatabase = (qualifier: string | undefined) =>
    (qualifier ?? database).toLowerCase() === database.toLowerCase();
  const counts = new Map<string, number>();
  /** the relation of `database` each alias, or name without an alias, stands for */
  const byQualifier = new Map<string, string | null>();
  const otherDatabases = new Set<string>();

  for (const table of withOwnAliases(entities)) {
    const path = pathOf(parser, table.text);

    // a function, `generate_series(1, 3)`: no column of its rows has an origin
    if (!path) {
      continue;
    }

    const [name, qualifier] = path.toReversed().map((n) => n.toLowerCase());
    const relation = ofDatabase(qualifier) ? name : null;
    const alias = table[AttrName.alias]?.text;

    if (relation) {
      counts.set(relation, (counts.get(relation) ?? 0) + 1);
    } else if (qualifier) {
      otherDatabases.add(qualifier);
    }

    byQualifier.set(alias ? unquote(alias).toLowerCase() : name, relation);
  }

  const selectList =
    entities.find(
      (entity): entity is CommonEntityContext =>
        entity.entityContextType === EntityContextType.QUERY_RESULT
    )?.columns ?? [];
  const columns = selectList.map(({ text }) => {
    // `a.titre`, `a.*` or `shop.article.titre`
    const [relation, qualifier] = (pathOf(parser, text) ?? [])
      .slice(0, -1)
      .toReversed()
      .map((n) => n.toLowerCase());

    if (relation === undefined) {
      return null;
    }

    return qualifier === undefined
      ? (byQualifier.get(relation) ?? null)
      : ofDatabase(qualifier)
        ? relation
        : null;
  });

  return {
    counts,
    columns,
    readsElsewhereAsOwn:
      [...byQualifier].some(
        ([qualifier, relation]) => relation === null && counts.has(qualifier)
      ) ||
      !otherDatabases.isDisjointFrom(getDialect(engine).databasesViewingOthers),
  };
}

/** by the alias of each table, or by `ownName` of its path when it has none */
function aliasesOf(
  tables: Array<EntityContext>,
  ownName = unqualify
): Record<Alias, TableName> {
  return Object.fromEntries(
    tables.map((table) => {
      const alias = table[AttrName.alias]?.text;

      return [alias ?? ownName(table.text), unqualify(table.text)];
    })
  );
}
