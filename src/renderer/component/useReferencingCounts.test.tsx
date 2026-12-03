/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
} from '@tanstack/react-query';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ConnectionContext } from '../../contexts/ConnectionContext';
import type { CountRowsRequest } from '../../sql/countRows';
import { createQueryClient } from '../queryClient';
import { queryKeys } from '../queryKeys';
import {
  type ReferencingCount,
  useReferencingCounts,
} from './useReferencingCounts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// a `setTimeout` by default: an answer would arrive after `act` returned
notifyManager.setScheduler(queueMicrotask);

const request = (table: string, column: string): CountRowsRequest => ({
  database: 'tiana_dev',
  table,
  key: [{ column, value: 4 }],
});

const ARTICLE = request('article', 'auteur_id');
const COMMENTAIRE = request('commentaire', 'modere_par');

describe('useReferencingCounts', () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = '';
  });

  async function render(
    queryClient: QueryClient,
    enabled: boolean,
    countRows: (request: CountRowsRequest) => Promise<number>
  ) {
    window.sql = {
      countRows: vi.fn(countRows),
    } as unknown as typeof window.sql;

    let counts: Array<ReferencingCount> = [];

    function Probe() {
      counts = useReferencingCounts([ARTICLE, COMMENTAIRE], enabled);

      return null;
    }

    root = createRoot(document.body.appendChild(document.createElement('div')));

    await act(async () => {
      root!.render(
        <QueryClientProvider client={queryClient}>
          <ConnectionContext
            value={{
              currentConnectionSlug: 'dev',
              connectionSlugList: ['dev'],
              addConnectionToList: () => {},
              closeConnection: () => {},
            }}
          >
            <Probe />
          </ConnectionContext>
        </QueryClientProvider>
      );
    });

    return { counts: () => counts, countRows: vi.mocked(window.sql.countRows) };
  }

  // the arrows of the grid cross rows that never settle: only the cache answers for them
  test('asks nothing while disabled, and answers what the cache holds', async () => {
    const queryClient = createQueryClient();

    queryClient.setQueryData(queryKeys.referencingCount('dev', ARTICLE), 4);

    const { counts, countRows } = await render(queryClient, false, () =>
      Promise.resolve(1)
    );

    expect(countRows).not.toHaveBeenCalled();
    expect(counts()).toEqual([
      { count: 4, error: null },
      { count: undefined, error: null },
    ]);
  });

  test('answers a recent count without asking it again', async () => {
    const queryClient = createQueryClient();

    queryClient.setQueryData(queryKeys.referencingCount('dev', ARTICLE), 4);

    const { counts, countRows } = await render(queryClient, true, () =>
      Promise.resolve(7)
    );

    expect(countRows.mock.calls).toEqual([[COMMENTAIRE]]);
    expect(counts()).toEqual([
      { count: 4, error: null },
      { count: 7, error: null },
    ]);
  });

  test('hides a count older than 30 s while it is asked again', async () => {
    const queryClient = createQueryClient();
    const answer = Promise.withResolvers<number>();

    queryClient.setQueryData(queryKeys.referencingCount('dev', ARTICLE), 4, {
      updatedAt: Date.now() - 31_000,
    });

    const { counts } = await render(queryClient, true, ({ table }) =>
      table === 'article' ? answer.promise : Promise.resolve(7)
    );

    expect(counts()[0]).toEqual({ count: undefined, error: null });

    await act(async () => answer.resolve(5));

    expect(counts()[0]).toEqual({ count: 5, error: null });
  });

  test('asks each count once enabled, and answers them in their order', async () => {
    const { counts, countRows } = await render(
      createQueryClient(),
      true,
      ({ table }) => Promise.resolve(table === 'article' ? 4 : 7)
    );

    expect(countRows.mock.calls).toEqual([[ARTICLE], [COMMENTAIRE]]);
    expect(counts()).toEqual([
      { count: 4, error: null },
      { count: 7, error: null },
    ]);
  });

  test('answers the error of a count the server refused', async () => {
    const refused = {
      name: 'Error',
      message: "Table 'tiana_dev.commentaire' doesn't exist",
    };

    const { counts } = await render(createQueryClient(), true, ({ table }) =>
      table === 'article' ? Promise.resolve(4) : Promise.reject(refused)
    );

    expect(counts()).toEqual([
      { count: 4, error: null },
      { count: undefined, error: refused },
    ]);
  });
});
