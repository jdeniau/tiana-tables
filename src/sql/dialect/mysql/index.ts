import { escape } from 'mysql';
import { COUNT_TIMEOUT_MS } from '../../countRows';
import { DatabaseEngine } from '../../engine';
import { MAX_LABEL_LENGTH } from '../../selectLabels';
import { toHexDigits } from '../hex';
import {
  keysInClause,
  primaryKeyClause,
  rowsClause,
} from '../primaryKeyClause';
import type { Dialect } from '../types';
import { escapeIdentifier } from './escapeIdentifier';
import { mysqlGuardedUpdate } from './guardedUpdate';
import { mysqlInsertRow } from './insertRow';
import { mysqlMetadata } from './metadata';

function qualify(databaseName: string, tableName: string): string {
  return `${escapeIdentifier(databaseName)}.${escapeIdentifier(tableName)}`;
}

const SYSTEM_DATABASES = new Set([
  'information_schema',
  'mysql',
  'performance_schema',
  'sys',
]);

export const mysqlDialect: Dialect = {
  engine: DatabaseEngine.MySQL,

  escapeIdentifier,

  qualify,

  useDatabase: (databaseName) => `USE ${escapeIdentifier(databaseName)};`,

  // the driver's own escaping, which delegates to `sqlstring` — the package
  // mysql2 escapes with too. `mysql` and never `mysql2`: the renderer calls
  // this, and mysql2 is CommonJS. Narrowed to a string on purpose: `escape`
  // takes `any`, and its object branch calls `Buffer.isBuffer`, undefined in
  // the renderer, while its `Date` branch shifts the value into a time zone it
  // never had.
  escapeLiteral: (text) => escape(text),

  // MySQL has no boolean type: `TRUE` is a synonym of `1`, and a column holding
  // one is a `TINYINT(1)` the driver hands over as a number
  booleanLiteral: (value) => (value ? '1' : '0'),

  // the standard hexadecimal literal: unlike `0x…`, it stays valid when empty
  bytesLiteral: (bytes) => `X'${toHexDigits(bytes)}'`,

  isSystemDatabase: (databaseName) => SYSTEM_DATABASES.has(databaseName),

  // MariaDB names a view's alias as its columns' table, which `readsOf` checks itself
  databasesViewingOthers: new Set(),

  metadata: mysqlMetadata,

  guardedUpdate: mysqlGuardedUpdate,

  insertRow: mysqlInsertRow,

  autoIncrementColumns: (columns) =>
    columns
      .filter(({ Extra }) => /\bauto_increment\b/i.test(Extra ?? ''))
      .map(({ Column }) => Column),

  // the `LIMIT` bounds the blast radius of a key that matches more than its row, as on the guarded write
  deleteRows: ({ database, table, rows }) => {
    const where = rowsClause(rows, escapeIdentifier);

    return {
      sql: `DELETE FROM ${qualify(database, table)} WHERE ${where.sql} LIMIT ${rows.length}`,
      values: where.values,
    };
  },

  selectRow: ({ database, table, key }) => {
    const where = primaryKeyClause(key, escapeIdentifier, 'key');

    return {
      sql: `SELECT * FROM ${qualify(database, table)} WHERE ${where.sql} LIMIT 1`,
      values: where.values,
    };
  },

  countRows: ({ database, table, key }) => {
    const where = primaryKeyClause(key, escapeIdentifier, 'key');

    // MariaDB runs the executable comment (10.1.2+), MySQL skips it and reads the hint (5.7.8+)
    return {
      sql: `/*M!100102 SET STATEMENT max_statement_time=${COUNT_TIMEOUT_MS / 1000} FOR */ SELECT /*+ MAX_EXECUTION_TIME(${COUNT_TIMEOUT_MS}) */ COUNT(*) FROM ${qualify(database, table)} WHERE ${where.sql}`,
      values: where.values,
    };
  },

  selectLabels: ({ database, table, keyColumn, labelColumn, keys }) => {
    const where = keysInClause(keyColumn, keys, escapeIdentifier);

    return {
      sql:
        `SELECT ${escapeIdentifier(keyColumn)}, LEFT(${escapeIdentifier(labelColumn)}, ${MAX_LABEL_LENGTH}) ` +
        `FROM ${qualify(database, table)} WHERE ${where.sql}`,
      values: where.values,
    };
  },

  selectLabelColumn: ({ database, table, labelColumn }) => ({
    sql: `SELECT ${escapeIdentifier(labelColumn)} FROM ${qualify(database, table)} LIMIT 0`,
    values: {},
  }),
};
