/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { QueryClientProvider, notifyManager } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { mysqlDialect } from '../../../sql/dialect/mysql';
import { FieldKind } from '../../../sql/resultField';
import { createQueryClient } from '../../queryClient';
import { queryKeys } from '../../queryKeys';
import type { TableRowsPage } from './tableRowsQuery';
import { testables, useTableRows } from './useTableRows';

vi.mock('../../hooks/useDialect', () => ({ useDialect: () => mysqlDialect }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// a `setTimeout` by default: an answer would arrive after `act` returned
notifyManager.setScheduler(queueMicrotask);

const { patchRow } = testables;

const FIELDS = [{ name: 'id', kind: FieldKind.Number, table: null }];

describe('patchRow', () => {
  test('counts the row across the pages loaded, and leaves the other pages as they were', () => {
    const firstPage: TableRowsPage = [[{ id: 1 }, { id: 2 }], FIELDS];
    const secondPage: TableRowsPage = [[{ id: 3 }, { id: 4 }], FIELDS];
    const data = {
      pages: [firstPage, secondPage],
      pageParams: [0, 2],
    };

    const patched = patchRow(data, 3, 'id', 40);

    expect(patched.pages.map(([rows]) => rows)).toEqual([
      [{ id: 1 }, { id: 2 }],
      [{ id: 3 }, { id: 40 }],
    ]);
    expect(patched.pages[0]).toBe(firstPage);
    expect(patched.pageParams).toEqual([0, 2]);
  });
});

describe('the counts of the rows pointing at a row, after a write', () => {
  const countKey = (table: string) =>
    queryKeys.referencingCount('dev', {
      database: 'tiana_dev',
      table,
      key: [{ column: 'auteur_id', value: 4 }],
    });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  /** the hook on the page of `article`, with a count read from `article` and one from `media` */
  async function articlePage() {
    const queryClient = createQueryClient();

    queryClient.setQueryData(countKey('article'), 4);
    queryClient.setQueryData(countKey('media'), 0);

    window.sql = {
      executeQuery: vi.fn().mockResolvedValue([[], []]),
      deleteRows: vi.fn().mockResolvedValue(1),
    } as unknown as typeof window.sql;

    let rows: ReturnType<typeof useTableRows> | undefined;

    function Probe() {
      rows = useTableRows('dev', {
        database: 'tiana_dev',
        tableName: 'article',
        primaryKeys: ['id'],
        sorting: [],
      });

      return null;
    }

    await act(async () => {
      createRoot(
        document.body.appendChild(document.createElement('div'))
      ).render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>
      );
    });

    const isInvalidated = (table: string) =>
      queryClient.getQueryState(countKey(table))?.isInvalidated;

    return { rows: () => rows!, isInvalidated };
  }

  test('a cell written asks again the counts read from its table only', async () => {
    const { rows, isInvalidated } = await articlePage();

    await act(async () => rows().updateValue(0, 'auteur_id', 9));

    expect(isInvalidated('article')).toBe(true);
    expect(isInvalidated('media')).toBe(false);
  });

  // an ON DELETE CASCADE can reach any table of the database
  test('a deletion asks again every count of the database', async () => {
    const { rows, isInvalidated } = await articlePage();

    await act(async () => rows().deleteRows([[{ column: 'id', value: 1 }]]));

    expect(isInvalidated('article')).toBe(true);
    expect(isInvalidated('media')).toBe(true);
  });
});

describe('a row inserted from the grid', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  /** the hook on `article`, whose first page holds 1 and 2, the next 9 and 3 */
  async function articlePage(inserted: { id: number } | null) {
    const executeQuery = vi
      .fn()
      .mockResolvedValueOnce([[{ id: 1 }, { id: 2 }], FIELDS])
      .mockResolvedValue([[{ id: 9 }, { id: 3 }], FIELDS]);

    window.sql = {
      executeQuery,
      insertRow: vi.fn().mockResolvedValue({ fields: FIELDS, row: inserted }),
    } as unknown as typeof window.sql;

    let rows: ReturnType<typeof useTableRows> | undefined;

    function Probe() {
      rows = useTableRows('dev', {
        database: 'tiana_dev',
        tableName: 'article',
        primaryKeys: ['id'],
        sorting: [],
      });

      return null;
    }

    await act(async () => {
      createRoot(
        document.body.appendChild(document.createElement('div'))
      ).render(
        <QueryClientProvider client={createQueryClient()}>
          <Probe />
        </QueryClientProvider>
      );
    });

    return { rows: () => rows!, executeQuery };
  }

  test('leads the rows, and resolves with its id', async () => {
    const { rows } = await articlePage({ id: 9 });

    let rowId: string | null = null;
    await act(async () => {
      rowId = await rows().insertRow([{ column: 'titre', value: 'x' }]);
    });

    expect(rowId).toBe('9');
    expect(rows().result).toEqual([{ id: 9 }, { id: 1 }, { id: 2 }]);
    expect(rows().pinnedCount).toBe(1);

    // written, it stays pinned
    await act(async () => rows().updateValue(0, 'titre', 'y'));

    expect(rows().result?.[0]).toEqual({ id: 9, titre: 'y' });
    expect(rows().pinnedCount).toBe(1);
  });

  test('is shown once when a page loaded since holds it again, and a write still reaches the row it aims at', async () => {
    const { rows } = await articlePage({ id: 9 });

    await act(async () => {
      await rows().insertRow([]);
    });
    await act(async () => rows().loadMore());

    expect(rows().result).toEqual([{ id: 9 }, { id: 1 }, { id: 2 }, { id: 3 }]);

    await act(async () => rows().updateValue(3, 'id', 30));

    expect(rows().result).toEqual([
      { id: 9 },
      { id: 1 },
      { id: 2 },
      { id: 30 },
    ]);
  });

  test('is fetched with the pages again when the server answers no row', async () => {
    const { rows, executeQuery } = await articlePage(null);

    let rowId: string | null = '';
    await act(async () => {
      rowId = await rows().insertRow([]);
    });

    expect(rowId).toBeNull();
    expect(rows().pinnedCount).toBe(0);
    expect(executeQuery).toHaveBeenCalledTimes(2);
  });
});
