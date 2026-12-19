/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import {
  type ActionFunction,
  RouterProvider,
  createMemoryRouter,
} from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_THEME } from '../../configuration/themes';
import { ForeignKeysContextProvider } from '../../contexts/ForeignKeysContext';
import { NotEditableReason } from '../../sql/columnEditing';
import { type ForeignKey, RelationKind } from '../../sql/dialect/metadata';
import { DatabaseEngine } from '../../sql/engine';
import type { QueryHistoryContent } from '../../sql/history/recordedStatement';
import { FieldKind } from '../../sql/resultField';
import { tableField } from '../../sql/resultField.testing';
import { RunMode } from '../../sql/runMode';
import type { SqlError } from '../../sql/sqlError';
import type { ResultRow } from '../../sql/types';
import type { CellDetail } from '../component/CellDetailModal';
import { createQueryClient } from '../queryClient';
import { queryKeys } from '../queryKeys';
import SqlPage, { action, loader } from './sql.$connectionSlug';

// the page alone: Monaco, the result grid and the contexts they read stay out
vi.mock('../component/MonacoEditor/RawSqlEditor', () => ({
  RawSqlEditor: ({ defaultValue }: { defaultValue?: string }) => (
    <output>{defaultValue}</output>
  ),
}));
/** what the page hands its result panel */
const resultPanel = vi.hoisted(() => ({
  onValueUpdated: undefined as
    | undefined
    | ((statement: number, detail: CellDetail, value: unknown) => void),
  onRerun: undefined as undefined | ((statement: string) => void),
}));
vi.mock('../component/Query/RawSqlResult/RowDataPacketResult', () => ({
  default: (props: typeof resultPanel) => {
    Object.assign(resultPanel, props);

    return null;
  },
}));
vi.mock('../hooks/usePanelSize', () => ({
  usePanelSize: () => ({ panelProps: {}, onResizeEnd: () => {} }),
}));
vi.mock('../hooks/useDialect', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useDialect')>()),
  useDialect: () => ({ engine: DatabaseEngine.MySQL }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function runAction(
  databaseName: string,
  raw: string,
  {
    mode = RunMode.Current,
    caretOffset = 0,
    statement,
    queryClient = createQueryClient(),
  }: {
    mode?: RunMode;
    caretOffset?: number;
    /** the statement run again from its result, by its identity */
    statement?: string;
    queryClient?: ReturnType<typeof createQueryClient>;
  } = {}
) {
  return action(queryClient)({
    params: { connectionSlug: 'connectionSlug', databaseName },
    request: new Request('http://localhost', {
      method: 'POST',
      // urlencoded, as the page's fetcher sends it: multipart turns each `\n` into `\r\n`, moving the caret
      body: new URLSearchParams({
        raw,
        mode,
        caretOffset: String(caretOffset),
        ...(statement === undefined ? {} : { statement }),
      }),
    }),
    context: {},
  });
}

/** the queries sent, the leading `USE` left out */
function sentQueries(): Array<unknown> {
  return vi
    .mocked(window.sql.executeQuery)
    .mock.calls.slice(1)
    .map(([query]) => query);
}

/** a refused statement as the preload throws it: decoded flat */
function sqlError(message: string): SqlError {
  return {
    name: 'Error',
    message,
    kind: 'sql',
    code: 'ER_NO_SUCH_TABLE',
    errno: 1146,
    sqlState: '42S02',
  };
}

describe('loader', () => {
  afterEach(() => {
    // @ts-expect-error reset data here
    window.config = undefined;
  });

  test('reads the column order of the tables of its database alone', async () => {
    window.config = {
      // @ts-expect-error only the app state is read here
      getConfiguration: vi.fn(() =>
        Promise.resolve({
          connections: {
            connectionSlug: {
              appState: {
                configByDatabase: {
                  shop: {
                    tables: {
                      article: { displayAfterByColumn: { titre: 'id' } },
                      auteur: {},
                    },
                  },
                  other: {
                    tables: { tag: { displayAfterByColumn: { nom: 'id' } } },
                  },
                },
              },
            },
          },
        })
      ),
    };

    await expect(
      loader({
        params: { connectionSlug: 'connectionSlug', databaseName: 'shop' },
        request: new Request('http://localhost'),
        context: {},
      })
    ).resolves.toEqual({
      displayAfterByTable: { article: { titre: 'id' }, auteur: {} },
    });
  });
});

describe('action', () => {
  beforeEach(() => {
    window.sql = {
      // @ts-expect-error return is OK here, the type is too complex for now
      executeQuery: vi.fn(() => Promise.resolve([[], []])),
      getPrimaryKeyColumns: vi.fn(() => Promise.resolve(['id'])),
      listTables: vi.fn(() =>
        Promise.resolve([{ name: 'article', kind: RelationKind.Table }])
      ),
    };

    window.queryHistory = {
      record: vi.fn(() => Promise.resolve(1)),
      load: vi.fn(),
      clear: vi.fn(),
    };

    // the action reads the engine of the connection to know how to spell `USE`
    window.config = {
      // @ts-expect-error only the connections are read here
      getConfiguration: vi.fn(() =>
        Promise.resolve({
          connections: {
            connectionSlug: { engine: DatabaseEngine.MySQL },
          },
        })
      ),
    };
  });

  afterEach(() => {
    // @ts-expect-error reset data here, will be re-set in `beforeEach`
    window.sql = undefined;
    // @ts-expect-error same
    window.config = undefined;
    // @ts-expect-error same
    window.queryHistory = undefined;
  });

  test('escapes the database name of the USE it sends first', async () => {
    await runAction('some-database', 'SELECT 1');

    // `USE some-database` is a syntax error: the panel used to be unusable on
    // any database whose name holds a dash
    expect(window.sql.executeQuery).toHaveBeenNthCalledWith(
      1,
      'USE `some-database`;'
    );
  });

  test('sends no USE on an engine that has none', async () => {
    vi.mocked(window.config.getConfiguration).mockResolvedValue({
      // @ts-expect-error only the connections are read here
      connections: { connectionSlug: { engine: DatabaseEngine.SQLite } },
    });

    await runAction('main', 'SELECT 1');

    expect(vi.mocked(window.sql.executeQuery).mock.calls).toEqual([
      ['SELECT 1', true],
    ]);
  });

  test('sends the query the user wrote as written', async () => {
    await runAction('shop', "SELECT * FROM orders WHERE label = 'a:b'");

    expect(window.sql.executeQuery).toHaveBeenNthCalledWith(
      2,
      "SELECT * FROM orders WHERE label = 'a:b'",
      true
    );
  });

  test('sends only the statement the caret sits in', async () => {
    const raw = 'SELECT 1;\nSELECT 2;\nSELECT 3;';

    await runAction('shop', raw, { caretOffset: raw.indexOf('2') });

    expect(sentQueries()).toEqual(['SELECT 2;']);
  });

  test('sends every statement, in order, when asked to run them all', async () => {
    await runAction('shop', 'SELECT 1;\nSELECT 2;\nSELECT 3', {
      mode: RunMode.All,
    });

    expect(sentQueries()).toEqual(['SELECT 1;', 'SELECT 2;', 'SELECT 3']);
  });

  test('stops at the first statement that fails', async () => {
    const error = sqlError('Table `nope` does not exist');

    vi.mocked(window.sql.executeQuery).mockImplementation((query) =>
      query.includes('2') ? Promise.reject(error) : Promise.resolve([[], []])
    );

    const { outcomes } = await runAction(
      'shop',
      'SELECT 1;\nSELECT 2;\nSELECT 3;',
      { mode: RunMode.All }
    );

    expect(sentQueries()).toEqual(['SELECT 1;', 'SELECT 2;']);
    expect(outcomes).toHaveLength(2);
    expect(outcomes[1]).toEqual({
      sql: 'SELECT 2;',
      error,
      statement: '0:SELECT 2',
      runId: expect.any(String),
    });
  });

  // The result panel gates the chart tab on this: a partial result set would
  // draw a chart that looks right and is not.
  test('reports whether the query limited its result set', async () => {
    await expect(runAction('shop', 'SELECT * FROM orders')).resolves.toEqual({
      outcomes: [expect.objectContaining({ hasLimit: false })],
      runId: expect.any(String),
    });

    await expect(
      runAction('shop', 'SELECT * FROM orders LIMIT 10')
    ).resolves.toEqual({
      outcomes: [expect.objectContaining({ hasLimit: true })],
      runId: expect.any(String),
    });
  });

  test('gives each table a result reads the columns its rows are written by', async () => {
    vi.mocked(window.sql.executeQuery).mockResolvedValue([
      [{ id: 1, titre: 'Le Fil' }],
      [
        tableField('shop', 'article', 'id', FieldKind.Number),
        tableField('shop', 'article', 'titre', FieldKind.String),
      ],
    ]);

    await expect(
      runAction('shop', 'SELECT id, titre FROM article')
    ).resolves.toMatchObject({
      outcomes: [
        {
          tableKeys: {
            byTable: { article: { primaryKey: ['id'] } },
            withoutTable: NotEditableReason.UnknownColumn,
            viewFields: [],
          },
        },
      ],
    });
    expect(window.sql.getPrimaryKeyColumns).toHaveBeenCalledWith(
      'shop',
      'article'
    );
    expect(window.sql.listTables).toHaveBeenCalledWith('shop');
  });

  test('runs on, its result read-only, when the server does not answer the key of a table it reads', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(window.sql.executeQuery).mockResolvedValue([
      [{ id: 1 }],
      [tableField('shop', 'article', 'id', FieldKind.Number)],
    ]);
    vi.mocked(window.sql.getPrimaryKeyColumns).mockRejectedValue(
      new Error('denied')
    );

    const run = await runAction(
      'shop',
      'SELECT id FROM article; SELECT id FROM article',
      { mode: RunMode.All }
    );

    expect(run.outcomes).toEqual([
      expect.objectContaining({
        tableKeys: expect.objectContaining({
          byTable: { article: { reason: NotEditableReason.KeysUnread } },
        }),
      }),
      expect.objectContaining({ sql: 'SELECT id FROM article' }),
    ]);
    expect(window.queryHistory.record).toHaveBeenCalledTimes(2);
    logError.mockRestore();
  });

  describe('the result of each statement', () => {
    const EDITOR =
      'SELECT * FROM article;\n\nSELECT * FROM book;\n\nSELECT * FROM category';

    /** the statements the results answer, in the order of their tabs */
    const tabsOf = ({ outcomes }: { outcomes: Array<{ statement: string }> }) =>
      outcomes.map(({ statement }) => statement);

    /** runs the statement holding `text`, as Ctrl+Enter with the caret on it */
    const runAt = (
      raw: string,
      text: string,
      queryClient: ReturnType<typeof createQueryClient>
    ) =>
      runAction('shop', raw, { caretOffset: raw.indexOf(text), queryClient });

    test("adds to the others' results, in the editor's order", async () => {
      const queryClient = createQueryClient();

      await runAt(EDITOR, 'book', queryClient);
      await runAt(EDITOR, 'article', queryClient);

      expect(tabsOf(await runAt(EDITOR, 'category', queryClient))).toEqual([
        '0:SELECT * FROM article',
        '0:SELECT * FROM book',
        '0:SELECT * FROM category',
      ]);
    });

    test('replaces only its own when run again', async () => {
      const queryClient = createQueryClient();
      const before = await runAction('shop', EDITOR, {
        mode: RunMode.All,
        queryClient,
      });

      const after = await runAt(EDITOR, 'book', queryClient);

      expect(after.outcomes[0]).toBe(before.outcomes[0]);
      expect(after.outcomes[1].runId).not.toBe(before.outcomes[1].runId);
      expect(after.outcomes[2]).toBe(before.outcomes[2]);
    });

    test('forgets the statements edited or removed since they ran', async () => {
      const queryClient = createQueryClient();
      await runAction('shop', EDITOR, { mode: RunMode.All, queryClient });
      const edited =
        'SELECT * FROM book WHERE id = 1;\n\nSELECT * FROM category';

      expect(tabsOf(await runAt(edited, 'category', queryClient))).toEqual([
        '0:SELECT * FROM category',
      ]);
      expect(tabsOf(await runAt(edited, 'book', queryClient))).toEqual([
        '0:SELECT * FROM book WHERE id = 1',
        '0:SELECT * FROM category',
      ]);
    });

    test('keeps the result of the last statement once a `;` ends it', async () => {
      const queryClient = createQueryClient();
      await runAt(EDITOR, 'category', queryClient);
      const longer = `${EDITOR};\nSELECT * FROM tag`;

      expect(tabsOf(await runAt(longer, 'tag', queryClient))).toEqual([
        '0:SELECT * FROM category',
        '0:SELECT * FROM tag',
      ]);
    });

    test('running them all forgets the results of those after a failure', async () => {
      const queryClient = createQueryClient();
      await runAction('shop', EDITOR, { mode: RunMode.All, queryClient });
      vi.mocked(window.sql.executeQuery).mockImplementation((query) =>
        query.includes('book')
          ? Promise.reject(sqlError('Table `book` does not exist'))
          : Promise.resolve([[], []])
      );

      expect(
        tabsOf(
          await runAction('shop', EDITOR, { mode: RunMode.All, queryClient })
        )
      ).toEqual(['0:SELECT * FROM article', '0:SELECT * FROM book']);
    });

    test('keeps a result for each statement of the same text', async () => {
      const queryClient = createQueryClient();
      const raw =
        'SELECT count(*) FROM article;\nDELETE FROM article WHERE id = 1;\nSELECT count(*) FROM article;';
      const before = await runAction('shop', raw, {
        mode: RunMode.All,
        queryClient,
      });

      expect(tabsOf(before)).toEqual([
        '0:SELECT count(*) FROM article',
        '0:DELETE FROM article WHERE id = 1',
        '1:SELECT count(*) FROM article',
      ]);

      const after = await runAction('shop', raw, {
        caretOffset: raw.lastIndexOf('SELECT'),
        queryClient,
      });

      expect(after.outcomes[0]).toBe(before.outcomes[0]);
      expect(after.outcomes[2].runId).not.toBe(before.outcomes[2].runId);
    });

    test('names the statement it stopped at, not one an earlier run stopped at', async () => {
      const queryClient = createQueryClient();
      vi.mocked(window.sql.executeQuery).mockImplementation((query) =>
        query.includes('book')
          ? Promise.reject(sqlError('Table `book` does not exist'))
          : Promise.resolve([[], []])
      );

      const failed = await runAction('shop', EDITOR, {
        mode: RunMode.All,
        queryClient,
      });

      expect(failed.failedStatement).toBe('0:SELECT * FROM book');

      const after = await runAt(EDITOR, 'article', queryClient);

      expect(tabsOf(after)).toEqual([
        '0:SELECT * FROM article',
        '0:SELECT * FROM book',
      ]);
      expect(after.failedStatement).toBeUndefined();
    });

    test('shows a database it cannot enter in the tab of the statement it kept from running', async () => {
      const error = sqlError('Unknown database');
      vi.mocked(window.sql.executeQuery).mockImplementation((query) =>
        query.startsWith('USE')
          ? Promise.reject(error)
          : Promise.resolve([[], []])
      );

      const { outcomes } = await runAt(EDITOR, 'book', createQueryClient());

      expect(outcomes).toEqual([
        {
          sql: 'USE `shop`;',
          error,
          statement: '0:SELECT * FROM book',
          runId: expect.any(String),
        },
      ]);
    });
  });

  describe('what a statement answered before', () => {
    const EDITOR = 'SELECT * FROM article;\n\nSELECT * FROM book';
    const ARTICLE = '0:SELECT * FROM article';

    /** answers each query with rows of its own, a query naming `nope` with an error */
    const answerInTurn = () => {
      let answers = 0;

      vi.mocked(window.sql.executeQuery).mockImplementation((query) => {
        if (query.includes('nope')) {
          return Promise.reject(sqlError('Table `nope` does not exist'));
        }

        answers += 1;

        // the page asks for rows as arrays
        return Promise.resolve([
          [[answers]] as Array<unknown> as Array<ResultRow>,
          [],
        ]);
      });
    };

    test('is kept with the outcome that replaced it, when it ran, and nothing older', async () => {
      answerInTurn();
      const queryClient = createQueryClient();

      const first = await runAction('shop', EDITOR, { queryClient });

      expect(first.outcomes[0].previous).toBeUndefined();

      await runAction('shop', EDITOR, { queryClient });
      const third = await runAction('shop', EDITOR, { queryClient });
      const { previous } = third.outcomes[0];

      // each run answers its USE first
      expect(third.outcomes[0].result?.[0]).toEqual([[6]]);
      expect(previous?.result[0]).toEqual([[4]]);
      expect(previous?.ranAt).toBeInstanceOf(Temporal.Instant);
      expect(previous).not.toHaveProperty('previous');
      expect(previous).not.toHaveProperty('runId');
    });

    test('is the last answer, past the runs that failed', async () => {
      answerInTurn();
      const queryClient = createQueryClient();

      await runAction('shop', 'SELECT * FROM nope', { queryClient });
      expect(
        (await runAction('shop', 'SELECT * FROM nope', { queryClient }))
          .outcomes[0].previous
      ).toBeUndefined();

      await runAction('shop', EDITOR, { queryClient });
      vi.mocked(window.sql.executeQuery).mockImplementation((query) =>
        query.startsWith('USE')
          ? Promise.resolve([[], []])
          : Promise.reject(sqlError('Lost connection'))
      );
      await runAction('shop', EDITOR, { queryClient });
      answerInTurn();

      const after = await runAction('shop', EDITOR, { queryClient });

      expect(after.outcomes[0].previous?.result[0]).toEqual([[4]]);
    });

    test('is not that of another statement', async () => {
      answerInTurn();
      const queryClient = createQueryClient();

      await runAction('shop', EDITOR, { queryClient });

      const book = await runAction('shop', EDITOR, {
        caretOffset: EDITOR.indexOf('book'),
        queryClient,
      });

      expect(book.outcomes.map(({ previous }) => previous)).toEqual([
        undefined,
        undefined,
      ]);
    });

    test('runs the statement named, wherever the caret is', async () => {
      const queryClient = createQueryClient();

      await runAction('shop', EDITOR, { mode: RunMode.All, queryClient });
      vi.mocked(window.sql.executeQuery).mockClear();

      const { outcomes } = await runAction('shop', EDITOR, {
        caretOffset: EDITOR.indexOf('book'),
        statement: ARTICLE,
        queryClient,
      });

      expect(sentQueries()).toEqual(['SELECT * FROM article;']);
      expect(outcomes.map(({ statement }) => statement)).toEqual([
        ARTICLE,
        '0:SELECT * FROM book',
      ]);
    });

    test('runs nothing when the statement named is no longer in the editor', async () => {
      await runAction('shop', EDITOR, { statement: '0:SELECT * FROM author' });

      expect(window.sql.executeQuery).not.toHaveBeenCalled();
    });
  });

  test('keeps what the run answered for the next visit of the page', async () => {
    const queryClient = createQueryClient();

    await runAction('shop', 'SELECT 1', { queryClient });

    expect(
      queryClient.getQueryData(['connectionSlug', 'shop', 'sqlResult'])
    ).toEqual({
      outcomes: [expect.objectContaining({ sql: 'SELECT 1' })],
      runId: expect.any(String),
    });
  });

  test('asks the labels of its database anew, those of another left as they are', async () => {
    const queryClient = createQueryClient();
    const labelsOf = (database: string) =>
      queryKeys.foreignKeyLabels('connectionSlug', {
        database,
        table: 'customers',
        keyColumn: 'id',
        labelColumn: 'name',
        keys: [1],
      });
    queryClient.setQueryData(labelsOf('shop'), { byKey: {} });
    queryClient.setQueryData(labelsOf('blog'), { byKey: {} });

    await runAction('shop', 'SELECT 1', { queryClient });

    expect(
      [labelsOf('shop'), labelsOf('blog')].map(
        (key) => queryClient.getQueryState(key)?.isInvalidated
      )
    ).toEqual([true, false]);
  });

  test('records in the history what ran, by its shape, and not what failed', async () => {
    vi.mocked(window.sql.executeQuery).mockImplementation((query) =>
      query.includes('nope')
        ? Promise.reject(sqlError('Table `nope` does not exist'))
        : Promise.resolve([[], []])
    );

    await runAction(
      'shop',
      'SELECT * FROM orders WHERE id = 3;\nSELECT * FROM nope;',
      {
        mode: RunMode.All,
      }
    );

    expect(vi.mocked(window.queryHistory.record).mock.calls).toEqual([
      [
        'connectionSlug',
        'shop',
        expect.objectContaining({
          sql: 'SELECT * FROM orders WHERE id = 3',
          shape: 'SELECT * FROM orders WHERE id = ?',
        }),
      ],
    ]);
  });

  test('refreshes what the editor learnt once the statement is recorded', async () => {
    const queryClient = createQueryClient();
    const learnt = queryKeys.queryHistory('connectionSlug', 'shop');
    const recorded = Promise.withResolvers<number>();

    queryClient.setQueryData(learnt, { runs: [], blocks: [] });
    vi.mocked(window.queryHistory.record).mockReturnValue(recorded.promise);

    const answered = runAction('shop', 'SELECT 1', { queryClient });

    await vi.waitFor(() =>
      expect(window.queryHistory.record).toHaveBeenCalled()
    );
    expect(queryClient.getQueryState(learnt)?.isInvalidated).toBe(false);

    recorded.resolve(1);
    await answered;

    expect(queryClient.getQueryState(learnt)?.isInvalidated).toBe(true);
  });

  test.each([
    { runs: 99, reloaded: true },
    { runs: 100, reloaded: true },
    { runs: 101, reloaded: false },
    { runs: 110, reloaded: false },
    { runs: 120, reloaded: true },
  ])(
    'refreshes it at each run of a young history, then one run in twenty: $reloaded at $runs runs',
    async ({ runs, reloaded }) => {
      const queryClient = createQueryClient();
      const learnt = queryKeys.queryHistory('connectionSlug', 'shop');

      queryClient.setQueryData(learnt, { runs: [], blocks: [] });
      vi.mocked(window.queryHistory.record).mockResolvedValue(runs);

      await runAction('shop', 'SELECT 1', { queryClient });

      expect(queryClient.getQueryState(learnt)?.isInvalidated).toBe(reloaded);
    }
  );

  test('adds the text that ran to the recent runs between two refreshes, the history left as it is', async () => {
    const queryClient = createQueryClient();
    const learnt = queryKeys.queryHistory('connectionSlug', 'shop');
    const recent = queryKeys.recentRuns('connectionSlug', 'shop');
    const content = { runs: ['SELECT * FROM article', 'SELECT 1'], blocks: [] };

    queryClient.setQueryData(learnt, content);
    queryClient.setQueryData(recent, ['SELECT 2', 'SELECT 1']);
    vi.mocked(window.queryHistory.record).mockResolvedValue(101);

    await runAction('shop', 'SELECT 1', { queryClient });

    expect(queryClient.getQueryData(recent)).toEqual(['SELECT 1', 'SELECT 2']);
    expect(queryClient.getQueryData(learnt)).toBe(content);
  });

  test('forgets the recent runs once the history loads again', async () => {
    const queryClient = createQueryClient();
    const recent = queryKeys.recentRuns('connectionSlug', 'shop');

    queryClient.setQueryData(queryKeys.queryHistory('connectionSlug', 'shop'), {
      runs: [],
      blocks: [],
    });
    queryClient.setQueryData(recent, ['SELECT 2']);
    vi.mocked(window.queryHistory.record).mockResolvedValue(120);

    await runAction('shop', 'SELECT 1', { queryClient });

    await vi.waitFor(() =>
      expect(queryClient.getQueryData(recent)).toEqual([])
    );
  });

  test('keeps the recent runs recorded while the history loads again', async () => {
    const queryClient = createQueryClient();
    const learnt = queryKeys.queryHistory('connectionSlug', 'shop');
    const recent = queryKeys.recentRuns('connectionSlug', 'shop');
    const load = Promise.withResolvers<QueryHistoryContent>();

    queryClient.setQueryData(learnt, { runs: [], blocks: [] });

    // the editor observes the history, which loads again once invalidated
    const unsubscribe = new QueryObserver(queryClient, {
      queryKey: learnt,
      queryFn: () => load.promise,
      staleTime: Infinity,
    }).subscribe(() => {});

    vi.mocked(window.queryHistory.record)
      .mockResolvedValueOnce(120)
      .mockResolvedValueOnce(121)
      .mockResolvedValueOnce(122);

    await runAction('shop', 'SELECT 1;\nSELECT 2;\nSELECT 3;', {
      mode: RunMode.All,
      queryClient,
    });
    load.resolve({ runs: ['SELECT 1'], blocks: [] });
    await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await new Promise((resolve) => setTimeout(resolve));

    expect(queryClient.getQueryData(recent)).toEqual(['SELECT 3', 'SELECT 2']);

    unsubscribe();
  });

  test('answers what ran even when the history cannot record it', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.mocked(window.queryHistory.record).mockRejectedValue(
      new Error('disk full')
    );

    await expect(runAction('shop', 'SELECT 1')).resolves.toEqual({
      outcomes: [expect.objectContaining({ sql: 'SELECT 1' })],
      runId: expect.any(String),
    });
    expect(logError).toHaveBeenCalled();

    logError.mockRestore();
  });

  test('sends nothing at all when the editor holds no statement', async () => {
    await expect(runAction('shop', '-- nothing to run yet\n')).resolves.toEqual(
      { outcomes: [], runId: expect.any(String) }
    );

    expect(window.sql.executeQuery).not.toHaveBeenCalled();
  });
});

describe('the page', () => {
  const LATEST: Record<string, string> = {
    'client-a': 'SELECT 1 AS client_a',
    'client-b': 'SELECT 2 AS client_b',
  };
  let latest = LATEST;

  beforeEach(() => {
    latest = { ...LATEST };
    window.sqlFileStorage = {
      loadLatest: vi.fn((slug: string) =>
        Promise.resolve(latest[slug] ?? null)
      ),
      saveLatest: vi.fn(() => Promise.resolve()),
    };
  });

  let container: HTMLElement;
  let unmount: () => void;

  afterEach(() => {
    act(() => unmount());
    container.remove();
    // @ts-expect-error reset data here, will be re-set in `beforeEach`
    window.sqlFileStorage = undefined;
  });

  /** the page of the database `shop` of `client-a` */
  async function renderPage(
    queryClient = createQueryClient(),
    foreignKeys: Array<ForeignKey> = [],
    action?: ActionFunction
  ) {
    const router = createMemoryRouter(
      [
        {
          path: '/connections/:connectionSlug/:databaseName/sql',
          Component: SqlPage,
          // a navigation that resolves later, as in the app
          loader: () => ({ displayAfterByTable: {} }),
          action,
        },
      ],
      { initialEntries: ['/connections/client-a/shop/sql'] }
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    unmount = () => root.unmount();

    await act(async () => {
      root.render(
        <ThemeProvider theme={DEFAULT_THEME}>
          <QueryClientProvider client={queryClient}>
            <ForeignKeysContextProvider
              foreignKeys={foreignKeys}
              database="shop"
            >
              <RouterProvider router={router} />
            </ForeignKeysContextProvider>
          </QueryClientProvider>
        </ThemeProvider>
      );
    });

    return router;
  }

  test('going straight from the SQL page of a connection to that of another shows the query of the other', async () => {
    const router = await renderPage();

    expect(container.querySelector('output')?.textContent).toBe(
      'SELECT 1 AS client_a'
    );

    await act(() => router.navigate('/connections/client-b/shop/sql'));

    expect(container.querySelector('output')?.textContent).toBe(
      'SELECT 2 AS client_b'
    );
  });

  test('runs again the statement a result names, wherever the caret is', async () => {
    latest['client-a'] = 'SELECT 1;\nSELECT 2';
    const submitted: Array<Record<string, FormDataEntryValue>> = [];

    await renderPage(createQueryClient(), [], async ({ request }) => {
      submitted.push(Object.fromEntries(await request.formData()));

      return null;
    });
    await act(async () => resultPanel.onRerun?.('0:SELECT 2'));

    expect(submitted).toEqual([
      {
        raw: 'SELECT 1;\nSELECT 2',
        mode: RunMode.Current,
        caretOffset: '0',
        statement: '0:SELECT 2',
      },
    ]);
  });

  test('writes the value of a cell into the run, and asks anew the labels and the rows read from its table alone', async () => {
    const queryClient = createQueryClient();
    const runKey = queryKeys.sqlResult('client-a', 'shop');
    const labelsOf = (table: string) =>
      queryKeys.foreignKeyLabels('client-a', {
        database: 'shop',
        table,
        keyColumn: 'id',
        labelColumn: 'titre',
        keys: [1],
      });
    queryClient.setQueryData(runKey, {
      outcomes: [
        {
          sql: 'SELECT id, titre FROM article',
          result: [
            [
              [1, 'Le Fil'],
              [2, 'La Trame'],
            ],
            [
              tableField('shop', 'article', 'id', FieldKind.Number),
              tableField('shop', 'article', 'titre', FieldKind.String),
            ],
          ],
          hasLimit: false,
          durationMs: 1,
          tableKeys: {
            byTable: { article: { primaryKey: ['id'] } },
            withoutTable: NotEditableReason.UnknownColumn,
            viewFields: [],
          },
        },
      ],
      runId: 'run',
    });
    queryClient.setQueryData(labelsOf('article'), { byKey: {} });
    queryClient.setQueryData(labelsOf('auteur'), { byKey: {} });
    const rowsOf = (table: string) =>
      queryKeys.tableRows('client-a', 'shop', table, `SELECT * FROM ${table}`);
    queryClient.setQueryData(rowsOf('article'), { pages: [], pageParams: [] });
    queryClient.setQueryData(rowsOf('auteur'), { pages: [], pageParams: [] });
    await renderPage(queryClient);

    act(() =>
      resultPanel.onValueUpdated?.(
        0,
        {
          column: {
            origin: { database: 'shop', table: 'article', column: 'titre' },
          },
          rowKey: [{ column: 'id', value: 1 }],
        } as CellDetail,
        'Le Fil rouge'
      )
    );

    expect(queryClient.getQueryData(runKey)).toEqual({
      outcomes: [
        expect.objectContaining({
          result: [
            [
              [1, 'Le Fil rouge'],
              [2, 'La Trame'],
            ],
            expect.any(Array),
          ],
        }),
      ],
      runId: 'run',
    });
    expect(
      [labelsOf('article'), labelsOf('auteur')].map(
        (key) => queryClient.getQueryState(key)?.isInvalidated
      )
    ).toEqual([true, false]);
    expect(
      [rowsOf('article'), rowsOf('auteur')].map(
        (key) => queryClient.getQueryState(key)?.isInvalidated
      )
    ).toEqual([true, false]);
  });

  test('marks the fields of the table that the written foreign key joins', async () => {
    const queryClient = createQueryClient();
    const runKey = queryKeys.sqlResult('client-a', 'shop');
    queryClient.setQueryData(runKey, {
      outcomes: [
        {
          sql: 'SELECT a.id, a.categorie_id, c.nom FROM article a JOIN categorie c ON c.id = a.categorie_id',
          result: [
            [[2, 4, 'International']],
            [
              tableField('shop', 'article', 'id', FieldKind.Number),
              tableField('shop', 'article', 'categorie_id', FieldKind.Number),
              tableField('shop', 'categorie', 'nom', FieldKind.String),
            ],
          ],
          hasLimit: false,
          durationMs: 1,
          tableKeys: {
            byTable: {
              article: { primaryKey: ['id'] },
              categorie: { primaryKey: ['id'] },
            },
            withoutTable: NotEditableReason.UnknownColumn,
            viewFields: [],
          },
        },
      ],
      runId: 'run',
    });
    await renderPage(queryClient, [
      {
        constraintName: 'fk_article_categorie',
        table: 'article',
        column: 'categorie_id',
        referencedDatabase: 'shop',
        referencedTable: 'categorie',
        referencedColumn: 'id',
      },
    ]);

    act(() =>
      resultPanel.onValueUpdated?.(
        0,
        {
          column: {
            origin: {
              database: 'shop',
              table: 'article',
              column: 'categorie_id',
            },
          },
          rowKey: [{ column: 'id', value: 2 }],
        } as CellDetail,
        5
      )
    );

    expect(queryClient.getQueryData(runKey)).toEqual({
      outcomes: [expect.objectContaining({ staleFields: { 0: [2] } })],
      runId: 'run',
    });
  });
});
