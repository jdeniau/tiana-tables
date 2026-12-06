import type { InsertRowRequest } from '../insertRow';
import type { BuiltQuery } from './readQuery';

/**
 * What follows `INSERT INTO t`: the columns named and their bound values,
 * or `emptyRow`, the engine's way of leaving every column to the server.
 * Parameters are numbered, a column name being no valid parameter name.
 */
export function insertClause(
  values: InsertRowRequest['values'],
  escapeIdentifier: (identifier: string) => string,
  emptyRow: string
): BuiltQuery {
  if (values.length === 0) {
    return { sql: emptyRow, values: {} };
  }

  const names = values.map((_, index) => `value${index}`);

  return {
    sql:
      `(${values.map(({ column }) => escapeIdentifier(column)).join(', ')}) ` +
      `VALUES (${names.map((name) => `:${name}`).join(', ')})`,
    values: Object.fromEntries(
      values.map(({ value }, index) => [names[index], value])
    ),
  };
}
