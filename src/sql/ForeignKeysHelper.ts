import type { ForeignKey } from './dialect/metadata';
import type { ColumnOrigin } from './resultField';

/** A foreign key with every one of its columns, in the order the key declares them. */
export interface WholeForeignKey {
  referencedDatabase: string;
  referencedTable: string;
  columns: Array<{ column: string; referencedColumn: string }>;
}

/** A table some foreign keys lead to. */
export interface ReachedTable {
  database: string;
  table: string;
}

/** A key of a table of the database, that table included, pointing at a table: every one of its columns. */
export interface ReferencingKey {
  /** the database of `table`, which is also that of the table it points at */
  database: string;
  table: string;
  columns: Array<{ column: string; referencedColumn: string }>;
}

export class ForeignKeysHelper {
  // Can not use JS #private props because of an issue in storybook with react-docgen ¯\_(ツ)_/¯
  private _foreignKeys: Array<ForeignKey>;

  /** the keys to the tables of `database`, which a join can only name bare */
  private _localForeignKeys: Array<ForeignKey>;

  private _database: string;

  /** `foreignKeys` are the keys of the tables of `database` */
  constructor(foreignKeys: Array<ForeignKey>, database: string) {
    this._foreignKeys = foreignKeys;
    this._database = database;
    this._localForeignKeys = foreignKeys.filter(
      (r) => r.referencedDatabase === database
    );
  }

  getForeignKey(tableName: string, columnName: string) {
    const row = this._foreignKeys.find(
      (r) => r.table === tableName && r.column === columnName
    );

    if (!row) {
      return null;
    }

    return {
      referencedDatabaseName: row.referencedDatabase,
      referencedTableName: row.referencedTable,
      referencedColumnName: row.referencedColumn,
    };
  }

  /** The first key the column belongs to, whole: a column of two keys gets the one `getForeignKey` answers. */
  getWholeForeignKey(
    tableName: string,
    columnName: string
  ): WholeForeignKey | null {
    return (
      this.getWholeForeignKeys(tableName).find(({ columns }) =>
        columns.some(({ column }) => column === columnName)
      ) ?? null
    );
  }

  /** Every key of the table, whole, in the order they are listed. */
  getWholeForeignKeys(tableName: string): Array<WholeForeignKey> {
    const byConstraint = new Map<string, WholeForeignKey>();

    for (const row of this._foreignKeys) {
      // by table and name: PostgreSQL lets two tables name a key alike
      if (row.table !== tableName) {
        continue;
      }

      const key = byConstraint.get(row.constraintName) ?? {
        referencedDatabase: row.referencedDatabase,
        referencedTable: row.referencedTable,
        columns: [],
      };

      key.columns.push({
        column: row.column,
        referencedColumn: row.referencedColumn,
      });
      byConstraint.set(row.constraintName, key);
    }

    return [...byConstraint.values()];
  }

  /**
   * The tables the keys of a column point at, then those their own keys point at, and so on.
   * A table of another database ends its path: its keys are not listed here.
   */
  getTablesReachedFrom(origin: ColumnOrigin): Array<ReachedTable> {
    const reached: Array<ReachedTable> = [];
    const follow = (keys: Array<WholeForeignKey>): void => {
      for (const {
        referencedDatabase: database,
        referencedTable: table,
      } of keys) {
        if (
          reached.some(
            (one) => one.database === database && one.table === table
          )
        ) {
          continue;
        }

        reached.push({ database, table });

        if (database === this._database) {
          follow(this.getWholeForeignKeys(table));
        }
      }
    };

    if (origin.database === this._database) {
      follow(
        this.getWholeForeignKeys(origin.table).filter(({ columns }) =>
          columns.some(({ column }) => column === origin.column)
        )
      );
    }

    return reached;
  }

  /** Every key of the database pointing at `tableName`, whole, by table then first column. */
  getReferencingKeys(tableName: string): Array<ReferencingKey> {
    const byConstraint = new Map<string, ReferencingKey>();

    for (const row of this._localForeignKeys) {
      if (row.referencedTable !== tableName) {
        continue;
      }

      // by table and name: PostgreSQL lets two tables name a key alike
      const id = JSON.stringify([row.table, row.constraintName]);
      const key = byConstraint.get(id) ?? {
        database: this._database,
        table: row.table,
        columns: [],
      };

      key.columns.push({
        column: row.column,
        referencedColumn: row.referencedColumn,
      });
      byConstraint.set(id, key);
    }

    return [...byConstraint.values()].sort(
      (a, b) =>
        a.table.localeCompare(b.table) ||
        a.columns[0].column.localeCompare(b.columns[0].column)
    );
  }

  /** The keys pointing at `tableName` by `columnName`, the first column they reference: the one their arrow is drawn at. */
  getReferencingKeysAt(
    tableName: string,
    columnName: string
  ): Array<ReferencingKey> {
    return this.getReferencingKeys(tableName).filter(
      ({ columns }) => columns[0].referencedColumn === columnName
    );
  }

  getLinkBetweenTables(
    tableName: string,
    tableList: Array<{ tableName: string; alias: string | undefined }>
  ) {
    let foundAlias: string | undefined = undefined;
    let isManyToOne = false;

    const row = this._localForeignKeys.find((r) => {
      // handle many-to-one relationship
      if (r.referencedTable === tableName) {
        const foundTable = tableList.find((t) => t.tableName === r.table);

        if (foundTable) {
          foundAlias = foundTable.alias;
          isManyToOne = true;

          return true;
        }
      }

      // handle one-to-one relationship
      if (r.table === tableName) {
        const foundTable = tableList.find(
          (t) => t.tableName === r.referencedTable
        );

        if (foundTable) {
          foundAlias = foundTable.alias;
          isManyToOne = false;

          return true;
        }
      }
    });

    if (!row) {
      return null;
    }

    return {
      columnName: isManyToOne ? row.column : row.referencedColumn,
      referencedColumnName: isManyToOne ? row.referencedColumn : row.column,
      referencedTableName: isManyToOne ? row.table : row.referencedTable,
      alias: foundAlias,
    };
  }
}
