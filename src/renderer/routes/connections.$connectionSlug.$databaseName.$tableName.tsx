import { QueryClient, QueryKey, noop } from '@tanstack/react-query';
import {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  Params,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
} from 'react-router';
import { useFetcher } from 'react-router-dom';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import {
  getDatabaseAppState,
  getDisplayAfterByTable,
} from '../../configuration/appState';
import type {
  DisplayAfterByColumn,
  DisplayAfterChanges,
} from '../../configuration/columnOrder';
import type { ColumnWidthByColumn } from '../../configuration/type';
import TableLayout from '../component/TableLayout';
import { tableRowsQuery } from '../component/TableLayout/tableRowsQuery';
import { readOrderParams } from '../component/TableLayout/tableSearch';
import { loadDialect } from '../hooks/useDialect';
import { queryKeys } from '../queryKeys';

interface RouteParams extends LoaderFunctionArgs {
  params: Params<'connectionSlug' | 'databaseName' | 'tableName'>;
}

export const loader =
  (queryClient: QueryClient) =>
  async ({ params, request }: RouteParams) => {
    const { connectionSlug, databaseName, tableName } = params;

    invariant(connectionSlug, 'Connection slug is required');
    invariant(databaseName, 'Database name is required');
    invariant(tableName, 'Table name is required');

    const dialect = await loadDialect(connectionSlug);

    window.sql.connectionNameChanged(connectionSlug, databaseName);

    const primaryKeys = await window.sql.getPrimaryKeyColumns(
      databaseName,
      tableName
    );

    window.config.setActiveTable(connectionSlug, databaseName, tableName);

    const configuration = await window.config.getConfiguration();

    const tables =
      getDatabaseAppState(configuration, connectionSlug, databaseName)
        ?.tables ?? {};
    const tableConfig = tables[tableName];

    const storedFilter = tableConfig?.currentFilter || '';
    const columnWidthByColumn: ColumnWidthByColumn =
      tableConfig?.columnWidthByColumn ?? {};
    // read here: the configuration's context does not see the order the structure page writes
    const displayAfterByTable = getDisplayAfterByTable(
      configuration,
      connectionSlug,
      databaseName
    );

    const searchParams = new URL(request.url).searchParams;

    // An empty `where` param is a filter the user just cleared, not an absent
    // one: only fall back to the stored filter when the param is not there.
    const whereParam = searchParams.get('where');

    // A filter is its clause, and a clause of blank is no filter: left as it
    // came it would go out as `WHERE   LIMIT 100`, be stored, and fail again at
    // every opening of the table. This is the one door filters come through —
    // the form, the grid's context menu and the history all post `?where`.
    const where = (whereParam ?? storedFilter).trim();

    // the write answers the history it just pushed the filter into, so the page
    // and the file never hold two versions of it
    const filterHistory = await window.config.setTableFilter(
      connectionSlug,
      databaseName,
      tableName,
      where
    );

    // the order the headers write, kept like the filter: `order=` is a sort removed
    const sorting = readOrderParams(searchParams) ?? tableConfig?.sorting ?? [];

    window.config.setTableSorting(
      connectionSlug,
      databaseName,
      tableName,
      sorting
    );

    const rowsQuery = tableRowsQuery(dialect, connectionSlug, {
      database: databaseName,
      tableName,
      primaryKeys,
      where,
      sorting,
    });

    // a page observes these rows only when it shows this filter and order already: the user applied it again
    if (isObserved(queryClient, rowsQuery.queryKey)) {
      refreshShownTable(queryClient, rowsQuery.queryKey);
    }

    // not awaited, so the page shows its skeleton meanwhile; a table already in the cache sends nothing here
    queryClient
      .infiniteQuery({ ...rowsQuery, staleTime: 'static' })
      .catch(noop);

    return {
      tableKey: `columnOrder:${connectionSlug}:${databaseName}:${tableName}`,
      tableName,
      primaryKeys,
      whereFilter: where,
      filterHistory,
      sorting,
      displayAfterByTable,
      columnWidthByColumn,
    };
  };

/** What a submission to the table route asks for */
enum TableIntent {
  MoveColumns = 'moveColumns',
}

const displayAfterChangesSchema: z.ZodType<DisplayAfterChanges> = z.record(
  z.string(),
  z.string().nullable()
);

const moveColumnsSchema = z.object({
  intent: z.literal(TableIntent.MoveColumns),
  changes: displayAfterChangesSchema,
});

/** A column dropped in the grid: the anchors it changes, answered with the table's anchors once written. */
export async function action({
  params,
  request,
}: ActionFunctionArgs): Promise<DisplayAfterByColumn> {
  const { connectionSlug, databaseName, tableName } = params;

  invariant(connectionSlug, 'Connection slug is required');
  invariant(databaseName, 'Database name is required');
  invariant(tableName, 'Table name is required');

  return window.config.setColumnsDisplayAfter(
    connectionSlug,
    databaseName,
    tableName,
    moveColumnsSchema.parse(await request.json()).changes
  );
}

/** The loader would take a column dropped for the table asked anew, and fetch its rows from the first page: the page reads the action's answer instead. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  json,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs): boolean {
  // a drop answered while another page loads ends that navigation: the page it leads to still has to load
  const staysOnPage = currentUrl.href === nextUrl.href;

  // any other submission, the filter's GET form among them, loads anew
  return (
    !(staysOnPage && moveColumnsSchema.safeParse(json).success) &&
    defaultShouldRevalidate
  );
}

function isObserved(queryClient: QueryClient, queryKey: QueryKey): boolean {
  return (
    queryClient.getQueryCache().find({ queryKey, exact: true })?.isActive() ??
    false
  );
}

/** asks again the rows of the table shown, from their first page, and the labels and counts its grid shows */
function refreshShownTable(
  queryClient: QueryClient,
  rowsKey: ReturnType<typeof queryKeys.tableRows>
): void {
  const [connectionSlug, databaseName] = rowsKey;

  // read from the tables the grid's keys point at, or that point at it: any table of the database
  void queryClient.invalidateQueries({
    queryKey: queryKeys.databaseForeignKeyLabels(connectionSlug, databaseName),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.databaseReferencingCounts(connectionSlug, databaseName),
  });
  // a refetch would ask every page loaded again
  void queryClient.resetQueries({ queryKey: rowsKey, exact: true });
}

export default function TableNamePage() {
  const {
    tableKey,
    tableName,
    primaryKeys,
    whereFilter,
    filterHistory,
    sorting,
    displayAfterByTable,
    columnWidthByColumn,
  } = useLoaderData() as Awaited<ReturnType<ReturnType<typeof loader>>>;
  // one per table: the key changes with it, and the answer for the table left goes with its fetcher
  const fetcher = useFetcher<DisplayAfterByColumn>({ key: tableKey });

  return (
    <TableLayout
      key={whereFilter}
      primaryKeys={primaryKeys}
      where={whereFilter}
      filterHistory={filterHistory}
      sorting={sorting}
      displayAfterByTable={
        fetcher.data
          ? { ...displayAfterByTable, [tableName]: fetcher.data }
          : displayAfterByTable
      }
      onColumnsMoved={(changes) =>
        fetcher.submit(
          { intent: TableIntent.MoveColumns, changes },
          {
            method: 'post',
            encType: 'application/json',
          }
        )
      }
      columnWidths={columnWidthByColumn}
    />
  );
}
