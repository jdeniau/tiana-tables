import type { FieldKind, ResultField } from './resultField';

/** A field read from a column of a table, under that column's name. */
export function tableField(
  database: string,
  table: string,
  column: string,
  kind: FieldKind
): ResultField {
  return { name: column, origin: { database, table, column }, kind };
}
