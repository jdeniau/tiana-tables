import { DatabaseEngine } from '../../engine';
import { MAX_LABEL_LENGTH } from '../../selectLabels';
import { toHexDigits } from '../hex';
import { insertClause } from '../insertClause';
import {
  keysInClause,
  primaryKeyClause,
  rowsClause,
} from '../primaryKeyClause';
import type { Dialect } from '../types';
import { escapeIdentifier, escapeLiteral } from './escape';
import { postgresGuardedUpdate } from './guardedUpdate';
import { postgresMetadata } from './metadata';

function qualify(schemaName: string, tableName: string): string {
  return `${escapeIdentifier(schemaName)}.${escapeIdentifier(tableName)}`;
}

/** The UI's database is a schema here: a connection opens one database and browses its schemas. */
export const postgresDialect: Dialect = {
  engine: DatabaseEngine.PostgreSQL,

  escapeIdentifier,

  qualify,

  // the schema alone, as `USE` does on MySQL:
  // a name found in no other schema must not resolve to `public` behind the user's back
  useDatabase: (schemaName) =>
    `SET search_path TO ${escapeIdentifier(schemaName)};`,

  escapeLiteral,

  booleanLiteral: (value) => (value ? 'TRUE' : 'FALSE'),

  // `decode` and not `'\x…'::bytea`: the latter reads differently when
  // `standard_conforming_strings` is off, and hex digits need no escaping
  bytesLiteral: (bytes) => `decode('${toHexDigits(bytes)}', 'hex')`,

  // the server refuses to create a schema named `pg_…`
  isSystemDatabase: (schemaName) =>
    schemaName.startsWith('pg_') || schemaName === 'information_schema',

  // a view's columns name the view as their table
  databasesViewingOthers: new Set(),

  metadata: postgresMetadata,

  guardedUpdate: postgresGuardedUpdate,

  // the row comes back as stored, its defaults and its serial filled
  insertRow: ({ database, table, values }) => {
    const clause = insertClause(values, escapeIdentifier, 'DEFAULT VALUES');

    return {
      write: {
        sql: `INSERT INTO ${qualify(database, table)} ${clause.sql} RETURNING *`,
        values: clause.values,
      },
    };
  },

  // a `serial` is a default, `nextval(…)`: only an identity has none
  autoIncrementColumns: (columns) =>
    columns
      .filter(({ Extra }) => Extra?.endsWith('AS IDENTITY'))
      .map(({ Column }) => Column),

  // no `LIMIT` on a `DELETE` here: the primary key targets one row each
  deleteRows: ({ database, table, rows }) => {
    const where = rowsClause(rows, escapeIdentifier);

    return {
      sql: `DELETE FROM ${qualify(database, table)} WHERE ${where.sql}`,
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

    return {
      sql: `SELECT COUNT(*) FROM ${qualify(database, table)} WHERE ${where.sql}`,
      values: where.values,
    };
  },

  selectLabels: ({ database, table, keyColumn, labelColumn, keys }) => {
    const where = keysInClause(keyColumn, keys, escapeIdentifier);

    // `left` takes text only: the cast lets a number or a date name a row
    return {
      sql:
        `SELECT ${escapeIdentifier(keyColumn)}, left(CAST(${escapeIdentifier(labelColumn)} AS text), ${MAX_LABEL_LENGTH}) ` +
        `FROM ${qualify(database, table)} WHERE ${where.sql}`,
      values: where.values,
    };
  },

  selectLabelColumn: ({ database, table, labelColumn }) => ({
    sql: `SELECT ${escapeIdentifier(labelColumn)} FROM ${qualify(database, table)} LIMIT 0`,
    values: {},
  }),
};
