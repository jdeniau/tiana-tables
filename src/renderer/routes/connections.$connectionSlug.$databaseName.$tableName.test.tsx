/**
 * @vitest-environment happy-dom
 */
import { InfiniteQueryObserver } from '@tanstack/react-query';
import { createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_LOCALE } from '../../configuration/locale';
import { DEFAULT_THEME } from '../../configuration/themes';
import { Configuration, TableSorting } from '../../configuration/type';
import { getDialect } from '../../sql/dialect';
import { DatabaseEngine } from '../../sql/engine';
import { tableRowsQuery } from '../component/TableLayout/tableRowsQuery';
import { createQueryClient } from '../queryClient';
import { queryKeys } from '../queryKeys';
import {
  loader,
  shouldRevalidate,
} from './connections.$connectionSlug.$databaseName.$tableName';

const params = {
  connectionSlug: 'connectionSlug',
  databaseName: 'databaseName',
  tableName: 'tableName',
};

function setStoredFilter(currentFilter: string, sorting?: TableSorting): void {
  const config: Configuration = {
    version: 1,
    theme: DEFAULT_THEME.name,
    locale: DEFAULT_LOCALE,
    connections: {
      connectionSlug: {
        name: 'connectionSlug',
        engine: DatabaseEngine.MySQL,
        slug: 'connectionSlug',
        host: 'localhost',
        port: 3306,
        user: 'root',
        password: '',
        appState: {
          activeDatabase: 'databaseName',
          configByDatabase: {
            databaseName: {
              activeTable: 'tableName',
              tables: { tableName: { currentFilter, sorting } },
            },
          },
        },
      },
    },
  };

  // @ts-expect-error don't care about the whole object here
  window.config = {
    getConfiguration: () => Promise.resolve(config),
    setActiveTable: vi.fn(),
    setTableFilter: vi.fn(() => Promise.resolve([])),
    setTableSorting: vi.fn(),
  };
}

/** the rows of the table unfiltered, as the page reads them */
function shownRowsQuery() {
  return tableRowsQuery(getDialect(DatabaseEngine.MySQL), 'connectionSlug', {
    database: 'databaseName',
    tableName: 'tableName',
    primaryKeys: ['id'],
    where: '',
    sorting: [],
  });
}

function loadWith(url: string, queryClient = createQueryClient()) {
  return loader(queryClient)({ params, request: new Request(url) });
}

describe('loader', () => {
  beforeEach(() => {
    window.sql = {
      connectionNameChanged: vi.fn(),
      getPrimaryKeyColumns: vi.fn(() => Promise.resolve(['id'])),
      executeQuery: vi.fn(() => Promise.resolve([[], []])),
    } as unknown as typeof window.sql;
  });

  afterEach(() => {
    // @ts-expect-error reset data here, will be re-set in `beforeEach`
    window.sql = undefined;
    // @ts-expect-error reset data here, will be re-set in the test if needed
    window.config = undefined;
  });

  test('filters on the clause of the `where` param', async () => {
    setStoredFilter('');

    const { whereFilter } = await loadWith('http://localhost?where=id+%3D+1');

    expect(whereFilter).toBe('id = 1');
  });

  test('a `where` param of blank is no filter, and is not stored as one', async () => {
    setStoredFilter('');

    const { whereFilter } = await loadWith('http://localhost?where=+%0A+');

    expect(whereFilter).toBe('');
    expect(window.config.setTableFilter).toHaveBeenCalledWith(
      'connectionSlug',
      'databaseName',
      'tableName',
      ''
    );
  });

  test('a stored filter of blank does not come back as one', async () => {
    setStoredFilter('  ');

    const { whereFilter } = await loadWith('http://localhost');

    expect(whereFilter).toBe('');
  });

  test('keeps the lines of a filter, and drops what surrounds them', async () => {
    setStoredFilter('');

    const { whereFilter } = await loadWith(
      `http://localhost?where=${encodeURIComponent('\n a = 1\n  AND b = 2\n')}`
    );

    expect(whereFilter).toBe('a = 1\n  AND b = 2');
  });

  test('sorts on the `order` params, in their order, and stores it', async () => {
    setStoredFilter('', [{ id: 'name', desc: false }]);

    const { sorting } = await loadWith(
      'http://localhost?where=&order[parent_id]=DESC&order[name]=ASC'
    );

    expect(sorting).toEqual([
      { id: 'parent_id', desc: true },
      { id: 'name', desc: false },
    ]);
    expect(window.config.setTableSorting).toHaveBeenCalledWith(
      'connectionSlug',
      'databaseName',
      'tableName',
      [
        { id: 'parent_id', desc: true },
        { id: 'name', desc: false },
      ]
    );
  });

  test('a URL without an order keeps the stored one', async () => {
    setStoredFilter('', [{ id: 'name', desc: true }]);

    const { sorting } = await loadWith('http://localhost?where=id+%3D+1');

    expect(sorting).toEqual([{ id: 'name', desc: true }]);
  });

  test('starts the first page of the rows, without waiting for it', async () => {
    setStoredFilter('id > 1');
    vi.mocked(window.sql.executeQuery).mockReturnValue(new Promise(() => {}));

    await loadWith('http://localhost');

    expect(window.sql.executeQuery).toHaveBeenCalledExactlyOnceWith(
      'SELECT * FROM `databaseName`.`tableName` WHERE id > 1 ORDER BY `id` LIMIT 100 OFFSET 0;'
    );
  });

  test('asks nothing for rows already in the cache: the page fetches them again behind', async () => {
    setStoredFilter('');
    const queryClient = createQueryClient();

    await loadWith('http://localhost', queryClient);
    await loadWith('http://localhost', queryClient);

    expect(window.sql.executeQuery).toHaveBeenCalledTimes(1);
  });

  test('asks the first page again when the page shows these rows already: the filter applied again', async () => {
    setStoredFilter('');
    const queryClient = createQueryClient();

    await loadWith('http://localhost?where=', queryClient);
    // the page reads the rows, and loaded a second page
    const page = new InfiniteQueryObserver(queryClient, shownRowsQuery());
    const unsubscribe = page.subscribe(() => {});
    await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await page.fetchNextPage();
    expect(page.getCurrentResult().data?.pages).toHaveLength(2);
    vi.mocked(window.sql.executeQuery).mockClear();

    await loadWith('http://localhost?where=', queryClient);
    await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(window.sql.executeQuery).toHaveBeenCalledExactlyOnceWith(
      'SELECT * FROM `databaseName`.`tableName` ORDER BY `id` LIMIT 100 OFFSET 0;'
    );
    unsubscribe();
  });

  test('marks the labels and counts of the database stale when the page shows these rows already', async () => {
    setStoredFilter('');
    const queryClient = createQueryClient();
    const labelsKey = [
      ...queryKeys.databaseForeignKeyLabels('connectionSlug', 'databaseName'),
      'otherTable',
    ];
    const countsKey = [
      ...queryKeys.databaseReferencingCounts('connectionSlug', 'databaseName'),
      'otherTable',
    ];
    queryClient.setQueryData(labelsKey, {});
    queryClient.setQueryData(countsKey, 0);

    await loadWith('http://localhost?where=', queryClient);
    const page = new InfiniteQueryObserver(queryClient, shownRowsQuery());
    const unsubscribe = page.subscribe(() => {});

    await loadWith('http://localhost?where=', queryClient);

    expect(queryClient.getQueryState(labelsKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(countsKey)?.isInvalidated).toBe(true);
    unsubscribe();
  });

  test('keeps the labels and counts of a table the page does not show', async () => {
    setStoredFilter('');
    const queryClient = createQueryClient();
    const labelsKey = [
      ...queryKeys.databaseForeignKeyLabels('connectionSlug', 'databaseName'),
      'otherTable',
    ];
    queryClient.setQueryData(labelsKey, {});

    await loadWith('http://localhost?where=', queryClient);
    await loadWith('http://localhost?where=', queryClient);

    expect(queryClient.getQueryState(labelsKey)?.isInvalidated).toBe(false);
  });

  test('an empty `order` param is a sort removed, and is stored as one', async () => {
    setStoredFilter('', [{ id: 'name', desc: true }]);

    const { sorting } = await loadWith('http://localhost?where=&order=');

    expect(sorting).toEqual([]);
    expect(window.config.setTableSorting).toHaveBeenCalledWith(
      'connectionSlug',
      'databaseName',
      'tableName',
      []
    );
  });
});

describe('shouldRevalidate', () => {
  const table = new URL('http://localhost/connections/c/d/tableName');
  const filtered = new URL(
    'http://localhost/connections/c/d/tableName?where=id+%3C+4'
  );

  test('loads the rows the filter form asks for', () => {
    expect(
      shouldRevalidate({
        currentUrl: table,
        currentParams: params,
        nextUrl: filtered,
        nextParams: params,
        formMethod: 'get',
        defaultShouldRevalidate: true,
      })
    ).toBe(true);
  });

  test('keeps the rows loaded after a column dropped', () => {
    expect(
      shouldRevalidate({
        currentUrl: table,
        currentParams: params,
        nextUrl: table,
        nextParams: params,
        formMethod: 'post',
        json: { intent: 'moveColumns', changes: { slug: 'titre' } },
        defaultShouldRevalidate: true,
      })
    ).toBe(false);
  });

  test('loads anew after any other write', () => {
    expect(
      shouldRevalidate({
        currentUrl: table,
        currentParams: params,
        nextUrl: table,
        nextParams: params,
        formMethod: 'post',
        json: { intent: 'deleteRows', rows: [1] },
        defaultShouldRevalidate: true,
      })
    ).toBe(true);
  });

  // the action answers first: it waits for no server, where the loader waits behind the query running
  test.each(['/tables/article?where=id', '/tables/author'])(
    'a column dropped while %s loads does not keep the page left',
    async (url) => {
      const tableLoader = vi.fn(({ request }: { request: Request }) => {
        const { pathname, search } = new URL(request.url);

        return Promise.resolve(`${pathname}${search}`);
      });
      const router = createMemoryRouter(
        [
          {
            id: 'table',
            path: '/tables/:tableName',
            loader: tableLoader,
            action: () => null,
            shouldRevalidate,
          },
        ],
        { initialEntries: ['/tables/article'] }
      );
      await vi.waitFor(() =>
        expect(router.state.loaderData.table).toBe('/tables/article')
      );

      tableLoader.mockReturnValueOnce(new Promise(() => {}));
      void router.navigate(url);
      await vi.waitFor(() => expect(tableLoader).toHaveBeenCalledTimes(2));
      void router.fetch('drop', 'table', '/tables/article', {
        formMethod: 'post',
        formEncType: 'application/json',
        body: { intent: 'moveColumns', changes: { slug: 'titre' } },
      });
      await vi.waitFor(() =>
        expect(router.state.navigation.state).toBe('idle')
      );

      const { pathname, search } = router.state.location;
      expect(`${pathname}${search}`).toBe(url);
      expect(router.state.loaderData.table).toBe(url);
    }
  );
});
