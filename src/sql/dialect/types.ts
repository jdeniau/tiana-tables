import type { CountRowsRequest } from '../countRows';
import type { DeleteRowsRequest } from '../deleteRows';
import type { DatabaseEngine } from '../engine';
import type { InsertRowRequest } from '../insertRow';
import type { SelectLabelsRequest } from '../selectLabels';
import type { SelectRowRequest } from '../selectRow';
import type { QueryReturnType, WriteResult } from '../types';
import type { UpdateCellOutcome, UpdateCellRequest } from '../updateCell';
import type { DescribedColumn, DialectMetadata } from './metadata';
import type { BuiltQuery, ReadQuery } from './readQuery';

/**
 * Writing one cell only if it still holds what the grid showed,
 * and telling what became of it.
 * `Read` is what the read-back answers, which only its dialect interprets.
 */
export interface GuardedUpdate<Read = unknown> {
  write: BuiltQuery;

  /** Settled by the write alone, or `undefined` when the read-back must tell. */
  outcomeOfWrite(written: QueryReturnType): UpdateCellOutcome | undefined;

  readBack: ReadQuery<Read>;

  outcomeOfReadBack(written: QueryReturnType, read: Read): UpdateCellOutcome;
}

/** Inserting one row, and reading it back as the server stored it. */
export interface RowInsert {
  write: BuiltQuery;

  /**
   * The statement reading the inserted row, `null` when nothing identifies it;
   * absent where `write` answers the row itself.
   */
  readBack?(written: WriteResult): BuiltQuery | null;
}

/**
 * The SQL text that differs from one server to another.
 *
 * No driver import belongs here: the renderer builds SQL of its own, so it
 * loads this too.
 */
export interface Dialect {
  /** The engine this text is written for, which also picks its grammar. */
  engine: DatabaseEngine;

  /** Quote one identifier; the caller assembles the qualification itself. */
  escapeIdentifier(identifier: string): string;

  /** A table named by its database: `` `db`.`t` `` on MySQL. */
  qualify(databaseName: string, tableName: string): string;

  /** The statement making unqualified names resolve in `databaseName`, absent where a connection opens one database. */
  useDatabase?(databaseName: string): string;

  /** Quote a string so it reads as one value, whatever it holds. */
  escapeLiteral(text: string): string;

  /** How this server spells a boolean in a comparison. */
  booleanLiteral(value: boolean): string;
  /** Bytes as a literal of this server, every one of them kept. */
  bytesLiteral(bytes: Uint8Array): string;

  /** A database the server keeps for itself, which the user did not create. */
  isSystemDatabase(databaseName: string): boolean;

  /** The databases whose views may read another database, naming its tables as their columns' origin: SQLite's `temp`. */
  databasesViewingOthers: ReadonlySet<string>;

  /** What the app asks this server about itself. */
  metadata: DialectMetadata;

  guardedUpdate(request: UpdateCellRequest): GuardedUpdate;

  /** One statement inserting one row, the columns it does not name left to the server. */
  insertRow(request: InsertRowRequest): RowInsert;

  /** The columns the server numbers itself when an INSERT names none. */
  autoIncrementColumns(columns: ReadonlyArray<DescribedColumn>): Array<string>;

  /** One statement deleting every row named, and nothing else. */
  deleteRows(request: DeleteRowsRequest): BuiltQuery;

  /** The one row the key points at, every column of it. */
  selectRow(request: SelectRowRequest): BuiltQuery;

  /** How many rows hold every value of the key, read as an array of one column. */
  countRows(request: CountRowsRequest): BuiltQuery;

  /** The rows the keys point at: their key, then the start of their label. */
  selectLabels(request: SelectLabelsRequest): BuiltQuery;

  /** The label column and no row: the driver announces its type all the same, which `selectLabels` casts to text. */
  selectLabelColumn(
    request: Pick<SelectLabelsRequest, 'database' | 'table' | 'labelColumn'>
  ): BuiltQuery;
}
