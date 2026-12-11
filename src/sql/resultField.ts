/**
 * What a column holds, as far as the app needs to know.
 *
 * The renderer decides from a kind — the alignment, the editor, which axis a
 * chart offers — so no protocol number of an engine reaches it. `String` and
 * `Text` are two members because the grid colours them differently, not because
 * SQL tells them apart.
 */
export enum FieldKind {
  Number = 'number',
  Date = 'date',
  DateTime = 'datetime',
  Time = 'time',
  Boolean = 'boolean',
  String = 'string',
  Text = 'text',
  Json = 'json',
  Binary = 'binary',
  Array = 'array',
  /** the server named a type the app makes nothing of */
  Unknown = 'unknown',
}

/** The column of a table or a view a column of a result is read from. */
export interface ColumnOrigin {
  /** a schema on PostgreSQL, `main` or an attached alias on SQLite */
  database: string;
  table: string;
  column: string;
}

/** The origin its three parts name, or `null` when a driver gives one of them none: `null`, `undefined` or an empty string. */
export function columnOrigin(
  database: string | null | undefined,
  table: string | null | undefined,
  column: string | null | undefined
): ColumnOrigin | null {
  return database && table && column ? { database, table, column } : null;
}

/** One column of a result, as the renderer sees it. */
export interface ResultField {
  /** the name the result gives it, its alias when it has one */
  name: string;
  /** `null` for an expression, and a `UNION` outside SQLite */
  origin: ColumnOrigin | null;
  kind: FieldKind;
  /** MariaDB's extended type (`json`, `uuid`, `inet6`…) from its extended metadata; absent elsewhere */
  extendedType?: string;
}

/** The origin of `field` when its table is in `database`, the one whose keys and columns the renderer holds. */
export function originIn(
  field: ResultField,
  database: string | null
): ColumnOrigin | null {
  return field.origin?.database === database ? field.origin : null;
}
