import {
  InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { CountRowsRequest } from '../../../sql/countRows';
import type { InsertedValue } from '../../../sql/insertRow';
import type { ResultField } from '../../../sql/resultField';
import type { SelectLabelsRequest } from '../../../sql/selectLabels';
import type { ResultRow } from '../../../sql/types';
import type { PrimaryKeyPart } from '../../../sql/updateCell';
import { useDialect } from '../../hooks/useDialect';
import { queryKeys } from '../../queryKeys';
import { rowIdOf } from '../rowId';
import { TablePage } from './tableQuery';
import { TableRowsPage, tableRowsQuery } from './tableRowsQuery';

interface TableRows {
  /** the pages loaded so far, `null` until the first one arrives and again after an error */
  result: null | Array<ResultRow>;
  /** how many rows inserted from the grid lead `result`, until the next fetch */
  pinnedCount: number;
  /** the columns of the last page, each tagged with this table */
  fields: null | Array<ResultField>;
  /** the last fetch's error, cleared by the next one that succeeds */
  error: null | Error;
  /** the rows of this query are not there yet: the table's first page, or that of a new order */
  loading: boolean;
  /** the next page is on its way */
  loadingMore: boolean;
  /** fetches the next page and appends it to `result` */
  loadMore: () => void;
  /** writes the value the server answered into the row already loaded, then asks again the labels and the counts read from this table */
  updateValue: (rowIndex: number, columnName: string, value: unknown) => void;
  /** deletes rows by their primary key, then fetches the pages loaded, the labels and the counts again, the rows below having moved up */
  deleteRows: (rowKeys: Array<Array<PrimaryKeyPart>>) => Promise<void>;
  /** inserts a row, then pins the row the server answered ahead of the others; resolves with its id, `null` when the pages were fetched again instead */
  insertRow: (values: Array<InsertedValue>) => Promise<string | null>;
}

/** the rows of a table, fetched one page at a time and kept in the query cache */
export function useTableRows(
  connectionSlug: string,
  page: Omit<TablePage, 'limit' | 'offset'>
): TableRows {
  const dialect = useDialect();
  const queryClient = useQueryClient();
  const rowsQuery = tableRowsQuery(dialect, connectionSlug, page);
  const {
    data,
    error,
    isPending,
    isPlaceholderData,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    ...rowsQuery,
    // the previous order's rows, under the skeleton, keep its headers to click
    placeholderData: keepPreviousData,
  });

  const lastPage = data?.pages.at(-1);
  const loaded = loadedRows(data?.pages ?? [], page.primaryKeys);

  const labelsKey = queryKeys.databaseForeignKeyLabels(
    connectionSlug,
    page.database
  );
  const countsKey = queryKeys.databaseReferencingCounts(
    connectionSlug,
    page.database
  );

  // patched in place, not re-fetched: the value is the server's (see `updateCell`),
  // as fresh as a reload, without losing the rows loaded nor the scroll
  const updateValue = (
    rowIndex: number,
    columnName: string,
    value: unknown
  ) => {
    queryClient.setQueryData(
      rowsQuery.queryKey,
      (previous) =>
        previous &&
        patchRow(previous, loaded.indexes[rowIndex], columnName, value)
    );
    // a label is read from the table its key points at: a write elsewhere changes none
    void queryClient.invalidateQueries({
      queryKey: labelsKey,
      predicate: ({ queryKey }) =>
        (queryKey[3] as SelectLabelsRequest).table === page.tableName,
    });
    // a count is read from the table the key belongs to
    void queryClient.invalidateQueries({
      queryKey: countsKey,
      predicate: ({ queryKey }) =>
        (queryKey[3] as CountRowsRequest).table === page.tableName,
    });
  };

  const deleteRows = async (rowKeys: Array<Array<PrimaryKeyPart>>) => {
    await window.sql.deleteRows({
      database: page.database,
      table: page.tableName,
      rows: rowKeys,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: rowsQuery.queryKey }),
      // an ON DELETE CASCADE can reach any table of the database
      queryClient.invalidateQueries({ queryKey: labelsKey }),
      queryClient.invalidateQueries({ queryKey: countsKey }),
    ]);
  };

  const insertRow = async (values: Array<InsertedValue>) => {
    const { row } = await window.sql.insertRow({
      database: page.database,
      table: page.tableName,
      values,
      primaryKey: page.primaryKeys,
    });
    // without a key, nothing tells the row from its copy in a page loaded later
    const pinned = row !== null && page.primaryKeys.length > 0;

    await Promise.all([
      pinned
        ? queryClient.setQueryData(
            rowsQuery.queryKey,
            (previous) => previous && pinRow(previous, row)
          )
        : queryClient.invalidateQueries({ queryKey: rowsQuery.queryKey }),
      // a key that pointed at no row may point at this one
      queryClient.invalidateQueries({
        queryKey: labelsKey,
        predicate: ({ queryKey }) =>
          (queryKey[3] as SelectLabelsRequest).table === page.tableName,
      }),
      // the new row's keys point at rows of other tables
      queryClient.invalidateQueries({ queryKey: countsKey }),
    ]);

    return pinned ? rowIdOf(row, 0, page.primaryKeys) : null;
  };

  return {
    // the cache keeps the pages of a failed fetch: they are not shown with its error
    result: error || !data ? null : loaded.rows,
    pinnedCount: error ? 0 : loaded.pinned,
    fields:
      lastPage?.[1].map((field) => ({ ...field, table: page.tableName })) ??
      null,
    error,
    loading: isPending || isPlaceholderData,
    loadingMore: isFetchingNextPage,
    loadMore: () => void fetchNextPage(),
    updateValue,
    deleteRows,
    insertRow,
  };
}

/** the pages with the row ahead of the first one's, pinned there until a fetch replaces them */
function pinRow(
  data: InfiniteData<TableRowsPage>,
  row: ResultRow
): InfiniteData<TableRowsPage> {
  const [first, ...others] = data.pages;

  if (!first) {
    return data;
  }

  const [rows, fields, pinned = 0] = first;

  return { ...data, pages: [[[row, ...rows], fields, pinned + 1], ...others] };
}

interface LoadedRows {
  rows: Array<ResultRow>;
  /** how many rows inserted from the grid lead `rows` */
  pinned: number;
  /** the position of each of `rows` across the pages, which `patchRow` counts in */
  indexes: Array<number>;
}

/** the rows of the pages, but a pinned row that a page loaded since holds again */
function loadedRows(
  pages: ReadonlyArray<TableRowsPage>,
  primaryKeys: ReadonlyArray<string>
): LoadedRows {
  const pinned = pages[0]?.[2] ?? 0;
  const all = pages.flatMap(([rows]) => rows);
  const pinnedIds = new Set(
    all.slice(0, pinned).map((row, index) => rowIdOf(row, index, primaryKeys))
  );
  const rows: Array<ResultRow> = [];
  const indexes: Array<number> = [];

  all.forEach((row, index) => {
    if (index < pinned || !pinnedIds.has(rowIdOf(row, index, primaryKeys))) {
      rows.push(row);
      indexes.push(index);
    }
  });

  return { rows, pinned, indexes };
}

/** the pages with one row replaced, `rowIndex` counted across all of them */
function patchRow(
  data: InfiniteData<TableRowsPage>,
  rowIndex: number,
  columnName: string,
  value: unknown
): InfiniteData<TableRowsPage> {
  let start = 0;

  const pages = data.pages.map((page): TableRowsPage => {
    const [rows] = page;
    const index = rowIndex - start;

    start += rows.length;

    const row = rows[index];

    if (!row) {
      return page;
    }

    const next = [...rows];
    next[index] = { ...row, [columnName]: value };

    // the pinned count of the first page goes along
    const patched: TableRowsPage = [...page];
    patched[0] = next;

    return patched;
  });

  return { ...data, pages };
}

export const testables = { patchRow, pinRow, loadedRows };
