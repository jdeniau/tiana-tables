import {
  InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import invariant from 'tiny-invariant';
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
  const inserted = data?.pages[0]?.inserted ?? [];
  const rows = shownRows(data?.pages ?? [], page.primaryKeys);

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
    // a cell is written by its row's key: a table without one has no cell written
    invariant(page.primaryKeys.length > 0, 'A written row has a key');

    const written = rows.at(rowIndex);

    // a row the pages no longer hold has nothing to patch
    if (written) {
      const rowId = rowIdOf(written, rowIndex, page.primaryKeys);

      queryClient.setQueryData(
        rowsQuery.queryKey,
        (previous) =>
          previous &&
          patchRow(previous, rowId, page.primaryKeys, columnName, value)
      );
    }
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
    result: error || !data ? null : rows,
    pinnedCount: error ? 0 : inserted.length,
    fields:
      lastPage?.fields.map((field): ResultField => ({
        ...field,
        origin: {
          database: page.database,
          table: page.tableName,
          column: field.name,
        },
      })) ?? null,
    error,
    loading: isPending || isPlaceholderData,
    loadingMore: isFetchingNextPage,
    loadMore: () => void fetchNextPage(),
    updateValue,
    deleteRows,
    insertRow,
  };
}

/** the pages with the row added to those inserted from the grid, which a fetch drops */
function pinRow(
  data: InfiniteData<TableRowsPage>,
  row: ResultRow
): InfiniteData<TableRowsPage> {
  const [first, ...others] = data.pages;

  if (!first) {
    return data;
  }

  return {
    ...data,
    pages: [
      { ...first, inserted: [row, ...(first.inserted ?? [])] },
      ...others,
    ],
  };
}

/** the rows inserted from the grid, then those of the pages, each row once */
function shownRows(
  pages: ReadonlyArray<TableRowsPage>,
  primaryKeys: ReadonlyArray<string>
): Array<ResultRow> {
  const inserted = pages[0]?.inserted ?? [];
  const seen = new Set<string>();

  // a page loaded after an insertion can hold the inserted row,
  // or, pushed down by it, the last row of the page before
  return [...inserted, ...pages.flatMap(({ rows }) => rows)].filter(
    (row, index) => {
      const id = rowIdOf(row, index, primaryKeys);
      const isNew = !seen.has(id);

      seen.add(id);

      return isNew;
    }
  );
}

/** the pages with the value written into the row of that id, wherever it shows */
function patchRow(
  data: InfiniteData<TableRowsPage>,
  rowId: string,
  primaryKeys: ReadonlyArray<string>,
  columnName: string,
  value: unknown
): InfiniteData<TableRowsPage> {
  const isWritten = (row: ResultRow) => rowIdOf(row, 0, primaryKeys) === rowId;
  const patch = (rows: Array<ResultRow>) =>
    rows.map((row) => (isWritten(row) ? { ...row, [columnName]: value } : row));

  const pages = data.pages.map((page): TableRowsPage => {
    if (!page.rows.some(isWritten) && !page.inserted?.some(isWritten)) {
      return page;
    }

    return {
      ...page,
      rows: patch(page.rows),
      inserted: page.inserted && patch(page.inserted),
    };
  });

  return { ...data, pages };
}

export const testables = { patchRow, shownRows };
