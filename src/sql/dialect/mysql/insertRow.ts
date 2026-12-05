import invariant from 'tiny-invariant';
import type { InsertRowRequest } from '../../insertRow';
import type { WriteResult } from '../../types';
import type { PrimaryKeyPart } from '../../updateCell';
import { insertClause } from '../insertClause';
import { primaryKeyClause } from '../primaryKeyClause';
import type { RowInsert } from '../types';
import { escapeIdentifier } from './escapeIdentifier';

function qualify({
  database,
  table,
}: Pick<InsertRowRequest, 'database' | 'table'>): string {
  return `${escapeIdentifier(database)}.${escapeIdentifier(table)}`;
}

/**
 * The key of the row just inserted: the values the INSERT gave its columns,
 * and `LAST_INSERT_ID()` for the one it left to `AUTO_INCREMENT`.
 * `null` without a key, or with a key part nothing tells.
 */
function insertedKey(
  { values, primaryKey }: InsertRowRequest,
  { insertId }: WriteResult
): Array<PrimaryKeyPart> | null {
  const missing = primaryKey.filter(
    (column) =>
      !values.some((given) => given.column === column && given.value !== null)
  );

  // a table holds one AUTO_INCREMENT column at most, so one part only can come from it
  if (primaryKey.length === 0 || missing.length > 1) {
    return null;
  }

  if (missing.length === 1 && insertId === null) {
    return null;
  }

  return primaryKey.map((column) => {
    const value =
      values.find((given) => given.column === column)?.value ?? insertId;

    invariant(value !== null, 'Every key part was given or generated');

    return { column, value };
  });
}

/** MySQL has no `RETURNING`: the row is read back by its key. */
export function mysqlInsertRow(request: InsertRowRequest): RowInsert {
  const clause = insertClause(request.values, escapeIdentifier, '() VALUES ()');

  return {
    write: {
      sql: `INSERT INTO ${qualify(request)} ${clause.sql}`,
      values: clause.values,
    },

    readBack: (written) => {
      const key = insertedKey(request, written);

      if (!key) {
        return null;
      }

      const where = primaryKeyClause(key, escapeIdentifier, 'key');

      return {
        sql: `SELECT * FROM ${qualify(request)} WHERE ${where.sql} LIMIT 1`,
        values: where.values,
      };
    },
  };
}
