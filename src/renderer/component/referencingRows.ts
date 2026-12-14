import type {
  ForeignKeysHelper,
  ReferencingKey,
} from '../../sql/ForeignKeysHelper';
import type { CountRowsRequest } from '../../sql/countRows';
import type { Dialect } from '../../sql/dialect/types';
import { FilterOperator, buildFilterClause } from '../../sql/filterClause';
import type { ColumnOrigin } from '../../sql/resultField';
import { cellValueToSqlLiteral } from './CellContextMenu/cellValueToSqlLiteral';
import { filteredTableUrl } from './databaseUrl';

/** The rows of one key pointing at a row: how to count them, and the page listing them. */
export interface ReferencingRows {
  key: ReferencingKey;
  count: CountRowsRequest;
  to: string;
}

/**
 * The rows each key points at the row with, `valueOf` reading a referenced column of the row.
 * A key is left out when one of its values compares to nothing: NULL, bytes, a column the row lacks.
 */
export function referencingRowsOf(
  dialect: Dialect,
  connectionSlug: string,
  keys: ReadonlyArray<ReferencingKey>,
  valueOf: (column: string) => unknown
): Array<ReferencingRows> {
  return keys.flatMap((key) => {
    const parts = key.columns.map(({ column, referencedColumn }) => {
      const value = valueOf(referencedColumn);
      const literal = cellValueToSqlLiteral(dialect, value);

      // what the count binds, as a primary key's value is
      return (typeof value === 'number' || typeof value === 'string') &&
        literal !== undefined
        ? { column, value, literal }
        : null;
    });

    if (!parts.every((part) => part !== null)) {
      return [];
    }

    const where = parts
      .map(({ column, literal }) =>
        buildFilterClause(dialect, column, FilterOperator.Equals, literal)
      )
      .join(' AND ');

    return [
      {
        key,
        count: {
          database: key.database,
          table: key.table,
          key: parts.map(({ column, value }) => ({ column, value })),
        },
        to: filteredTableUrl(connectionSlug, key.database, key.table, where),
      },
    ];
  });
}

/** Reads the rows keys point at a row with, `valueOf` reading a referenced column of that row. */
export type ReferencingRowsReader = (
  keys: ReadonlyArray<ReferencingKey>,
  valueOf: (column: string) => unknown
) => Array<ReferencingRows>;

/** The keys pointing at the row one field of a result is read from, by that field. */
export interface ReferencedField {
  /** where the field stands among those given, the same from one row to the next: it tells the two sides of a self-join apart */
  position: number;
  table: string;
  value: unknown;
  referencing: Array<ReferencingRows>;
}

/** A field of a result with its value in one row, `origin` resolved in the database of the foreign keys. */
export type RowField = { origin: ColumnOrigin | null; value: unknown };

/**
 * Reads a column of the table `origin` belongs to, in its row:
 * its own value for its own column, since a self-join holds two fields of that column.
 */
function valueBesideField(
  fields: ReadonlyArray<RowField>,
  origin: ColumnOrigin,
  value: unknown
): (column: string) => unknown {
  return (column) =>
    column === origin.column
      ? value
      : fields.find(
          (other) =>
            other.origin?.table === origin.table &&
            other.origin.column === column
        )?.value;
}

/** Lists the rows of a key once, at the first field leading to them (`SELECT id, id`), and drops a field left with none. */
function withoutRepeatedRows(
  referenced: ReadonlyArray<ReferencedField>
): Array<ReferencedField> {
  const listed = new Set<string>();

  return referenced.flatMap((field) => {
    const referencing = field.referencing.filter(({ to }) => !listed.has(to));

    referencing.forEach(({ to }) => listed.add(to));

    return referencing.length > 0 ? [{ ...field, referencing }] : [];
  });
}

/** The rows pointing at one row of a result, field by field as the grid's arrows. */
export function referencedFields(
  rowsOf: ReferencingRowsReader,
  foreignKeys: ForeignKeysHelper,
  fields: ReadonlyArray<RowField>
): Array<ReferencedField> {
  return withoutRepeatedRows(
    fields.flatMap(({ origin, value }, position) =>
      origin === null
        ? []
        : [
            {
              position,
              table: origin.table,
              value,
              referencing: rowsOf(
                foreignKeys.getReferencingKeysAt(origin.table, origin.column),
                valueBesideField(fields, origin, value)
              ),
            },
          ]
    )
  );
}
