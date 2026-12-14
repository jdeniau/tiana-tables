import { type NoKeyReason, NotEditableReason } from './columnEditing';
import { type Relation, isView } from './dialect/metadata';
import type { DatabaseEngine } from './engine';
import { type ColumnOrigin, type ResultField, originIn } from './resultField';
import { type StatementReads, holdsSeveralQueries, readsOf } from './tableName';

/** How the cells a result reads from one table reach their row: its primary key, read from the result, or why it cannot be. */
export type TableKey =
  | { primaryKey: Array<string>; reason?: undefined }
  | { reason: NoKeyReason; primaryKey?: undefined };

export interface TableKeys {
  /** by table name, for each table of the current database the result reads */
  byTable: Record<string, TableKey>;
  /** why a column read from no table of the current database cannot be written */
  withoutTable: NoKeyReason;
  /** the fields a view may have answered, by position: their origin may name another row than the one read */
  viewFields: ReadonlyArray<number>;
}

/**
 * How the cells of a result reach their rows, the primary key asked once per table the statement reads once.
 * A question the server does not answer holds read-only the tables it was about, rather than the whole run failing.
 */
export async function tableKeysOf(
  sql: string,
  engine: DatabaseEngine,
  fields: ReadonlyArray<ResultField>,
  database: string,
  primaryKeyColumns: (table: string) => Promise<Array<string>>,
  relations: () => Promise<Array<Relation>>
): Promise<TableKeys> {
  const origins = fields.map((field) => originIn(field, database));
  // MySQL and PostgreSQL name no table for a column of a `UNION`
  const withoutTable =
    origins.includes(null) && holdsSeveralQueries(sql, engine)
      ? NotEditableReason.IndirectRead
      : NotEditableReason.UnknownColumn;

  if (origins.every((origin) => origin === null)) {
    return { byTable: {}, withoutTable, viewFields: [] };
  }

  const reads = readsOf(sql, engine, database);
  let viewFields: Array<number> = [];

  if (reads) {
    let known: Array<Relation>;

    try {
      known = await relations();
    } catch (error) {
      console.error('The relations of the database could not be read', error);

      const unread = { reason: NotEditableReason.KeysUnread } as const;

      return {
        byTable: Object.fromEntries(
          origins.flatMap((origin) => (origin ? [[origin.table, unread]] : []))
        ),
        withoutTable,
        viewFields: [],
      };
    }

    viewFields = viewFieldsOf(reads, origins, known);
  }

  const trusted = origins.map((origin, index) =>
    viewFields.includes(index) ? null : origin
  );
  const tables = new Set(
    trusted.flatMap((origin) => (origin ? [origin.table] : []))
  );

  const keyOf = async (table: string): Promise<TableKey> => {
    // SQLite names the table a view reads, which the statement does not
    const count = reads?.counts.get(table.toLowerCase()) ?? 0;

    if (count === 0) {
      return { reason: NotEditableReason.IndirectRead };
    }

    if (count > 1) {
      return { reason: NotEditableReason.TableReadTwice };
    }

    let primaryKey: Array<string>;

    try {
      primaryKey = await primaryKeyColumns(table);
    } catch (error) {
      console.error(`The primary key of ${table} could not be read`, error);

      return { reason: NotEditableReason.KeysUnread };
    }

    if (primaryKey.length === 0) {
      return { reason: NotEditableReason.NoPrimaryKey };
    }

    return primaryKey.every((column) =>
      trusted.some(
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

  return { byTable, withoutTable, viewFields };
}

/**
 * The fields a view may have answered, by position: those the `SELECT` list ties to a relation that is no table of the database,
 * and those it ties to none in a statement reading such a relation, or any of another database — MariaDB names the view's alias as their table, SQLite the table a `temp` view reads.
 */
function viewFieldsOf(
  { counts, columns, readsAnotherDatabase }: StatementReads,
  origins: ReadonlyArray<ColumnOrigin | null>,
  relations: ReadonlyArray<Relation>
): Array<number> {
  const tables = new Set(
    relations
      .filter(({ kind }) => !isView(kind))
      .map(({ name }) => name.toLowerCase())
  );
  const readsTablesOnly =
    !readsAnotherDatabase &&
    [...counts.keys()].every((name) => tables.has(name));
  // a `*` stands for several fields, and the list ties none of them then
  const tied = columns.length === origins.length ? columns : [];

  return origins.flatMap((origin, index) => {
    const relation = tied[index];
    const fromTable = relation ? tables.has(relation) : readsTablesOnly;

    return origin && !fromTable ? [index] : [];
  });
}
