/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { QueryClientProvider, notifyManager } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DisplayAfterByTable } from '../../configuration/columnOrder';
import { DateDisplay } from '../../configuration/dateDisplay';
import { DEFAULT_THEME } from '../../configuration/themes';
import { AllColumnsContextProvider } from '../../contexts/AllColumnsContext';
import { ConnectionContext } from '../../contexts/ConnectionContext';
import { DatabaseContext } from '../../contexts/DatabaseContext';
import { testables as dateDisplayTestables } from '../../contexts/DateDisplayContext';
import { ForeignKeysContextProvider } from '../../contexts/ForeignKeysContext';
import type { ColumnDetail, ForeignKey } from '../../sql/dialect/metadata';
import { mysqlDialect } from '../../sql/dialect/mysql';
import { FieldKind } from '../../sql/resultField';
import { tableField } from '../../sql/resultField.testing';
import type { SelectLabelsRequest } from '../../sql/selectLabels';
import type { ResultRow } from '../../sql/types';
import { createQueryClient } from '../queryClient';
import type { ZoneShift } from '../utils/dateFormatter';
import TableGrid from './TableGrid';
import { mountRows } from './mountRows.testing';
import {
  type LabelsByColumn,
  type SeenPages,
  useForeignKeyLabels,
  useSeenPages,
} from './useForeignKeyLabels';

vi.mock('../hooks/useDialect', () => ({ useDialect: () => mysqlDialect }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// a `setTimeout` by default: an answer would reach the grid after `act` returned
notifyManager.setScheduler(queueMicrotask);

mountRows();

const TABLE = 'envoi_newsletter';

const FIELDS = [
  tableField('tiana_dev', TABLE, 'id', FieldKind.Number),
  tableField('tiana_dev', TABLE, 'article_une_id', FieldKind.Number),
  tableField('tiana_dev', TABLE, 'media_une_id', FieldKind.Number),
];

const foreignKey = (
  constraintName: string,
  column: string,
  referencedTable: string,
  referencedColumn: string
): ForeignKey => ({
  constraintName,
  table: TABLE,
  column,
  referencedDatabase: 'tiana_dev',
  referencedTable,
  referencedColumn,
});

const FOREIGN_KEYS = [
  foreignKey('fk_envoi_article', 'article_une_id', 'article', 'id'),
  foreignKey(
    'fk_envoi_media_une',
    'article_une_id',
    'article_media',
    'article_id'
  ),
  foreignKey('fk_envoi_media_une', 'media_une_id', 'article_media', 'media_id'),
];

const column = (table: string, name: string): ColumnDetail => ({
  table,
  name,
  nullable: false,
  generated: false,
  binary: false,
  hasJsonType: false,
  allowedValues: [],
  multiValued: false,
});

const ALL_COLUMNS = [
  column('article', 'id'),
  column('article', 'titre'),
  column('article', 'slug'),
  column('article_media', 'article_id'),
  column('article_media', 'media_id'),
  column('article_media', 'position'),
];

/** sends of newsletters, each with its cover article and that article's picture */
function rows(count: number): Array<ResultRow> {
  return Array.from({ length: count }, (_, index) => {
    const article = (index % 30) + 1;

    return {
      id: index + 1,
      article_une_id: article,
      media_une_id: article * 10,
    };
  });
}

/** what the server answers: every key points at a row */
function answer({ keys }: SelectLabelsRequest) {
  return {
    kind: FieldKind.String,
    labels: keys.map((key) => ({ key, label: `Article ${key}` })),
  };
}

const selectLabels = vi.fn();

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  selectLabels
    .mockReset()
    .mockImplementation(async (request) => answer(request));
  window.sql = { selectLabels } as unknown as typeof window.sql;

  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const queryClient = createQueryClient;

/** what the hook handed back, render after render */
const handed: Array<LabelsByColumn> = [];

/** the grid of `TableLayout`, handed the labels of its rows */
function LabelledGrid({
  result,
  displayAfterByTable,
  options,
}: {
  result: Array<ResultRow>;
  displayAfterByTable: DisplayAfterByTable | undefined;
  options: Parameters<typeof useForeignKeyLabels>[4];
}) {
  const labels = useForeignKeyLabels(
    result,
    FIELDS,
    false,
    displayAfterByTable,
    options
  );
  handed.push(labels);

  return (
    <TableGrid
      fields={FIELDS}
      result={result}
      primaryKeys={['id']}
      labels={labels}
    />
  );
}

const { DateDisplayContext } = dateDisplayTestables;

async function render(
  result: Array<ResultRow>,
  {
    displayAfterByTable = {} as DisplayAfterByTable | null,
    client = queryClient(),
    shift = null as ZoneShift | null,
    ...options
  }: Parameters<typeof useForeignKeyLabels>[4] & {
    displayAfterByTable?: DisplayAfterByTable | null;
    client?: ReturnType<typeof queryClient>;
    shift?: ZoneShift | null;
  } = {}
): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ThemeProvider theme={DEFAULT_THEME}>
          <MemoryRouter>
            <ConnectionContext
              value={{
                currentConnectionSlug: 'dev',
                connectionSlugList: ['dev'],
                addConnectionToList: () => {},
                closeConnection: () => {},
              }}
            >
              <DatabaseContext
                value={{ database: 'tiana_dev', setDatabase: () => {} }}
              >
                <ForeignKeysContextProvider
                  foreignKeys={FOREIGN_KEYS}
                  database="tiana_dev"
                >
                  <AllColumnsContextProvider allColumns={ALL_COLUMNS}>
                    <DateDisplayContext
                      value={{
                        display: shift ? DateDisplay.Local : DateDisplay.Server,
                        segments: [],
                        shift,
                        serverZone: null,
                        setDisplay: () => {},
                      }}
                    >
                      <LabelledGrid
                        result={result}
                        displayAfterByTable={displayAfterByTable ?? undefined}
                        options={options}
                      />
                    </DateDisplayContext>
                  </AllColumnsContextProvider>
                </ForeignKeysContextProvider>
              </DatabaseContext>
            </ConnectionContext>
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    );
  });
}

/** the cell of a column in the row of an id, as the grid mounts it */
function cell(id: number, columnIndex: number): HTMLTableCellElement {
  const row = container.querySelector(`tr[data-row-id="${id}"]`);
  const td = row?.querySelectorAll('td')[columnIndex];

  if (!td) {
    throw new Error(`No cell ${columnIndex} in the row of ${id}`);
  }

  return td;
}

const labelOf = (id: number, columnIndex: number): string | null =>
  cell(id, columnIndex)
    .querySelector('[data-label]')
    ?.getAttribute('data-label') ?? null;

describe('the labels of the foreign keys', () => {
  test('a key shows the label of the row it points at, after its value, set flush left', async () => {
    await render(rows(3));

    expect(cell(2, 1).textContent).toBe('2');
    expect(labelOf(2, 1)).toBe('Article 2');
    expect(cell(2, 1).classList.contains('tg-num')).toBe(false);
    // no key, no label: the number stays a number
    expect(labelOf(2, 0)).toBeNull();
    expect(cell(2, 0).classList.contains('tg-num')).toBe(true);
  });

  test('a column of two keys shows its own, and the composite key labels nothing', async () => {
    await render(rows(3));

    expect(labelOf(3, 1)).toBe('Article 3');
    expect(labelOf(3, 2)).toBeNull();
    expect(cell(3, 2).classList.contains('tg-num')).toBe(true);
  });

  test('each key is asked once per hundred rows, each value once', async () => {
    await render(rows(150));

    expect(
      selectLabels.mock.calls.map(([{ table, keys }]) => [table, keys.length])
    ).toEqual([
      ['article', 30],
      ['article', 30],
    ]);
  });

  test('a row inserted from the grid is asked alone, the pages after it keeping their questions', async () => {
    const client = queryClient();
    await render(rows(150), { client });
    selectLabels.mockClear();

    await render([{ id: 999, article_une_id: 42 }, ...rows(150)], {
      client,
      pinnedCount: 1,
    });

    expect(selectLabels.mock.calls.map(([{ keys }]) => keys)).toEqual([[42]]);
    expect(labelOf(999, 1)).toBe('Article 42');
  });

  test('given pages, only theirs are asked', async () => {
    const distinct = rows(250).map((row) => ({
      ...row,
      article_une_id: row.id,
    }));
    await render(distinct, { pages: new Set([1]) });

    expect(
      selectLabels.mock.calls.map(([{ table, keys }]) => [
        table,
        keys[0],
        keys.length,
      ])
    ).toEqual([['article', 101, 100]]);
  });

  test('a page asked again once its answer is stale is asked anew, not before its stale time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const distinct = rows(200).map((row) => ({
      ...row,
      article_une_id: row.id,
    }));
    const askTwice = async (staleTime?: number) => {
      const client = queryClient();
      await render(distinct, { client, pages: new Set([0]), staleTime });
      await render(distinct, { client, pages: new Set([1]), staleTime });
      vi.setSystemTime(Date.now() + 10_000);
      selectLabels.mockClear();
      await render(distinct, { client, pages: new Set([0]), staleTime });

      return selectLabels.mock.calls.length;
    };

    expect(await askTwice()).toBe(1);
    expect(await askTwice(Infinity)).toBe(0);
  });

  test('pages holding the same keys share one query', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(rows(150).map((row) => ({ ...row, article_une_id: 7 })));

    expect(selectLabels).toHaveBeenCalledOnce();
    expect(labelOf(2, 1)).toBe('Article 7');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  test('a key pointing at no row shows no label', async () => {
    selectLabels.mockResolvedValue({ kind: FieldKind.String, labels: [] });
    await render(rows(1));

    expect(cell(1, 1).textContent).toBe('1');
    expect(labelOf(1, 1)).toBeNull();
  });

  test('a key changed in a row keeps the labels of the others on screen while it is looked up', async () => {
    const client = queryClient();
    const before = rows(3);

    await render(before, { client });

    const pending: Array<() => void> = [];

    selectLabels.mockImplementation(
      (request) =>
        new Promise((resolve) => {
          pending.push(() => resolve(answer(request)));
        })
    );
    await render(
      before.map((row) =>
        row.id === 1 ? { ...row, article_une_id: 7, media_une_id: 70 } : row
      ),
      { client }
    );

    expect(labelOf(1, 1)).toBeNull();
    expect(labelOf(2, 1)).toBe('Article 2');

    await act(async () => pending.forEach((respond) => respond()));

    expect(labelOf(1, 1)).toBe('Article 7');
  });

  test('the order given to the table a key points at decides which of its columns names the rows', async () => {
    await render(rows(3), {
      displayAfterByTable: { article: { slug: 'id' } },
    });

    expect(
      selectLabels.mock.calls.map(([{ table, labelColumn }]) => [
        table,
        labelColumn,
      ])
    ).toEqual([['article', 'slug']]);
  });

  test('hands the same labels back while nothing they are read from changes', async () => {
    const result = rows(3);
    const displayAfterByTable = {};
    const client = queryClient();

    await render(result, { displayAfterByTable, client });
    const answered = handed.at(-1);
    await render(result, { displayAfterByTable, client });

    // a new map re-renders every row of the grid
    expect(handed.at(-1)).toBe(answered);
    expect(answered?.get('article_une_id')?.(result[1])).toBe('Article 2');
  });

  test('off, nothing is asked and a key stays a number', async () => {
    await render(rows(3), { displayAfterByTable: null });

    expect(selectLabels).not.toHaveBeenCalled();
    expect(labelOf(2, 1)).toBeNull();
    expect(cell(2, 1).classList.contains('tg-num')).toBe(true);
  });
});

describe('a label read from a date', () => {
  const IN_UTC = '2025-04-30 12:00:00.123456';
  const TO_KOLKATA: ZoneShift = { from: 'UTC', to: 'Asia/Kolkata' };

  /** the label column, of the kind the server announces */
  const answerAs =
    (kind: FieldKind) =>
    async ({ keys }: SelectLabelsRequest) => ({
      kind,
      labels: keys.map((key) => ({ key, label: IN_UTC })),
    });

  test('follows the date switch, without the offset its cell shows', async () => {
    selectLabels.mockImplementation(answerAs(FieldKind.DateTime));
    await render(rows(1), { shift: TO_KOLKATA });

    expect(labelOf(1, 1)).toBe('2025-04-30 17:30:00');
  });

  test('shows the wall clock of the server to the second, as its cell does', async () => {
    selectLabels.mockImplementation(answerAs(FieldKind.DateTime));
    await render(rows(1));

    expect(labelOf(1, 1)).toBe('2025-04-30 12:00:00');
  });

  test('a text holding a date is no date: it stays as the server wrote it', async () => {
    selectLabels.mockImplementation(answerAs(FieldKind.String));
    await render(rows(1), { shift: TO_KOLKATA });

    expect(labelOf(1, 1)).toBe(IN_UTC);
  });
});

describe('the pages a grid has shown', () => {
  /** what the hook handed back, render after render */
  const seen: Array<SeenPages> = [];

  function Seen({ source }: { source: string }) {
    seen.push(useSeenPages(source));

    return null;
  }

  const report = (first: number, last: number) =>
    act(() => seen.at(-1)?.onRowsShown(first, last));
  const pages = () => [...(seen.at(-1)?.pages ?? [])];

  test('start at the first page, add every page a report spans, and start again for other rows', () => {
    act(() => root.render(<Seen source="run/0" />));
    expect(pages()).toEqual([0]);

    report(95, 210);
    expect(pages()).toEqual([0, 1, 2]);

    const before = seen.at(-1)?.pages;
    report(150, 180);
    // the same set: the labels rebuild nothing
    expect(seen.at(-1)?.pages).toBe(before);

    // a cell written renews the rows, not the run they come from
    act(() => root.render(<Seen source="run/0" />));
    expect(pages()).toEqual([0, 1, 2]);

    act(() => root.render(<Seen source="run/1" />));
    expect(pages()).toEqual([0]);
  });
});
