import type {
  ForeignKeysHelper,
  ReferencingKey,
} from '../../sql/ForeignKeysHelper';
import type { CountRowsRequest } from '../../sql/countRows';
import type { Dialect } from '../../sql/dialect/types';
import { FilterOperator, buildFilterClause } from '../../sql/filterClause';
import type { ResultField } from '../../sql/resultField';
import { cellValueToSqlLiteral } from './CellContextMenu/cellValueToSqlLiteral';
import { filteredTableUrl } from './databaseUrl';

/** The rows of one key pointing at a row: how to count them, and the page listing them. */
export interface ReferencingRows {
  key: ReferencingKey;
  count: CountRowsRequest;
  to: string;
}

/** The columns of a key, as a line naming it reads them after its table. */
export function referencingColumnsText(key: ReferencingKey): string {
  return key.columns.map(({ column }) => column).join(', ');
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

/** The keys pointing at the row one field of a result is read from, by that field. */
export interface ReferencedField {
  table: string;
  value: unknown;
  referencing: Array<ReferencingRows>;
}

/**
 * The rows pointing at one row of a result, field by field as the grid's arrows:
 * each side of a self-join reads its own value.
 */
export function rowReferencingRows(
  dialect: Dialect,
  connectionSlug: string,
  foreignKeys: ForeignKeysHelper,
  fields: ReadonlyArray<{ field: ResultField; value: unknown }>
): Array<ReferencedField> {
  const listed = new Set<string>();

  return fields.flatMap(({ field, value }) => {
    const { table, name } = field;

    if (table === null) {
      return [];
    }

    const keys = foreignKeys
      .getReferencingKeys(table)
      .filter(({ columns }) => columns[0].referencedColumn === name);
    const rows = referencingRowsOf(dialect, connectionSlug, keys, (column) =>
      column === name
        ? value
        : fields.find(
            (other) =>
              other.field.table === table && other.field.name === column
          )?.value
    );
    // a field read twice (`SELECT id, id`) lists its keys once
    const referencing = rows.filter(({ to }) => !listed.has(to));

    referencing.forEach(({ to }) => listed.add(to));

    return referencing.length > 0 ? [{ table, value, referencing }] : [];
  });
}
