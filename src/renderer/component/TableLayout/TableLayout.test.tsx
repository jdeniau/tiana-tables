/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
} from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import {
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
} from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DisplayAfterByTable } from '../../../configuration/columnOrder';
import { DEFAULT_THEME } from '../../../configuration/themes';
import type { TableSorting } from '../../../configuration/type';
import { AllColumnsContextProvider } from '../../../contexts/AllColumnsContext';
import { DatabaseContext } from '../../../contexts/DatabaseContext';
import { ForeignKeysContextProvider } from '../../../contexts/ForeignKeysContext';
import type { ColumnDetail } from '../../../sql/dialect/metadata';
import { mysqlDialect } from '../../../sql/dialect/mysql';
import { FieldKind } from '../../../sql/resultField';
import { UpdateCellStatus } from '../../../sql/updateCell';
import { createQueryClient } from '../../queryClient';
import { queryKeys } from '../../queryKeys';
import { mountRows } from '../mountRows.testing';
import { TableLayout } from './TableLayout';
import { readOrderParams } from './tableSearch';

vi.mock('../../hooks/useDialect', () => ({ useDialect: () => mysqlDialect }));
vi.mock('../../hooks/usePanelSize', async (importOriginal) => ({
  ...(await importOriginal()),
  usePanelSize: () => ({ panelProps: {}, onResizeEnd: () => {} }),
}));
// the filter's editor is Monaco, which has nothing to say about the order
vi.mock('../Query/WhereFilter', () => ({ default: () => null }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// a `setTimeout` by default: an answer would reach the page after `act` returned
notifyManager.setScheduler(queueMicrotask);

const FIELDS = [
  { name: 'id', kind: FieldKind.Number },
  { name: 'name', kind: FieldKind.String },
];

const executeQuery = vi.fn();

const column = (name: string): ColumnDetail => ({
  table: 'items',
  name,
  nullable: false,
  generated: false,
  binary: false,
  hasJsonType: false,
  allowedValues: [],
  multiValued: false,
});

let container: HTMLElement;
let unmount: () => void;
let router: ReturnType<typeof createMemoryRouter>;
// one per test: a page rendered again in the same test finds what the first one fetched
let queryClient: QueryClient;

beforeEach(() => {
  queryClient = createQueryClient();
  executeQuery.mockReset();
  executeQuery.mockResolvedValue([[{ id: 1, name: 'a' }], FIELDS]);
  window.sql = { executeQuery } as unknown as typeof window.sql;
});

afterEach(() => {
  act(() => unmount());
  container.remove();
  vi.useRealTimers();
});

/** past the few seconds in which the rows a page just fetched are not fetched again */
function ageTheRows(): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + 60_000);
}

function Page({ where }: { where?: string }) {
  const { primaryKeys, sorting, displayAfterByTable } = useLoaderData() as {
    primaryKeys: Array<string>;
    sorting: TableSorting;
    displayAfterByTable: DisplayAfterByTable;
  };

  return (
    <TableLayout
      connectionSlug="shop"
      tableName="items"
      database="shop"
      primaryKeys={primaryKeys}
      where={where}
      filterHistory={[]}
      sorting={sorting}
      displayAfterByTable={displayAfterByTable}
      onColumnsMoved={() => undefined}
      columnWidths={{}}
    />
  );
}

/** the table page at `url`, behind a loader that answers as the route's: a new key array each time, the URL's order */
async function render(
  where?: string,
  url = '/',
  allColumns: Array<ColumnDetail> = [],
  primaryKeys: Array<string> = ['id'],
  displayAfterByTable: DisplayAfterByTable = {}
): Promise<void> {
  container = document.createElement('div');
  document.body.append(container);

  const root = createRoot(container);
  unmount = () => root.unmount();

  router = createMemoryRouter(
    [
      {
        path: '/',
        loader: ({ request }) => ({
          primaryKeys,
          sorting: readOrderParams(new URL(request.url).searchParams) ?? [],
          displayAfterByTable,
        }),
        element: <Page where={where} />,
      },
    ],
    { initialEntries: [url] }
  );

  await act(async () => {
    root.render(
      <ThemeProvider theme={DEFAULT_THEME}>
        <DatabaseContext value={{ database: 'shop', setDatabase: () => {} }}>
          <ForeignKeysContextProvider foreignKeys={[]} database="shop">
            <AllColumnsContextProvider allColumns={allColumns}>
              <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
              </QueryClientProvider>
            </AllColumnsContextProvider>
          </ForeignKeysContextProvider>
        </DatabaseContext>
      </ThemeProvider>
    );
  });
}

function header(name: string): HTMLTableCellElement {
  const cell = [...container.querySelectorAll('th')].find(
    (th) => (th.querySelector('button > span') ?? th).textContent === name
  );

  if (!cell) {
    throw new Error(`No header "${name}"`);
  }

  return cell;
}

async function click(
  element: HTMLElement | null | undefined,
  { shiftKey = false } = {}
): Promise<void> {
  await act(async () => {
    element?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, shiftKey })
    );
  });
}

const lastQuery = (): string => executeQuery.mock.lastCall?.[0];

const clickLoadMore = (): Promise<void> =>
  click(
    [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Load more…'
    )
  );

describe('column order', () => {
  test('the order set on the structure page places the columns of the table', async () => {
    await render(undefined, '/', [], [], { items: { id: 'name' } });

    expect(header('name').cellIndex).toBeLessThan(header('id').cellIndex);
  });
});

describe('load more', () => {
  test('asks for the next page once', async () => {
    await render();
    executeQuery.mockClear();

    await clickLoadMore();

    expect(executeQuery.mock.calls.map(([query]) => query)).toEqual([
      'SELECT * FROM `shop`.`items` ORDER BY `id` LIMIT 100 OFFSET 100;',
    ]);
  });

  test('a failed page shows its error alone, without the rows loaded', async () => {
    await render();
    expect(container.textContent).toContain('1 row');

    executeQuery.mockRejectedValueOnce(new Error('connection lost'));
    await clickLoadMore();

    expect(container.textContent).toContain('connection lost');
    expect(container.textContent).not.toContain('1 row');
  });
});

describe('back on a table seen before', () => {
  test('shows the rows loaded at once, then fetches every page again behind them', async () => {
    const secondPage = [[{ id: 3, name: 'c' }], FIELDS];

    await render();
    executeQuery.mockResolvedValueOnce(secondPage);
    await clickLoadMore();
    act(() => unmount());
    container.remove();
    ageTheRows();

    executeQuery.mockClear();
    let answer: (value: unknown) => void = () => {};
    executeQuery
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        })
      )
      .mockResolvedValueOnce(secondPage);

    await render();

    expect(container.querySelectorAll('.tg-skeleton-row')).toHaveLength(0);
    expect(container.textContent).toContain('2 rows');
    expect(executeQuery.mock.calls.map(([query]) => query)).toEqual([
      'SELECT * FROM `shop`.`items` ORDER BY `id` LIMIT 100 OFFSET 0;',
    ]);

    // a row inserted meanwhile: the virtualized body draws no cell here, the count tells the new rows
    await act(async () =>
      answer([
        [
          { id: 1, name: 'a' },
          { id: 2, name: 'b' },
        ],
        FIELDS,
      ])
    );

    expect(executeQuery.mock.calls.map(([query]) => query)).toEqual([
      'SELECT * FROM `shop`.`items` ORDER BY `id` LIMIT 100 OFFSET 0;',
      'SELECT * FROM `shop`.`items` ORDER BY `id` LIMIT 100 OFFSET 100;',
    ]);
    expect(container.textContent).toContain('3 rows');
  });

  test('asks nothing for rows it fetched a moment ago, as the ones its loader started', async () => {
    await render();
    act(() => unmount());
    container.remove();
    executeQuery.mockClear();

    await render();

    expect(executeQuery).not.toHaveBeenCalled();
  });
});

describe('sorting', () => {
  test('pages in the order of the key before any click, marking no column', async () => {
    await render();

    expect(lastQuery()).toContain('ORDER BY `id` LIMIT 100 OFFSET 0');
    expect(container.querySelector('th[aria-sort]')).toBeNull();
  });

  test('a click on a header fetches the first page in its order', async () => {
    await render();

    await clickLoadMore();
    expect(lastQuery()).toContain('OFFSET 100');

    await click(header('name').querySelector('button'));
    expect(lastQuery()).toContain(
      'ORDER BY `name` ASC, `id` LIMIT 100 OFFSET 0'
    );

    await click(header('name').querySelector('button'));
    expect(lastQuery()).toContain(
      'ORDER BY `name` DESC, `id` LIMIT 100 OFFSET 0'
    );

    await click(header('id').querySelector('button'), { shiftKey: true });
    expect(lastQuery()).toContain(
      'ORDER BY `name` DESC, `id` ASC LIMIT 100 OFFSET 0'
    );
  });

  test('a sort removed goes back to the order of the key', async () => {
    await render();

    const name = header('name').querySelector('button');
    await click(name);
    await click(name);
    ageTheRows();
    await click(name);

    expect(lastQuery()).toContain('ORDER BY `id` LIMIT 100 OFFSET 0');
  });

  test('a failed sort leaves the headers to pick another one', async () => {
    // a query that failed has no rows, so no columns: the headers are the schema's
    await render(undefined, '/', [column('id'), column('name')]);

    executeQuery.mockRejectedValueOnce(new Error('no ordering operator'));
    await click(header('name').querySelector('button'));

    expect(container.textContent).toContain('no ordering operator');

    await click(header('id').querySelector('button'));

    expect(lastQuery()).toContain('ORDER BY `id` ASC LIMIT 100 OFFSET 0');
    expect(container.textContent).not.toContain('no ordering operator');
  });

  test('opens in the order of the URL', async () => {
    await render(undefined, '/?order[name]=DESC');

    expect(lastQuery()).toContain(
      'ORDER BY `name` DESC, `id` LIMIT 100 OFFSET 0'
    );
    expect(header('name').getAttribute('aria-sort')).toBe('descending');
  });

  test('a click writes its order into the URL, next to the filter', async () => {
    await render('id > 1');

    await click(header('name').querySelector('button'));
    await click(header('id').querySelector('button'), { shiftKey: true });

    expect(router.state.location.search).toBe(
      '?where=id%20%3E%201&order[name]=ASC&order[id]=ASC'
    );

    // a click without Shift sorts on that column alone: descending, then not at all
    await click(header('name').querySelector('button'));
    await click(header('name').querySelector('button'));

    expect(router.state.location.search).toBe('?where=id%20%3E%201&order=');
  });

  test('a click asks for its rows once', async () => {
    await render();
    executeQuery.mockClear();

    await click(header('name').querySelector('button'));

    expect(executeQuery).toHaveBeenCalledTimes(1);
  });

  test("a filter's own order leaves the headers inert", async () => {
    await render('name <> "" ORDER BY name');

    expect(container.querySelector('th button')).toBeNull();
    expect(header('id').hasAttribute('aria-sort')).toBe(false);
  });
});

describe('while the rows are on their way', () => {
  /** the answer of the next query, given when the test says */
  function deferAnswer(): (rows: Array<object>) => Promise<void> {
    let answer: (value: unknown) => void = () => {};
    executeQuery.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      })
    );

    return async (rows) => {
      await act(async () => answer([rows, FIELDS]));
    };
  }

  const skeletonRows = (): number =>
    container.querySelectorAll('.tg-skeleton-row').length;

  test('the heads are the columns of the schema, in the order of the table', async () => {
    const answer = deferAnswer();

    await render(undefined, '/', [
      column('id'),
      column('name'),
      { ...column('id'), table: 'other' },
    ]);

    // the head of the eyes is no column
    expect(
      [...container.querySelectorAll('th:not([aria-hidden])')].map(
        (th) => th.textContent
      )
    ).toEqual(['id', 'name']);
    expect(skeletonRows()).toBe(20);

    await answer([{ id: 1, name: 'a' }]);

    expect(skeletonRows()).toBe(0);
  });

  test('a new order shows the skeleton until its rows arrive', async () => {
    await render();

    const answer = deferAnswer();
    await click(header('name').querySelector('button'));

    expect(skeletonRows()).toBe(20);

    await answer([{ id: 2, name: 'b' }]);

    expect(skeletonRows()).toBe(0);
  });

  test('the answer of an order already left ends no wait', async () => {
    await render();

    const answerAscending = deferAnswer();
    await click(header('name').querySelector('button'));
    const answerDescending = deferAnswer();
    await click(header('name').querySelector('button'));

    await answerAscending([{ id: 1, name: 'a' }]);
    expect(skeletonRows()).toBe(20);

    await answerDescending([{ id: 2, name: 'b' }]);
    expect(skeletonRows()).toBe(0);
  });
});

/** labels of the database read from `table`, which the row written or deleted may be one of */
const labelsKey = (table: string) =>
  queryKeys.foreignKeyLabels('shop', {
    database: 'shop',
    table,
    keyColumn: 'id',
    labelColumn: 'name',
    keys: [1],
  });

function cacheLabels(): void {
  queryClient.setQueryData(labelsKey('items'), {
    kind: FieldKind.String,
    byKey: { 1: 'a' },
  });
  queryClient.setQueryData(labelsKey('categories'), {
    kind: FieldKind.String,
    byKey: { 1: 'books' },
  });
}

const labelsAskedAgain = (table: string): boolean =>
  queryClient.getQueryState(labelsKey(table))?.isInvalidated ?? false;

describe('writing a value', () => {
  mountRows();

  test('asks again the labels read from the table written, and no other', async () => {
    const updateCell = vi
      .fn()
      .mockResolvedValue({ status: UpdateCellStatus.Updated, value: null });
    window.sql = { executeQuery, updateCell } as unknown as typeof window.sql;
    window.clipboard = {
      readText: async () => '',
    } as unknown as typeof window.clipboard;
    cacheLabels();
    await render(undefined, '/', [
      column('id'),
      { ...column('name'), nullable: true },
    ]);

    act(() => {
      [...container.querySelectorAll('td')]
        .find((td) => td.textContent === 'a')
        ?.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, clientX: 10 })
        );
    });
    await click(
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
        // followed by its shortcut
        (item) => item.textContent?.startsWith('Set to NULL')
      )
    );

    expect(updateCell).toHaveBeenCalledOnce();
    expect(labelsAskedAgain('items')).toBe(true);
    expect(labelsAskedAgain('categories')).toBe(false);
  });
});

describe('deleting rows', () => {
  mountRows();

  test('deletes the row by its key, then fetches every page loaded and every label again', async () => {
    const deleteRows = vi.fn().mockResolvedValue(1);
    window.sql = { executeQuery, deleteRows } as unknown as typeof window.sql;
    cacheLabels();
    await render();
    executeQuery.mockResolvedValueOnce([[{ id: 2, name: 'b' }], FIELDS]);
    await clickLoadMore();

    const cell = [...container.querySelectorAll('td')].find(
      (td) => td.textContent === 'a'
    );
    // a click selects the cell, a Shift+click its row
    await click(cell);
    await click(cell, { shiftKey: true });
    executeQuery.mockClear();

    await act(async () => {
      container
        .querySelector('[tabindex="0"]')
        ?.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })
        );
    });
    await click(
      [...document.querySelectorAll<HTMLElement>('.ant-modal button')].find(
        (button) => button.textContent === 'Delete'
      )
    );

    expect(deleteRows).toHaveBeenCalledExactlyOnceWith({
      database: 'shop',
      table: 'items',
      rows: [[{ column: 'id', value: 1 }]],
    });
    // the rows below moved up: the second page starts where the first one now ends
    expect(executeQuery.mock.calls.map(([query]) => query)).toEqual([
      'SELECT * FROM `shop`.`items` ORDER BY `id` LIMIT 100 OFFSET 0;',
      'SELECT * FROM `shop`.`items` ORDER BY `id` LIMIT 100 OFFSET 100;',
    ]);
    // a deletion can cascade to another table
    expect(labelsAskedAgain('items')).toBe(true);
    expect(labelsAskedAgain('categories')).toBe(true);
  });
});

describe('go to id', () => {
  mountRows();

  beforeEach(() => {
    window.clipboard = {
      readText: async () => '',
    } as unknown as typeof window.clipboard;
  });

  /** Ctrl+G, pressed on `target` */
  async function pressCtrlG(target: Element = document.body): Promise<void> {
    await act(async () => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'g',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        })
      );
    });
  }

  /** the "Go to id" modal, told by its title from any other dialog */
  const modal = (): Element | undefined =>
    [...document.querySelectorAll('[role="dialog"]')].find((dialog) =>
      dialog.textContent?.includes('Go to id')
    );

  const modalOpen = (): boolean => modal() !== undefined;

  const fields = (): Array<HTMLInputElement> => [
    ...(modal()?.querySelectorAll<HTMLInputElement>('input') ?? []),
  ];

  async function typeIn(input: HTMLInputElement, text: string): Promise<void> {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )?.set?.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  test('filters on every column of the key typed', async () => {
    await render(undefined, '/', [], ['article_id', 'tag_id']);

    await pressCtrlG();
    const [articleId, tagId] = fields();
    await typeIn(articleId, '1');
    await typeIn(tagId, "l'été");
    await act(async () => {
      tagId.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      );
    });

    expect(fields()).toHaveLength(2);
    expect(new URLSearchParams(router.state.location.search).get('where')).toBe(
      "`article_id` = '1' AND `tag_id` = 'l\\'été'"
    );
  });

  test('compares a number key, as the rows type it, to the bare number', async () => {
    await render();

    await pressCtrlG();
    const [id] = fields();
    await typeIn(id, '3');
    await act(async () => {
      id.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      );
    });

    expect(new URLSearchParams(router.state.location.search).get('where')).toBe(
      '`id` = 3'
    );
  });

  test('takes the key before the editor it is pressed in', async () => {
    await render();
    const editor = document.createElement('div');
    editor.className = 'monaco-editor';
    container.append(editor);
    const editorKeys = vi.fn();
    editor.addEventListener('keydown', editorKeys);

    await pressCtrlG(editor);

    expect(editorKeys).not.toHaveBeenCalled();
    expect(fields()).toHaveLength(1);
  });

  test('leaves the key to a dialog', async () => {
    await render();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    container.append(dialog);

    await pressCtrlG(dialog);

    expect(modalOpen()).toBe(false);
  });

  test('opens from the context menu', async () => {
    await render();

    act(() => {
      [...container.querySelectorAll('td')]
        .find((td) => td.textContent === 'a')
        ?.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, clientX: 10 })
        );
    });
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
        .find((item) => item.textContent?.startsWith('Go to id…'))
        ?.click();
    });

    expect(fields()).toHaveLength(1);
  });

  test('is offered nowhere without a primary key', async () => {
    await render(undefined, '/', [], []);

    await pressCtrlG();
    act(() => {
      [...container.querySelectorAll('td')]
        .find((td) => td.textContent === 'a')
        ?.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, clientX: 10 })
        );
    });

    const entries = [...document.querySelectorAll('[role="menuitem"]')].map(
      (item) => item.textContent
    );
    expect(modalOpen()).toBe(false);
    expect(entries).toContain('Filter');
    expect(entries).not.toContainEqual(expect.stringMatching(/^Go to id/));
  });
});

describe('inserting a row', () => {
  mountRows();

  const insertRow = vi.fn();

  beforeEach(() => {
    insertRow.mockReset();
    insertRow.mockResolvedValue({ fields: FIELDS, row: { id: 7, name: 'z' } });
    window.sql = {
      executeQuery,
      insertRow,
      getTableStructure: async () => [
        [
          {
            Column: 'id',
            Type: 'int',
            Null: 'NO',
            Key: 'PRI',
            Default: null,
            Extra: 'auto_increment',
            Collation: null,
            Comment: '',
            References: null,
          },
          {
            Column: 'name',
            Type: 'varchar(20)',
            Null: 'NO',
            Key: '',
            Default: null,
            Extra: '',
            Collation: null,
            Comment: '',
            References: null,
          },
        ],
        [],
      ],
    } as unknown as typeof window.sql;
  });

  const panel = (): Element | null =>
    container.querySelector('aside[aria-label="New row"]');

  const grid = (): Element =>
    container.querySelector('[tabindex="0"]') as Element;

  async function pressCtrl(key: string, target: Element): Promise<void> {
    await act(async () => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        })
      );
    });
  }

  test('Ctrl+I in the grid opens the new row, and the row inserted leads the grid, selected', async () => {
    await render();

    await pressCtrl('i', grid());
    const name = panel()?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="name"]'
    );

    if (!name) {
      throw new Error('No field for "name"');
    }

    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value'
      )?.set?.call(name, 'z');
      name.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await pressCtrl('Enter', name);

    expect(insertRow).toHaveBeenCalledExactlyOnceWith({
      database: 'shop',
      table: 'items',
      values: [{ column: 'name', value: 'z' }],
      primaryKey: ['id'],
    });
    expect(panel()).toBeNull();

    const rows = [...container.querySelectorAll('tr[data-row-id]')];
    expect(rows.map((row) => row.getAttribute('data-row-id'))).toEqual([
      '7',
      '1',
    ]);
    expect(rows[0].hasAttribute('data-selected')).toBe(true);
    expect(
      rows[0].querySelector('.tg-cell')?.hasAttribute('data-written')
    ).toBe(true);
    expect(container.querySelector('.tg-pinned-rule')).not.toBeNull();
    expect(container.textContent).toContain('1 row / 1 row + 1 inserted row');
  });

  test('Ctrl+D in the grid opens the new row on the values of the lead row, afresh', async () => {
    executeQuery.mockResolvedValue([
      [
        { id: 1, name: 'a' },
        { id: 2, name: 'b' },
      ],
      FIELDS,
    ]);
    await render();
    const duplicate = async (name: string): Promise<void> => {
      await click(
        [...container.querySelectorAll('td')].find(
          (td) => td.textContent === name
        )
      );
      await pressCtrl('d', grid());
    };

    await duplicate('a');
    await duplicate('b');
    const name = panel()?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="name"]'
    );

    if (!name) {
      throw new Error('No field for "name"');
    }

    expect(name.value).toBe('b');
    await pressCtrl('Enter', name);

    expect(insertRow).toHaveBeenCalledExactlyOnceWith({
      database: 'shop',
      table: 'items',
      values: [{ column: 'name', value: 'b' }],
      primaryKey: ['id'],
    });
  });

  test('gives its place to a row opened from the grid', async () => {
    await render();
    await pressCtrl('i', grid());

    await click(
      container.querySelector<HTMLElement>('tr button[aria-pressed]')
    );

    expect(panel()).toBeNull();
    expect(container.querySelector('aside')).not.toBeNull();
  });

  test('is not opened by a key pressed in a menu of the grid', async () => {
    window.clipboard = {
      readText: async () => '',
    } as unknown as typeof window.clipboard;
    await render();

    act(() => {
      [...container.querySelectorAll('td')]
        .find((td) => td.textContent === 'a')
        ?.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, clientX: 10 })
        );
    });
    const menuItem = document.querySelector('[role="menuitem"]');

    if (!menuItem) {
      throw new Error('No context menu');
    }

    await pressCtrl('i', menuItem);

    expect(panel()).toBeNull();
  });

  test('opens from the button beside the count', async () => {
    await render();

    await click(
      [...container.querySelectorAll('button')].find((button) =>
        button.textContent?.startsWith('Row')
      )
    );

    expect(panel()).not.toBeNull();
  });
});
