import { NotEditableReason } from './columnEditing';
import type { DatabaseEngine } from './engine';
import { type ResultField, originIn } from './resultField';
import { countTablesRead, holdsSeveralQueries } from './tableName';

/** How the cells a result reads from one table reach their row: its primary key, read from the result, or why it cannot be. */
export type TableKey =
  | { primaryKey: Array<string>; reason?: undefined }
  | { reason: NotEditableReason; primaryKey?: undefined };

export interface TableKeys {
  /** by table name, for each table of the current database the result reads */
  byTable: Record<string, TableKey>;
  /** why a column read from no table of the current database cannot be written */
  withoutTable: NotEditableReason;
}

/** How the cells of a result reach their rows, the primary key asked once per table the statement reads once. */
export async function tableKeysOf(
  sql: string,
  engine: DatabaseEngine,
  fields: ReadonlyArray<ResultField>,
  database: string,
  primaryKeyColumns: (table: string) => Promise<Array<string>>
): Promise<TableKeys> {
  const origins = fields.map((field) => originIn(field, database));
  const tables = new Set(
    origins.flatMap((origin) => (origin ? [origin.table] : []))
  );
  // MySQL and PostgreSQL name no table for a column of a `UNION`
  const withoutTable =
    origins.includes(null) && holdsSeveralQueries(sql, engine)
      ? NotEditableReason.IndirectRead
      : NotEditableReason.UnknownColumn;

  if (tables.size === 0) {
    return { byTable: {}, withoutTable };
  }

  const counts = countTablesRead(sql, engine, database);

  const keyOf = async (table: string): Promise<TableKey> => {
    // SQLite names the table a view reads, which the statement does not
    const count = counts?.get(table.toLowerCase()) ?? 0;

    if (count === 0) {
      return { reason: NotEditableReason.IndirectRead };
    }

    if (count > 1) {
      return { reason: NotEditableReason.TableReadTwice };
    }

    const primaryKey = await primaryKeyColumns(table);

    if (primaryKey.length === 0) {
      return { reason: NotEditableReason.NoPrimaryKey };
    }

    return primaryKey.every((column) =>
      origins.some(
        (origin) => origin?.table === table && origin.column === column
      )
    )
      ? { primaryKey }
      : { reason: NotEditableReason.KeyNotInResult };
  };

  const byTable = Object.fromEntries(
    await Promise.all(
      [...tables].map(async (table) => [table, await keyOf(table)] as const)
    )
  );

  return { byTable, withoutTable };
}
