import { ComponentProps, useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCreateAtom } from '@tanstack/react-store';
import type { RowSelectionState, SortingState } from '@tanstack/react-table';
import { action } from 'storybook/actions';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { styled } from 'styled-components';
import reactRouterDecorator from '../../../.storybook/decorators/reactRouterDecorator';
import {
  type DisplayAfterByColumn,
  moveColumn,
  shownColumnOrder,
} from '../../configuration/columnOrder';
import { AllColumnsContextProvider } from '../../contexts/AllColumnsContext';
import { ConnectionContext } from '../../contexts/ConnectionContext';
import { DatabaseContext } from '../../contexts/DatabaseContext';
import { ForeignKeysContextProvider } from '../../contexts/ForeignKeysContext';
import type { CountRowsRequest } from '../../sql/countRows';
import type { ColumnDetail } from '../../sql/dialect/metadata';
import { FieldKind, type ResultField } from '../../sql/resultField';
import { tableField } from '../../sql/resultField.testing';
import type { SelectLabelsRequest } from '../../sql/selectLabels';
import type { ResultRow } from '../../sql/types';
import { type UpdateCellRequest, UpdateCellStatus } from '../../sql/updateCell';
import { RowChange } from './Query/RawSqlResult/resultDiff';
import {
  Region,
  RegionBody,
  RegionFoot,
  RegionGroup,
  RegionHeader,
  RegionMeta,
  RegionName,
} from './Style/Region';
import TableGrid from './TableGrid';
import type { ColumnDrop } from './useColumnDrag';
import { useForeignKeyLabels } from './useForeignKeyLabels';

// deterministic pseudo-random generator so stories are stable across renders
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = [
  'lorem',
  'ipsum',
  'dolor',
  'sit',
  'amet',
  'consectetur',
  'adipiscing',
  'elit',
];

function makeField(name: string, kind: FieldKind): ResultField {
  return tableField('mocked-db', 'items', name, kind);
}

function makeFields(columnCount: number): Array<ResultField> {
  const fields = [
    makeField('id', FieldKind.Number),
    makeField('name', FieldKind.String),
    makeField('linkedId', FieldKind.Number),
    makeField('price', FieldKind.Number),
    makeField('createdAt', FieldKind.DateTime),
    makeField('payload', FieldKind.Json),
    makeField('description', FieldKind.String),
    makeField('quantity', FieldKind.Number),
  ];

  for (let i = fields.length; i < columnCount; i++) {
    fields.push(makeField(`extra_${i}`, FieldKind.String));
  }

  return fields.slice(0, columnCount);
}

function makeRows(rowCount: number, columnCount: number): Array<ResultRow> {
  const random = mulberry32(42);
  const fields = makeFields(columnCount);

  return Array.from({ length: rowCount }, (_, rowIndex) => {
    const row: Record<string, unknown> = {};

    for (const field of fields) {
      switch (field.name) {
        case 'id':
          row.id = rowIndex + 1;
          break;
        case 'name':
          row.name = `${WORDS[rowIndex % WORDS.length]}-${rowIndex}`;
          break;
        case 'linkedId':
          row.linkedId = Math.floor(random() * 1000);
          break;
        case 'price':
          row.price = Math.round(random() * 10000) / 100;
          break;
        case 'createdAt':
          // the text mysql2 hands over with `dateStrings`, one minute per row
          row.createdAt = Temporal.PlainDateTime.from('2026-01-01T00:00:00')
            .add({ minutes: rowIndex })
            .toString()
            .replace('T', ' ');
          break;
        case 'payload':
          // the server's text, as both drivers hand JSON columns over
          row.payload = random() > 0.8 ? null : `{"index": ${rowIndex}}`;
          break;
        default:
          row[field.name] = WORDS.slice(0, 1 + Math.floor(random() * 7)).join(
            ' '
          );
      }
    }

    return row as ResultRow;
  });
}

// the schema the grid reads to know what a cell may become: without it every
// cell is read-only, which is exactly what the raw-SQL case looks like
const ITEMS_COLUMNS: Array<ColumnDetail> = (
  [
    ['id', false],
    ['name', false],
    ['linkedId', true],
    ['price', true],
    ['createdAt', false],
    ['payload', true],
    ['description', true],
    ['quantity', true],
  ] as const
).map(([name, nullable]) => ({
  table: 'items',
  name,
  nullable,
  generated: false,
  binary: false,
  hasJsonType: name === 'payload',
  allowedValues: [],
  multiValued: false,
}));

/** the table `linkedId` points at: its second column names its rows */
const LINKED_TABLE_COLUMNS: Array<ColumnDetail> = ['id', 'title'].map(
  (name) => ({
    table: 'linkedTable',
    name,
    nullable: false,
    generated: false,
    binary: false,
    hasJsonType: false,
    allowedValues: [],
    multiValued: false,
  })
);

const ALL_COLUMNS = [...ITEMS_COLUMNS, ...LINKED_TABLE_COLUMNS];

/**
 * The real clipboard goes through the main process, which Storybook has none
 * of: this one holds what "Copy value" wrote, and the filter reads it back.
 */
function stubClipboard(initialText: string): void {
  let text = initialText;

  window.clipboard = {
    readText: async () => text,
    writeText: async (written) => {
      action('clipboard.writeText')(written);
      text = written;
    },
  };
}

const meta: Meta<typeof TableGrid> = {
  component: TableGrid,
  decorators: [
    reactRouterDecorator,
    (Story) => {
      // every grid has a context menu, and its first entry copies
      stubClipboard('');

      return <Story />;
    },
    (Story) => (
      <ConnectionContext
        value={{
          currentConnectionSlug: 'test',
          connectionSlugList: ['test'],
          addConnectionToList: async (connectionName) => {
            action('addConnectionToList')(connectionName);
          },
          closeConnection: (connectionName) => {
            action('closeConnection')(connectionName);
          },
        }}
      >
        <DatabaseContext
          value={{
            database: 'mocked-db',
            setDatabase: () => {},
            // @ts-expect-error -- we don't need to implement the whole context
            executeQuery: async (query) => {
              action('executeQuery')(query);

              return Promise.resolve([[]]);
            },
          }}
        >
          <ForeignKeysContextProvider
            foreignKeys={[
              {
                constraintName: 'fk_items_linkedTable',
                table: 'items',
                column: 'linkedId',
                referencedDatabase: 'mocked-db',
                referencedTable: 'linkedTable',
                referencedColumn: 'id',
              },
            ]}
            database="mocked-db"
          >
            <AllColumnsContextProvider allColumns={ALL_COLUMNS}>
              <div
                style={{
                  height: '90vh',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Story />
              </div>
            </AllColumnsContextProvider>
          </ForeignKeysContextProvider>
        </DatabaseContext>
      </ConnectionContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TableGrid>;

export const Default: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(100, 8),
    primaryKeys: ['id'],
  },
};

// 10 000 rows and 30 columns: scrolling must stay smooth
export const ManyRowsAndColumns: Story = {
  args: {
    fields: makeFields(30),
    result: makeRows(10_000, 30),
    primaryKeys: ['id'],
  },
};

// mirrors a reported real-world sluggish case on vertical scroll
export const RealWorldCase: Story = {
  args: {
    fields: makeFields(40),
    result: makeRows(1_000, 40),
    primaryKeys: ['id'],
  },
};

/**
 * The grid in its real host, a `RegionBody` — the decorator of the other
 * stories is a flex column, which is not what the app gives it. Without
 * scrolling first: a horizontal scrollbar at the bottom of the body, column
 * heads that stay put, and a bounded number of `.tg-row` in the DOM.
 */
export const InRegionBody: Story = {
  args: {
    fields: makeFields(30),
    result: makeRows(10_000, 30),
    primaryKeys: ['id'],
  },
  render: (args) => (
    <Region>
      <RegionHeader>
        <RegionGroup>
          <RegionName>items</RegionName>
          <RegionMeta>{args.result?.length ?? 0} rows</RegionMeta>
        </RegionGroup>
      </RegionHeader>

      <RegionBody>
        <TableGrid {...args} />
      </RegionBody>

      <RegionFoot>Load more…</RegionFoot>
    </Region>
  ),
};

export const Empty: Story = {
  args: {
    fields: makeFields(8),
    result: [],
    primaryKeys: ['id'],
  },
};

// the skeleton shows after a short delay, so that a fast answer does not flash it
export const Loading: Story = {
  args: {
    fields: makeFields(8),
    result: null,
    loading: true,
    primaryKeys: ['id'],
  },
};

const COMPARED_FIELDS = makeFields(4);

/**
 * A result compared with the one it replaced: a rule opens each row that differs, in the colour of its change;
 * a changed cell is framed, the value it held struck through before the one it holds; a removed row is struck through and read-only.
 */
export const Compared: Story = {
  args: {
    fields: COMPARED_FIELDS,
    primaryKeys: ['id'],
    result: [
      { id: 1, name: 'loom', linkedId: 10, price: 12 },
      { id: 2, name: 'shuttle', linkedId: 11, price: 9 },
      { id: 3, name: 'bobbin', linkedId: 12, price: 5 },
      { id: 4, name: 'spindle', linkedId: 13, price: 3 },
      { id: 5, name: 'warp', linkedId: 14, price: 7 },
    ],
    rowDiffs: [
      { change: RowChange.Same },
      { change: RowChange.Changed, was: new Map([[3, 8]]) },
      { change: RowChange.Removed },
      { change: RowChange.Added },
      { change: RowChange.Changed, was: new Map([[1, null]]) },
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    const row = (id: string) =>
      canvasElement.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
    const cell = (id: string, column: number) =>
      row(id)?.querySelectorAll<HTMLElement>('td')[column];

    await waitFor(() => expect(row('1')).not.toBeNull());
    expect(
      ['1', '2', '3', '4', '5'].map((id) => row(id)?.dataset.change)
    ).toEqual([undefined, 'changed', 'removed', 'added', 'changed']);

    const price = cell('2', 3);

    expect(getComputedStyle(price!, '::before').content).toBe('"8"');
    expect(getComputedStyle(cell('5', 1)!, '::before').content).toBe(
      '"(NULL)"'
    );
    expect(cell('2', 2)?.dataset.was).toBeUndefined();
    expect(getComputedStyle(cell('4', 0)!).boxShadow).toContain('inset');
    expect(getComputedStyle(cell('1', 0)!).boxShadow).toBe('none');
    expect(
      getComputedStyle(cell('3', 1)!.firstElementChild!).textDecorationLine
    ).toBe('line-through');

    await userEvent.dblClick(cell('3', 1)!);

    const reason = await within(document.body).findByText(
      'Read-only: this row is no longer in the result, shown to compare with the one kept.'
    );

    // the modal fades in
    await waitFor(() => expect(reason).toBeVisible());
  },
};

export const WithoutPrimaryKey: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(50, 8),
  },
};

function SortableGrid(args: ComponentProps<typeof TableGrid<ResultRow>>) {
  const sortingAtom = useCreateAtom<SortingState>([{ id: 'id', desc: false }]);

  useEffect(() => {
    const sorts = sortingAtom.subscribe(action('sorting'));

    return () => sorts.unsubscribe();
  }, [sortingAtom]);

  return <TableGrid {...args} sortingAtom={sortingAtom} />;
}

// the rows stay as they are: the order is the server's to apply, the grid only marks it
export const Sortable: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(100, 8),
    primaryKeys: ['id'],
  },
  render: (args) => <SortableGrid {...args} />,
};

// `onFilterChange` is what adds the filter to the secondary click: right-click
// a cell to get the filter menu. Try a number, a string, a date and a NULL
// `payload` — each offers a different literal, and NULL offers none but
// `IS (NOT) NULL`.
export const WithFilterContextMenu: Story = {
  decorators: [
    (Story) => {
      stubClipboard('lorem-2');

      return <Story />;
    },
  ],
  args: {
    fields: makeFields(8),
    result: makeRows(100, 8),
    primaryKeys: ['id'],
    onFilterChange: (where) => {
      action('onFilterChange')(where);
    },
  },
};

/**
 * What the server would answer a write with, for the types the story uses:
 * a number as a number, the rest (JSON included) as the text that was sent.
 */
function readBack(
  fields: Array<ResultField>,
  { column, newValue }: UpdateCellRequest
): unknown {
  if (newValue === null) {
    return null;
  }

  const kind = fields.find((field) => field.name === column)?.kind;

  if (kind === FieldKind.Number) {
    return Number(newValue);
  }

  return newValue;
}

/**
 * A grid whose writes land: `window.sql.updateCell` answers as the server
 * would, and the rows are held here as `TableLayout` holds them, so that the
 * written cell shows its new value — and the flash that marks the write.
 * Double-click a cell, change it, save; or right-click a nullable one and set
 * it to NULL.
 */
function EditableGrid(props: ComponentProps<typeof TableGrid>) {
  const { fields, result } = props;
  const [rows, setRows] = useState(result);

  useEffect(() => {
    window.sql = {
      ...window.sql,
      updateCell: async (request) => ({
        status: UpdateCellStatus.Updated,
        value: readBack(fields ?? [], request),
      }),
    };
  }, [fields]);

  return (
    <TableGrid
      {...props}
      result={rows}
      onValueUpdated={({ rowIndex, column }, value) => {
        const columnName = column.name;

        action('onValueUpdated')(rowIndex, columnName, value);
        setRows((previous) => {
          const row = previous?.[rowIndex];

          if (!previous || !row) {
            return previous;
          }

          const next = [...previous];
          next[rowIndex] = { ...row, [columnName]: value };

          return next;
        });
      }}
    />
  );
}

export const Editable: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(100, 8),
    primaryKeys: ['id'],
  },
  render: (args) => <EditableGrid {...args} />,
};

/** What `window.sql.selectLabels` answers: a title per row of `linkedTable`, some too long for the column. */
async function linkedTitles({ keys }: SelectLabelsRequest) {
  return {
    kind: FieldKind.String,
    labels: keys.map((key) => {
      const id = Number(key);

      return {
        key,
        label: `${WORDS[id % WORDS.length]} ${WORDS.slice(0, id % 5).join(' ')}`,
      };
    }),
  };
}

/** the grid of `TableLayout`, handed the labels of its rows */
function LabelledGrid(args: ComponentProps<typeof TableGrid<ResultRow>>) {
  const labels = useForeignKeyLabels(args.result, args.fields ?? [], false, {});

  return <TableGrid {...args} labels={labels} />;
}

/**
 * `linkedId` points at `linkedTable`: each key is followed by the title of its row, set flush left.
 * The column is narrow enough for the longer titles to be cut, never the key nor its arrow.
 */
export const WithForeignKeyLabels: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(100, 8),
    primaryKeys: ['id'],
    columnWidths: { linkedId: 180 },
  },
  render: (args) => <LabelledGrid {...args} />,
  beforeEach: () => {
    window.sql = { ...window.sql, selectLabels: linkedTitles };
  },
  play: async ({ canvasElement }) => {
    const labelled = await waitFor(() => {
      const spans = canvasElement.querySelectorAll<HTMLElement>('[data-label]');

      expect(spans.length).toBeGreaterThan(0);

      return [...spans];
    });
    const [first] = labelled;
    const cell = first.closest('td');

    expect(getComputedStyle(first, '::after').content).toBe(
      `"${first.dataset.label}"`
    );
    expect(cell?.classList.contains('tg-num')).toBe(false);

    // the longest title overflows its cell: the ellipsis cuts it, the arrow stays inside the cell
    const cut = labelled.find((span) => span.scrollWidth > span.clientWidth);
    const arrow = cut?.closest('td')?.querySelector('a');

    expect(cut).toBeDefined();
    expect(arrow?.getBoundingClientRect().right).toBeLessThanOrEqual(
      cut?.closest('td')?.getBoundingClientRect().right ?? 0
    );

    // the tooltip of the cut cell shows what the cut hides
    await userEvent.hover(cut as HTMLElement);

    expect(cut?.title).toBe(`${cut?.textContent} ${cut?.dataset.label}`);
  },
};

function SelectableGrid(args: ComponentProps<typeof TableGrid<ResultRow>>) {
  const selectionAtom = useCreateAtom<RowSelectionState>({});

  return <TableGrid {...args} selectionAtom={selectionAtom} />;
}

/** the keys pointing at `items`: two at its `id`, one at its `name` */
const TO_ITEMS = [
  ['orders', 'item_id', 'id'],
  ['reviews', 'item_id', 'id'],
  ['labels', 'item_name', 'name'],
].map(([table, column, referencedColumn]) => ({
  constraintName: `fk_${table}_${column}`,
  table,
  column,
  referencedDatabase: 'mocked-db',
  referencedTable: 'items',
  referencedColumn,
}));

/** the counts the story was asked, in their order */
const askedCounts: Array<CountRowsRequest> = [];

/**
 * A cell other rows point at by its column draws arrows after its value, on every row:
 * they open the list of those keys, one key as several, counted once it opens.
 */
export const WithReferencingKeys: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(20, 8),
    primaryKeys: ['id'],
  },
  decorators: [
    (Story) => (
      <ForeignKeysContextProvider foreignKeys={TO_ITEMS} database="mocked-db">
        <Story />
      </ForeignKeysContextProvider>
    ),
  ],
  render: (args) => <SelectableGrid {...args} />,
  beforeEach: () => {
    askedCounts.length = 0;
    window.sql = {
      ...window.sql,
      countRows: async (request: CountRowsRequest) => {
        askedCounts.push(request);

        if (request.table === 'labels') {
          throw { name: 'Error', message: 'permission denied' };
        }

        return { orders: 2 }[request.table] ?? 0;
      },
    };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const name = canvas.getByText('dolor-2');
    const [list, single] = [
      ...(name.closest('tr')?.querySelectorAll('.tg-in') ?? []),
    ];
    const menuOf = async (heading: string): Promise<HTMLElement> =>
      (await page.findByText(heading)).closest('[role="menu"]') as HTMLElement;

    // drawn on a row neither selected nor under the pointer, after the value
    expect(getComputedStyle(list).visibility).toBe('visible');
    expect(single.closest('td')?.lastElementChild).toBe(single);
    expect(askedCounts).toEqual([]);

    await userEvent.click(name);

    // one key at `name`: listed too, so the arrow says where it leads
    await userEvent.click(single);
    const labels = await menuOf('Pointing at items dolor-2');
    await waitFor(() =>
      expect(within(labels).getByRole('menuitem').textContent).toBe(
        'labels · item_name?'
      )
    );
    // the pointer over a refused count reaches its message, not the item's link
    const refused = within(labels).getByText('?');
    // once antd has placed and shown the menu
    await waitFor(() => {
      const box = refused.getBoundingClientRect();

      expect(
        document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2
        )
      ).toBe(refused);
    });
    expect(refused.title).toBe('permission denied');
    expect(
      new URL(
        within(labels).getByRole('link').getAttribute('href') ?? '',
        'http://app'
      ).searchParams.get('where')
    ).toBe("`item_name` = 'dolor-2'");

    // two at `id`
    await userEvent.click(list);
    const items = await menuOf('Pointing at items 3');
    await waitFor(() =>
      expect(
        within(items)
          .getAllByRole('menuitem')
          .map(({ textContent }) => textContent)
      ).toEqual(['orders · item_id2', 'reviews · item_id0'])
    );
    expect(
      within(items).getByText('reviews').closest('[role="menuitem"]')
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      askedCounts.map(({ table, key }) => `${table} ${key[0].value}`)
    ).toEqual(['labels dolor-2', 'orders 3', 'reviews 3']);
    // the arrows select nothing: the cell clicked first stays the selected one
    expect(name.closest('td')).toHaveAttribute('data-selected');
    expect(list.closest('td')).not.toHaveAttribute('data-selected');
  },
};

/** On a self-join, the arrows of each side count and open the rows pointing at its own row. */
export const WithReferencingKeysOnSelfJoin: Story = {
  args: {
    // `SELECT p.id, c.id FROM items c JOIN items p ON p.id = c.parent_id`
    fields: [
      makeField('id', FieldKind.Number),
      makeField('id', FieldKind.Number),
    ],
    result: [[1, 2]] as unknown as Array<ResultRow>,
    rowsAsArray: true,
  },
  decorators: WithReferencingKeys.decorators,
  render: (args) => <SelectableGrid {...args} />,
  beforeEach: WithReferencingKeys.beforeEach,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const child = within(canvasElement).getByText('2').closest('td');

    await userEvent.click(child?.querySelector('.tg-in') as HTMLElement);
    const items = (await page.findByText('Pointing at items 2')).closest(
      '[role="menu"]'
    ) as HTMLElement;
    const orders = await within(items).findByRole('link', { name: /orders/ });

    expect(
      new URL(orders.getAttribute('href') ?? '', 'http://app').searchParams.get(
        'where'
      )
    ).toBe('`item_id` = 2');
    expect(askedCounts.map(({ key }) => key[0].value)).toEqual([2, 2]);
  },
};

/**
 * Click a cell, then the arrows move it, Shift+↑ and Shift+↓ select the rows
 * from there: the grid scrolls the least that shows the whole cell, below the
 * heads and past the pinned key.
 */
export const Selectable: Story = {
  args: {
    fields: makeFields(20),
    result: makeRows(100, 20),
    primaryKeys: ['id'],
  },
  render: (args) => <SelectableGrid {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const grid = canvasElement.querySelector<HTMLElement>('[tabindex="0"]');
    const head = grid?.querySelector('thead');

    if (!grid || !head) {
      throw new Error('No selectable grid');
    }

    /** how far the row sits inside the part of the grid the heads leave visible */
    const placeOf = (name: string): { top: number; bottom: number } => {
      const row = canvas.getByText(name).closest('tr');

      if (!row) {
        throw new Error(`No row "${name}"`);
      }

      const { top, bottom } = row.getBoundingClientRect();

      return {
        top: top - head.getBoundingClientRect().bottom,
        bottom: grid.getBoundingClientRect().top + grid.clientHeight - bottom,
      };
    };

    /** the cells whose frame tells them from the row under the pointer */
    const framedCells = (): Array<HTMLTableCellElement> =>
      [...grid.querySelectorAll('td')].filter(
        (cell) => getComputedStyle(cell).boxShadow !== 'none'
      );

    await userEvent.click(canvas.getByText('lorem-0'));

    // Dracula's base05
    expect(
      framedCells().map((cell) => getComputedStyle(cell).boxShadow)
    ).toEqual(['rgb(248, 248, 242) 0px 0px 0px 1px inset']);

    await userEvent.keyboard('{ArrowDown>40/}');

    // the row just came into view: whole, against the bottom edge
    await waitFor(() => expect(placeOf('lorem-40').bottom).toBeCloseTo(0, 0));
    expect(placeOf('lorem-40').top).toBeGreaterThan(0);
    expect(grid.querySelectorAll('td[data-selected]')).toHaveLength(1);

    await userEvent.keyboard('{ArrowUp>40/}');

    // whole again, against the heads
    await waitFor(() => expect(placeOf('lorem-0').top).toBeCloseTo(0, 0));

    const selectedCell = (): DOMRect => {
      const cell = grid.querySelector('td[data-selected]');

      if (!cell) {
        throw new Error('No selected cell');
      }

      return cell.getBoundingClientRect();
    };

    await userEvent.keyboard('{ArrowRight>19/}');

    // the last column, whole, against the right edge
    expect(grid.scrollLeft).toBeGreaterThan(0);
    expect(selectedCell().right).toBeCloseTo(
      grid.getBoundingClientRect().left + grid.clientWidth,
      0
    );

    await userEvent.keyboard('{ArrowLeft>18/}');

    // the second column, whole, against the pinned key
    const pinnedKey = grid.querySelector('td.tg-pinned');
    expect(selectedCell().left).toBeCloseTo(
      pinnedKey?.getBoundingClientRect().right ?? Number.NaN,
      0
    );

    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');

    // selected rows keep their fill only
    expect(grid.querySelectorAll('tr[data-selected]')).toHaveLength(2);
    expect(framedCells()).toHaveLength(0);
  },
};

function DraggableGrid(args: ComponentProps<typeof TableGrid<ResultRow>>) {
  const [displayAfter, setDisplayAfter] = useState<DisplayAfterByColumn>({});
  const allFields = args.fields ?? [];
  const names = allFields.map((field) => field.name);
  const primaryKeys = args.primaryKeys ?? [];
  const moveTo = (column: string, gap: number) =>
    moveColumn(names, displayAfter, primaryKeys, column, gap);
  const columnDrop: ColumnDrop = {
    accepts: (column, gap) => moveTo(column, gap) !== null,
    drop: (column, gap) => {
      const changes = moveTo(column, gap);

      action('columnsMoved')(changes);
      setDisplayAfter((previous) => {
        const next = { ...previous };

        for (const [name, after] of Object.entries(changes ?? {})) {
          if (after === null) {
            delete next[name];
          } else {
            next[name] = after;
          }
        }

        return next;
      });
    },
  };
  const fields = shownColumnOrder(names, displayAfter, primaryKeys).flatMap(
    (name) => allFields.filter((field) => field.name === name)
  );

  return <TableGrid {...args} fields={fields} columnDrop={columnDrop} />;
}

/** Dispatches a drag event and returns it, `defaultPrevented` telling an accepted place. */
function fire(type: string, target: HTMLElement, clientX = 0): DragEvent {
  const event = new DragEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    dataTransfer: new DataTransfer(),
  });

  target.dispatchEvent(event);

  return event;
}

/**
 * Drag a head to another place: a rule shows where it lands, the pinned key
 * stays first, and a drop before it is refused.
 */
export const ColumnDrag: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(50, 8),
    primaryKeys: ['id'],
  },
  render: (args) => <DraggableGrid {...args} />,
  play: async ({ canvasElement }) => {
    const table = canvasElement.querySelector('table');
    const rule = table?.parentElement?.nextElementSibling;

    if (!table || !(rule instanceof HTMLElement)) {
      throw new Error('No grid with a drop rule');
    }

    const heads = (): Array<HTMLElement> => [
      ...table.querySelectorAll<HTMLElement>('thead th[data-column-head]'),
    ];
    const head = (name: string): HTMLElement => {
      const found = heads().find((th) => th.textContent === name);

      if (!found) {
        throw new Error(`No head "${name}"`);
      }

      return found;
    };
    const order = (): string =>
      heads()
        .map((th) => th.textContent)
        .join(' ');

    expect(head('id').draggable).toBe(false);

    const scroller = table.parentElement;

    if (!scroller) {
      throw new Error('No scrolling grid');
    }

    scroller.scrollTop = 200;
    fire('dragstart', head('price'));
    await waitFor(() => expect(head('price')).toHaveAttribute('data-dragged'));

    // as Chromium's autoscroll does along the heads: the rows stay put
    scroller.scrollTop = 0;
    await waitFor(() => expect(scroller.scrollTop).toBe(200));

    // just past the left edge of `name`: the gap after the pinned key
    const afterKey = head('name').getBoundingClientRect().left + 2;
    expect(fire('dragover', head('quantity'), afterKey).defaultPrevented).toBe(
      true
    );
    expect(rule.hidden).toBe(false);
    expect(rule.getBoundingClientRect().left).toBeCloseTo(afterKey - 3, 0);

    fire('drop', head('quantity'), afterKey);
    // the drop ends the drag by itself: without a `dragend`, the rows would stay held
    expect(rule.hidden).toBe(true);
    expect(head('price')).not.toHaveAttribute('data-dragged');
    fire('dragend', head('price'));

    await waitFor(() =>
      expect(order()).toBe(
        'id price name linkedId createdAt payload description quantity'
      )
    );

    scroller.scrollTop = 0;
    await waitFor(() => expect(scroller.scrollTop).toBe(0));

    // before the pinned key: refused, so no drop follows
    fire('dragstart', head('quantity'));
    const beforeKey = head('id').getBoundingClientRect().left + 2;
    expect(fire('dragover', head('name'), beforeKey).defaultPrevented).toBe(
      false
    );
    expect(rule.hidden).toBe(true);
    fire('dragend', head('quantity'));
  },
};

// narrower than the columns, as a split window leaves it
const NarrowBody = styled(RegionBody)`
  width: 560px;
`;

/**
 * A place out of sight is marked at the edge of the grid: drawn where it is,
 * the rule would be hidden, or make the region around the grid scroll.
 */
export const ColumnDragAtTheEdges: Story = {
  args: {
    fields: makeFields(8),
    result: makeRows(50, 8),
  },
  render: (args) => (
    <NarrowBody>
      <DraggableGrid {...args} />
    </NarrowBody>
  ),
  play: async ({ canvas }) => {
    const head = (name: string): HTMLElement =>
      canvas.getByRole('columnheader', { name });
    const scroller = head('price').closest('table')?.parentElement;
    const rule = scroller?.nextElementSibling;

    if (!scroller || !(rule instanceof HTMLElement)) {
      throw new Error('No grid with a drop rule');
    }

    const grid = scroller.getBoundingClientRect();

    fire('dragstart', head('price'));

    // after the last column, past the right edge
    const last = head('quantity');
    fire('dragover', last, last.getBoundingClientRect().right - 2);
    expect(rule.hidden).toBe(false);
    expect(rule.getBoundingClientRect().right).toBeLessThanOrEqual(grid.right);

    // before a column cut by the left edge, with no pinned key to stop at
    const cut = head('name');
    scroller.scrollLeft = cut.offsetLeft + 40;
    expect(cut.getBoundingClientRect().left).toBeLessThan(grid.left);
    fire('dragover', cut, grid.left + 2);
    expect(rule.hidden).toBe(false);
    expect(rule.getBoundingClientRect().left).toBeGreaterThanOrEqual(grid.left);

    fire('dragend', head('price'));
  },
};
