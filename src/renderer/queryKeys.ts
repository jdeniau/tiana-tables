import type { CountRowsRequest } from '../sql/countRows';
import type { SelectLabelsRequest } from '../sql/selectLabels';
import type { SelectRowRequest } from '../sql/selectRow';

/** The keys of the query cache, the connection first so that closing it removes all of its entries. */
export const queryKeys = {
  connection: (connectionSlug: string) => [connectionSlug] as const,

  /** the rows of a table, whatever their filter and order: a cell written elsewhere changes them */
  everyTableRows: (
    connectionSlug: string,
    database: string,
    tableName: string
  ) => [connectionSlug, database, 'tableRows', tableName] as const,

  /** keyed by the SQL of the first page, which holds everything the rows depend on */
  tableRows: (
    connectionSlug: string,
    database: string,
    tableName: string,
    firstPageSql: string
  ) =>
    [
      ...queryKeys.everyTableRows(connectionSlug, database, tableName),
      firstPageSql,
    ] as const,

  /** the columns of a table as the structure page lists them, read by the insert panel */
  tableStructure: (
    connectionSlug: string,
    database: string,
    tableName: string
  ) => [connectionSlug, database, 'tableStructure', tableName] as const,

  /** the row a foreign key points at, previewed while its value is edited */
  linkedRow: (connectionSlug: string, request: SelectRowRequest | null) =>
    [connectionSlug, request?.database ?? '', 'linkedRow', request] as const,

  /** every label of a database: a write to one of its rows can rename what a key points at */
  databaseForeignKeyLabels: (connectionSlug: string, database: string) =>
    [connectionSlug, database, 'foreignKeyLabels'] as const,

  /** the labels of the rows some foreign keys of a grid point at */
  foreignKeyLabels: (connectionSlug: string, request: SelectLabelsRequest) =>
    [
      ...queryKeys.databaseForeignKeyLabels(connectionSlug, request.database),
      request,
    ] as const,

  /** every count of the rows pointing at a row, in a database: a deletion can cascade to any table */
  databaseReferencingCounts: (connectionSlug: string, database: string) =>
    [connectionSlug, database, 'referencingCount'] as const,

  /** how many rows of a table one key points at a row with */
  referencingCount: (connectionSlug: string, request: CountRowsRequest) =>
    [
      ...queryKeys.databaseReferencingCounts(connectionSlug, request.database),
      request,
    ] as const,

  /** what the editor learnt from the statements run on a database */
  queryHistory: (connectionSlug: string, database: string) =>
    [connectionSlug, database, 'queryHistory'] as const,

  /** the texts run on a database since its history last loaded, most recent first: written by the SQL page's action, never fetched */
  recentRuns: (connectionSlug: string, database: string) =>
    [connectionSlug, database, 'recentRuns'] as const,

  /** what the statements of the SQL page answered: written by its action, never fetched */
  sqlResult: (connectionSlug: string, database: string) =>
    [connectionSlug, database, 'sqlResult'] as const,
};
