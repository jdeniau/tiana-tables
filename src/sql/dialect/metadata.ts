import type { ResultRow } from '../types';
import type { ReadQuery } from './readQuery';

/** What a relation the app browses is, each server's vocabulary brought to one. */
export enum RelationKind {
  /** partitioned, versioned or temporary alike */
  Table = 'table',
  View = 'view',
  /** a view whose rows are stored until refreshed (PostgreSQL) */
  MaterializedView = 'materializedView',
  /** rows another server holds, through a foreign data wrapper (PostgreSQL) */
  ForeignTable = 'foreignTable',
  /** rows a module computes, as `fts5` does (SQLite) */
  VirtualTable = 'virtualTable',
  /** a sequence, read as a table of one row (MariaDB) */
  Sequence = 'sequence',
}

/** A view, plain or materialized: its rows are read from other relations. */
export function isView(kind: RelationKind): boolean {
  return kind === RelationKind.View || kind === RelationKind.MaterializedView;
}

/** A table, a view or another relation of a database. */
export interface Relation {
  name: string;
  kind: RelationKind;
}

/** One column that references another, both named as the app knows them. */
export interface ForeignKey {
  /**
   * the name of the key, shared by the columns of a composite one,
   * and unique within its table only: PostgreSQL reuses it across tables
   */
  constraintName: string;
  table: string;
  column: string;
  /** may differ from the database the keys were listed for */
  referencedDatabase: string;
  referencedTable: string;
  referencedColumn: string;
}

/**
 * What the app knows of a column, resolved by the dialect:
 * its renderer could not find a PostgreSQL enum's labels.
 */
export interface ColumnDetail {
  table: string;
  name: string;
  nullable: boolean;
  /** computed by the server, which refuses to be told what it holds */
  generated: boolean;
  /** bytes rather than text, which a text editor would corrupt */
  binary: boolean;
  /** the server's own JSON type, which the write casts to: never on MariaDB, whose `information_schema` calls it `longtext` */
  hasJsonType: boolean;
  /** what a closed set accepts, empty where the column is not one */
  allowedValues: Array<string>;
  /** several of `allowedValues` at once: a MySQL `SET` */
  multiValued: boolean;
}

/** One column as the structure page prints it: the keys are its column heads. */
export interface DescribedColumn {
  Column: string;
  /** the whole declaration, e.g. `varchar(255)` or `enum('a','b')` */
  Type: string;
  /** `YES` or `NO`, spelled the way INFORMATION_SCHEMA does */
  Null: string;
  /** `PRI`, `UNI`, `MUL` or empty */
  Key: string;
  Default: string | null;
  /** `auto_increment`, `VIRTUAL GENERATED`, `on update …` */
  Extra: string | null;
  Collation: string | null;
  Comment: string;
}

/** One row of the structure page: a described column, and what it references. */
export interface TableStructureRow extends DescribedColumn, ResultRow {
  /** `table.column` of every foreign key on this column, `database.table.column` to another database, `null` when there is none */
  References: string | null;
}

/** The zone a server writes its date-times in, as it names it. */
export interface ServerTimeZoneName {
  name: string;
  /** MySQL's `SYSTEM`: the name is the machine's abbreviation (`CEST`), which says nothing of summer time */
  isAbbreviation: boolean;
}

/** What the app asks a server about itself. */
export interface DialectMetadata {
  /** The databases, which are the schemas on PostgreSQL, in no particular order. */
  listDatabases(): ReadQuery<Array<string>>;

  /** Tables, views and the other relations alike, in no particular order: the app browses them all. */
  listTables(databaseName: string): ReadQuery<Array<Relation>>;

  /** Only the columns that reference another, the rest being of no use here. */
  listForeignKeys(databaseName: string): ReadQuery<Array<ForeignKey>>;

  /** In the order the key declares them, which a row key has to agree with. */
  listPrimaryKeyColumns(
    databaseName: string,
    tableName: string
  ): ReadQuery<Array<string>>;

  /** Every column of the database, each table's in the order it declares them. */
  listColumns(databaseName: string): ReadQuery<Array<ColumnDetail>>;

  /** Every column of one table, in the order the table declares them. */
  describeTable(
    databaseName: string,
    tableName: string
  ): ReadQuery<Array<DescribedColumn>>;

  /** The zone of this session, in which the server writes a date-time without an offset. */
  serverTimeZone(): ReadQuery<ServerTimeZoneName>;
}
