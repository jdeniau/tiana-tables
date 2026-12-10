import { ipcRenderer } from 'electron';
import type { CountRowsRequest } from '../sql/countRows';
import type { DeleteRowsRequest } from '../sql/deleteRows';
import type {
  ColumnDetail,
  ForeignKey,
  Relation,
  ServerTimeZoneName,
  TableStructureRow,
} from '../sql/dialect/metadata';
import { decodeError } from '../sql/errorSerializer';
import type { InsertRowRequest, InsertedRow } from '../sql/insertRow';
import type { SelectLabelsRequest, SelectedLabels } from '../sql/selectLabels';
import type { SelectRowRequest, SelectedRow } from '../sql/selectRow';
import type { TestConnectionRequest } from '../sql/testConnection';
import type { QueryResult, QueryReturnType } from '../sql/types';
import type { UpdateCellOutcome, UpdateCellRequest } from '../sql/updateCell';
import { bindChannel, bindEvent } from './bindChannel';
import { SQL_CHANNEL } from './sqlChannel';

interface Sql {
  executeQuery<T extends QueryReturnType>(
    query: string,
    rowsAsArray?: boolean
  ): QueryResult<T>;
  /**
   * Write one cell, guarded on the value it was loaded with. The main process
   * builds the statement, so no value typed by the user ever reaches the SQL
   * text: they travel as bound parameters.
   */
  updateCell(request: UpdateCellRequest): Promise<UpdateCellOutcome>;
  /** Insert one row, its values bound; answers it as the server stored it, when its key tells it. */
  insertRow(request: InsertRowRequest): Promise<InsertedRow>;
  /** Delete rows by their primary key, in one statement; answers how many the server deleted. */
  deleteRows(request: DeleteRowsRequest): Promise<number>;
  /** The row a key points at, its value bound rather than written into the SQL text. */
  selectRow(request: SelectRowRequest): Promise<SelectedRow>;
  /** How many rows of a table hold every value of a key: those pointing at one row. */
  countRows(request: CountRowsRequest): Promise<number>;
  /** The rows some keys point at, each with the start of its label, and the kind of the column it is read from: two statements, however many keys. */
  selectLabels(request: SelectLabelsRequest): Promise<SelectedLabels>;
  /** Open the connection a form describes, then close it; throws why it could not be opened. */
  testConnection(request: TestConnectionRequest): Promise<void>;
  closeConnection(connectionSlug: string): Promise<void>;
  closeAllConnections(): Promise<void>;
  connectionNameChanged(
    connectionSlug: string | undefined,
    databaseName?: string | undefined
  ): void;
  listDatabases(): Promise<Array<string>>;
  /**
   * Tables, views and the other relations alike, each with its kind: the app browses them all.
   *
   * Every database-scoped query takes its database name explicitly: the
   * `connectionNameChanged` event and the loaders that query are not ordered
   * with one another, so the main process cannot be trusted to already know
   * which database the caller means.
   */
  listTables(databaseName: string): Promise<Array<Relation>>;
  /** Only the columns that reference another. */
  getForeignKeys(databaseName: string): Promise<Array<ForeignKey>>;
  /** The columns of the primary key, in the order the key declares them. */
  getPrimaryKeyColumns(
    databaseName: string,
    tableName: string
  ): Promise<Array<string>>;
  getAllColumns(databaseName: string): Promise<Array<ColumnDetail>>;
  /** Every column of one table with its detail, for the structure page. */
  getTableStructure(
    databaseName: string,
    tableName: string
  ): QueryResult<Array<TableStructureRow>>;
  /** The zone the server writes its date-times in, read on the current connection. */
  getServerTimeZone(): Promise<ServerTimeZoneName>;
}

async function doInvokeQuery(
  sqlChannel: SQL_CHANNEL,
  ...params: Array<unknown>
) {
  const { result, error } = await ipcRenderer.invoke(sqlChannel, ...params);

  if (error) {
    throw decodeError(error);
  }

  return result;
}

export const sql: Sql = {
  executeQuery: async (query, rowsAsArray) =>
    doInvokeQuery(SQL_CHANNEL.EXECUTE_QUERY, query, rowsAsArray),

  updateCell: async (request) =>
    doInvokeQuery(SQL_CHANNEL.UPDATE_CELL, request),

  insertRow: async (request) => doInvokeQuery(SQL_CHANNEL.INSERT_ROW, request),

  deleteRows: async (request) =>
    doInvokeQuery(SQL_CHANNEL.DELETE_ROWS, request),

  selectRow: async (request) => doInvokeQuery(SQL_CHANNEL.SELECT_ROW, request),

  countRows: async (request) => doInvokeQuery(SQL_CHANNEL.COUNT_ROWS, request),

  selectLabels: async (request) =>
    doInvokeQuery(SQL_CHANNEL.SELECT_LABELS, request),

  listDatabases: async () => doInvokeQuery(SQL_CHANNEL.LIST_DATABASES),

  listTables: async (databaseName) =>
    doInvokeQuery(SQL_CHANNEL.LIST_TABLES, databaseName),

  getForeignKeys: async (databaseName) =>
    doInvokeQuery(SQL_CHANNEL.GET_FOREIGN_KEYS, databaseName),

  getPrimaryKeyColumns: async (databaseName, tableName) =>
    doInvokeQuery(SQL_CHANNEL.GET_PRIMARY_KEY_COLUMNS, databaseName, tableName),

  getAllColumns: async (databaseName) =>
    doInvokeQuery(SQL_CHANNEL.GET_ALL_COLUMNS, databaseName),

  getTableStructure: async (databaseName, tableName) =>
    doInvokeQuery(SQL_CHANNEL.GET_TABLE_STRUCTURE, databaseName, tableName),

  getServerTimeZone: async () =>
    doInvokeQuery(SQL_CHANNEL.GET_SERVER_TIME_ZONE),

  testConnection: async (request) =>
    doInvokeQuery(SQL_CHANNEL.TEST_CONNECTION, request),

  closeConnection: bindChannel(SQL_CHANNEL.CLOSE),

  closeAllConnections: bindChannel(SQL_CHANNEL.CLOSE_ALL),

  // events
  connectionNameChanged: bindEvent(SQL_CHANNEL.ON_CONNECTION_CHANGED),
};
