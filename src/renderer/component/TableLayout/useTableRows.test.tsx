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
