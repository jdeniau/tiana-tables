import type { ColumnOrigin } from '../../resultField';

/** A column of a result as `pg` locates it: the OID of its relation, and its number there. */
export interface ColumnRef {
  tableID: number;
  columnID: number;
}

/** A column as the catalog names it: its relation's OID, its number, its schema, relation and name. */
export interface CatalogColumn {
  attrelid: number;
  attnum: number;
  nspname: string;
  relname: string;
  attname: string;
}

const keyOf = ({ tableID, columnID }: ColumnRef) => `${tableID}.${columnID}`;

/** the command pg reports for a statement that only reads, which renames nothing */
const SELECT_COMMAND = 'SELECT';

/**
 * The column each column of a result is read from, by its OID and number, given the command of the statement that answered it.
 *
 * `pg` gives numbers and no name, where the renderer looks columns up by name.
 * Each column is asked of the catalog once — `null` when it names none any more —
 * and again after any statement but a `SELECT`, since a rename keeps the numbers;
 * a failed lookup costs the columns their origin, never the result.
 */
export function columnOrigins(
  lookup: (columns: Array<ColumnRef>) => Promise<Array<CatalogColumn>>
): (
  columns: ReadonlyArray<ColumnRef>,
  command: string
) => Promise<(column: ColumnRef) => ColumnOrigin | null> {
  const known = new Map<string, ColumnOrigin | null>();
  const originOf = (column: ColumnRef) => known.get(keyOf(column)) ?? null;

  return async (columns, command) => {
    if (command !== SELECT_COMMAND) {
      known.clear();
    }

    // a column computed by the query belongs to no relation: its OID is 0
    const missing = [
      ...new Map(
        columns
          .filter((column) => column.tableID !== 0 && !known.has(keyOf(column)))
          .map((column) => [keyOf(column), column])
      ).values(),
    ];

    if (missing.length === 0) {
      return originOf;
    }

    try {
      const found = new Map(
        (await lookup(missing)).map((row) => [
          keyOf({ tableID: row.attrelid, columnID: row.attnum }),
          { database: row.nspname, table: row.relname, column: row.attname },
        ])
      );

      for (const column of missing) {
        known.set(keyOf(column), found.get(keyOf(column)) ?? null);
      }
    } catch {
      // asked again with the next result
    }

    return originOf;
  };
}
