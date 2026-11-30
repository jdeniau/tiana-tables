import { useRef } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCreateAtom } from '@tanstack/react-store';
import type { RowSelectionState } from '@tanstack/react-table';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import connectionDecorator from '../../../../.storybook/decorators/connectionDecorator';
import reactRouterDecorator from '../../../../.storybook/decorators/reactRouterDecorator';
import type { DisplayAfterByTable } from '../../../configuration/columnOrder';
import { AllColumnsContextProvider } from '../../../contexts/AllColumnsContext';
import { DatabaseContext } from '../../../contexts/DatabaseContext';
import { ForeignKeysContextProvider } from '../../../contexts/ForeignKeysContext';
import type { ColumnDetail } from '../../../sql/dialect/metadata';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import type { SelectLabelsRequest } from '../../../sql/selectLabels';
import type { ResultRow } from '../../../sql/types';
import {
  Region,
  RegionBody,
  RegionGroup,
  RegionHeader,
  RegionName,
} from '../Style/Region';
import TableGrid, { type TableGridHandle } from '../TableGrid';
import { NO_CURSOR, type RowCursor } from '../gridSelectionGesture';
import { useForeignKeyLabels } from '../useForeignKeyLabels';
import { WithRowDetailPanel } from './RowDetailPanel';

const field = (name: string, kind: FieldKind): ResultField => ({
  name,
  kind,
  table: 'comment',
});

// wide enough that the grid scrolls sideways in any window
const FIELDS: Array<ResultField> = [
  field('content', FieldKind.Text),
  field('id', FieldKind.Number),
  field('status', FieldKind.String),
  field('article_id', FieldKind.Number),
  field('user_id', FieldKind.Number),
  field('parent_id', FieldKind.Number),
  field('upvotes', FieldKind.Number),
  field('downvotes', FieldKind.Number),
  field('posted_at', FieldKind.DateTime),
  field('moderated_at', FieldKind.DateTime),
  field('moderated_by', FieldKind.Number),
  field('meta', FieldKind.Json),
];

const LONG =
  'I do not understand why the article leaves out the report of the regional audit office, published in March. It puts the overrun of the tramway at 38 million, which the council admitted.\n\nThanks for the map of the stations though, very clear.';

const ROWS: Array<ResultRow> = Array.from({ length: 40 }, (_, index) => ({
  id: 1201 + index,
  content: index === 2 ? LONG : `Comment number ${index + 1}`,
  status: index % 5 === 4 ? 'hidden' : 'published',
  article_id: 12 + Math.floor(index / 3),
  user_id: index % 4 === 3 ? null : 40 + index,
  parent_id: index % 3 === 0 ? null : 1200 + index,
  upvotes: (index * 7) % 31,
  downvotes: (index * 3) % 5,
  posted_at: `2026-10-19 ${String(8 + Math.floor(index / 4)).padStart(2, '0')}:${String((index * 13) % 60).padStart(2, '0')}:00`,
  moderated_at: null,
  moderated_by: null,
  meta: `{"client": "web", "index": ${index}}`,
}));

/** the table `article_id` points at: its title names its rows */
const ARTICLE_COLUMNS: Array<ColumnDetail> = ['id', 'title'].map((name) => ({
  table: 'article',
  name,
  nullable: false,
  generated: false,
  binary: false,
  hasJsonType: false,
  allowedValues: [],
  multiValued: false,
}));

/** What `window.sql.selectLabels` answers: a title per article. */
async function articleTitles({ keys }: SelectLabelsRequest) {
  return {
    kind: FieldKind.String,
    labels: keys.map((key) => ({ key, label: `Article ${key}` })),
  };
}

function RowDetailPanelDemo({
  rows,
  fields,
  primaryKeys,
  displayAfterByTable,
}: {
  rows: Array<ResultRow>;
  fields: Array<ResultField>;
  primaryKeys?: Array<string>;
  /** given, the foreign keys show their labels, as on a table page */
  displayAfterByTable?: DisplayAfterByTable;
}) {
  const selectionAtom = useCreateAtom<RowSelectionState>({});
  const cursorAtom = useCreateAtom<RowCursor>(NO_CURSOR);
  const panelOpenAtom = useCreateAtom(false);
  const gridRef = useRef<TableGridHandle>(null);
  const labels = useForeignKeyLabels(rows, fields, false, displayAfterByTable);

  return (
    <WithRowDetailPanel
      rows={rows}
      fields={fields}
      primaryKeys={primaryKeys}
      rowsAsArray={false}
      selectionAtom={selectionAtom}
      cursorAtom={cursorAtom}
      panelOpenAtom={panelOpenAtom}
      labels={labels}
      gridRef={gridRef}
    >
      <Region>
        <RegionHeader>
          <RegionGroup>
            <RegionName>comment</RegionName>
          </RegionGroup>
        </RegionHeader>
        <RegionBody>
          <TableGrid
            fields={fields}
            result={rows}
            primaryKeys={primaryKeys}
            selectionAtom={selectionAtom}
            cursorAtom={cursorAtom}
            panelOpenAtom={panelOpenAtom}
            labels={labels}
            ref={gridRef}
          />
        </RegionBody>
      </Region>
    </WithRowDetailPanel>
  );
}

const meta: Meta<typeof RowDetailPanelDemo> = {
  component: RowDetailPanelDemo,
  decorators: [
    reactRouterDecorator,
    connectionDecorator,
    (Story) => (
      <DatabaseContext value={{ database: 'shop', setDatabase: () => {} }}>
        <ForeignKeysContextProvider
          foreignKeys={[
            {
              constraintName: 'fk_comment_article',
              table: 'comment',
              column: 'article_id',
              referencedDatabase: 'shop',
              referencedTable: 'article',
              referencedColumn: 'id',
            },
          ]}
          database="shop"
        >
          <AllColumnsContextProvider allColumns={ARTICLE_COLUMNS}>
            <div style={{ height: '90vh', display: 'flex' }}>
              <Story />
            </div>
          </AllColumnsContextProvider>
        </ForeignKeysContextProvider>
      </DatabaseContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof RowDetailPanelDemo>;

/** the eyes of the rows, in view however wide the columns */
function eyes(canvasElement: HTMLElement): Array<HTMLButtonElement> {
  return [
    ...canvasElement.querySelectorAll<HTMLButtonElement>(
      'button[aria-pressed]'
    ),
  ].filter((button) => button.closest('tr'));
}

function panel(canvasElement: HTMLElement): HTMLElement | null {
  return canvasElement.querySelector('aside');
}

/**
 * The eye of a row opens it beside the grid, ↓ moves the row shown, a chip
 * switches between the selected rows, and Escape closes the panel with the selection.
 */
export const Table: Story = {
  args: { rows: ROWS, fields: FIELDS, primaryKeys: ['id'] },
  play: async ({ canvasElement }) => {
    const scroller = canvasElement.querySelector<HTMLElement>('[tabindex="0"]');

    if (!scroller) {
      throw new Error('No selectable grid');
    }

    // the columns overflow, and the eye stays in view
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
    const third = eyes(canvasElement)[2];
    expect(third.getBoundingClientRect().right).toBeLessThanOrEqual(
      scroller.getBoundingClientRect().left + scroller.clientWidth
    );

    await userEvent.click(third);

    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    const aside = within(panel(canvasElement) as HTMLElement);
    // the key leads, whatever the order of the fields
    expect(aside.getByText('id = 1203 · 3 / 40')).toBeTruthy();
    expect(aside.getByText(/regional audit office/)).toBeTruthy();
    expect(third.getAttribute('aria-pressed')).toBe('true');

    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(aside.getByText('id = 1204 · 4 / 40')).toBeTruthy()
    );

    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await waitFor(() =>
      expect(aside.getByText('2 selected rows')).toBeTruthy()
    );
    await userEvent.click(aside.getByRole('button', { name: '1204' }));
    await waitFor(() =>
      expect(aside.getByText('id = 1204 · 4 / 40')).toBeTruthy()
    );

    await userEvent.type(aside.getByLabelText('Column or value…'), 'vote');
    expect(aside.getByText('upvotes')).toBeTruthy();
    expect(aside.queryByText('status')).toBeNull();

    // a click in the grid selects its row alone, and gives the grid the keys back
    await userEvent.click(within(scroller).getByText('Comment number 6'));
    await waitFor(() =>
      expect(aside.getByText(/^id = 1206 · 6 \/ 40/)).toBeTruthy()
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel(canvasElement)).toBeNull());
  },
};

/** Without a key, a row is named by its position. */
export const WithoutPrimaryKey: Story = {
  args: { rows: ROWS, fields: FIELDS },
  play: async ({ canvasElement }) => {
    await userEvent.click(eyes(canvasElement)[0]);

    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    expect(
      within(panel(canvasElement) as HTMLElement).getByText('1 / 40')
    ).toBeTruthy();

    await userEvent.click(eyes(canvasElement)[0]);
    await waitFor(() => expect(panel(canvasElement)).toBeNull());
  },
};

/** A foreign key shows the label of the row it points at after its value, as in the grid, and the filter finds it by that label. */
export const WithForeignKeyLabels: Story = {
  args: {
    rows: ROWS,
    fields: FIELDS,
    primaryKeys: ['id'],
    displayAfterByTable: {},
  },
  beforeEach: () => {
    window.sql = { ...window.sql, selectLabels: articleTitles };
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(eyes(canvasElement)[2]);

    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    const aside = within(panel(canvasElement) as HTMLElement);
    const key = aside.getByText('12');

    await waitFor(() =>
      expect(getComputedStyle(key, '::after').content).toBe('"Article 12"')
    );
    // drawn by CSS, so that a selection of the key leaves it out
    expect(key.textContent).toBe('12');

    await userEvent.type(
      aside.getByLabelText('Column or value…'),
      'article 12'
    );
    expect(aside.getByText('article_id')).toBeTruthy();
    expect(aside.queryByText('id')).toBeNull();
    expect(aside.queryByText('content')).toBeNull();
  },
};

/** A double click on a field opens its detail, as on its cell, and a secondary click its menu, which acts on the field and its row alone. */
export const EditAndMenuOfAField: Story = {
  args: { rows: ROWS, fields: FIELDS, primaryKeys: ['id'] },
  beforeEach: () => {
    window.clipboard = { readText: async () => '', writeText: async () => {} };
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(eyes(canvasElement)[2]);
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');

    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    const aside = within(panel(canvasElement) as HTMLElement);
    await waitFor(() =>
      expect(aside.getByText('2 selected rows')).toBeTruthy()
    );
    const line = (name: string) =>
      aside.getByText(name).parentElement as HTMLElement;

    // two clicks on a button of the field stay two clicks on it
    await userEvent.dblClick(within(line('content')).getByRole('button'));
    expect(page.queryByRole('dialog')).toBeNull();

    await userEvent.dblClick(aside.getByText('Comment number 4'));
    const dialog = await page.findByRole('dialog');
    expect(within(dialog).getByText('content')).toBeTruthy();
    expect(dialog.querySelector('textarea')?.value).toBe('Comment number 4');

    // Escape closes the modal, not the panel under it
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    expect(aside.getByText('2 selected rows')).toBeTruthy();

    await userEvent.pointer({
      keys: '[MouseRight]',
      target: within(line('upvotes')).getByText('21'),
    });
    await page.findByRole('menuitem', { name: 'Copy value' });
    // the row of the field, not the selected rows
    expect(
      page.getAllByRole('menuitem').map(({ textContent }) => textContent)
    ).toEqual(['View…Enter / Double-click', 'Copy value', 'Copy row as']);
    expect(aside.getByText('2 selected rows')).toBeTruthy();
  },
};
