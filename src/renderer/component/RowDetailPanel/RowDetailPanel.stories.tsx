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
import type { CountRowsRequest } from '../../../sql/countRows';
import type { ColumnDetail } from '../../../sql/dialect/metadata';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import { tableField } from '../../../sql/resultField.testing';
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

const field = (name: string, kind: FieldKind): ResultField =>
  tableField('shop', 'comment', name, kind);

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
  rowsAsArray = false,
  displayAfterByTable,
}: {
  rows: Array<ResultRow>;
  fields: Array<ResultField>;
  primaryKeys?: Array<string>;
  rowsAsArray?: boolean;
  /** given, the foreign keys show their labels, as on a table page */
  displayAfterByTable?: DisplayAfterByTable;
}) {
  const selectionAtom = useCreateAtom<RowSelectionState>({});
  const cursorAtom = useCreateAtom<RowCursor>(NO_CURSOR);
  const panelOpenAtom = useCreateAtom(false);
  const gridRef = useRef<TableGridHandle>(null);
  const labels = useForeignKeyLabels(
    rows,
    fields,
    rowsAsArray,
    displayAfterByTable
  );

  return (
    <WithRowDetailPanel
      rows={rows}
      fields={fields}
      primaryKeys={primaryKeys}
      rowsAsArray={rowsAsArray}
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
            rowsAsArray={rowsAsArray}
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
    // no key points at these rows: no switch
    expect(aside.queryByText('References')).toBeNull();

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

const CATEGORIES: Array<ResultRow> = [
  { id: 1, nom: 'Actualité', couleur: '#b45f4d' },
  { id: 2, nom: 'Culture', couleur: '#8a5fa8' },
];

const CATEGORIE_FIELDS: Array<ResultField> = [
  tableField('shop', 'categorie', 'id', FieldKind.Number),
  tableField('shop', 'categorie', 'nom', FieldKind.String),
  tableField('shop', 'categorie', 'couleur', FieldKind.String),
];

/** A colour has its swatch in the panel, as in the grid. */
export const WithColor: Story = {
  args: { rows: CATEGORIES, fields: CATEGORIE_FIELDS, primaryKeys: ['id'] },
  play: async ({ canvasElement }) => {
    await userEvent.click(eyes(canvasElement)[1]);

    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    const aside = within(panel(canvasElement) as HTMLElement);

    expect(
      getComputedStyle(aside.getByText('#8a5fa8'), '::before').backgroundColor
    ).toBe('rgb(138, 95, 168)');
    expect(
      getComputedStyle(aside.getByText('Culture'), '::before').content
    ).toBe('none');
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
    ).toEqual(['View…Double-click', 'Copy value', 'Copy row as']);
    expect(aside.getByText('2 selected rows')).toBeTruthy();
  },
};

const AUTEURS: Array<ResultRow> = [
  'Lemoine',
  'Gauthier',
  'Mathieu',
  'Laurent',
  'Fernandez',
  'Roux',
].map((nom, index) => ({ id: index + 1, nom }));

const AUTEUR_FIELDS: Array<ResultField> = [
  tableField('shop', 'auteur', 'id', FieldKind.Number),
  tableField('shop', 'auteur', 'nom', FieldKind.String),
];

/** The four keys pointing at `auteur` on the dev dataset. */
const TO_AUTEUR = [
  ['article', 'auteur_id'],
  ['article_revision', 'auteur_id'],
  ['commentaire', 'modere_par'],
  ['media', 'auteur_id'],
].map(([table, column]) => ({
  constraintName: `fk_${table}_${column}`,
  table,
  column,
  referencedDatabase: 'shop',
  referencedTable: 'auteur',
  referencedColumn: 'id',
}));

/** the counts the story was asked, in their order */
const asked: Array<CountRowsRequest> = [];

/** What `window.sql.countRows` answers: author 4 has 4 articles, the others 1. */
async function countRows(request: CountRowsRequest): Promise<number> {
  asked.push(request);

  if (request.table === 'commentaire') {
    throw {
      name: 'Error',
      message:
        "SELECT command denied to user 'reader'@'localhost' for table 'commentaire'",
    };
  }

  const [{ value }] = request.key;

  return (
    { article: value === 4 ? 4 : 1, article_revision: 9 }[request.table] ?? 0
  );
}

/**
 * The keys pointing at the row, in the panel's References view and counted only there:
 * a key with no row is greyed without a link, a refused count is a `?`, and ↓ held counts no row it crosses.
 */
export const ReferencedBy: Story = {
  args: { rows: AUTEURS, fields: AUTEUR_FIELDS, primaryKeys: ['id'] },
  decorators: [
    (Story) => (
      <ForeignKeysContextProvider foreignKeys={TO_AUTEUR} database="shop">
        <Story />
      </ForeignKeysContextProvider>
    ),
  ],
  beforeEach: () => {
    asked.length = 0;
    window.sql = { ...window.sql, countRows };
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(eyes(canvasElement)[3]);

    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    const aside = within(panel(canvasElement) as HTMLElement);

    // the fields first, which count nothing, even once the row settled
    expect(aside.getByText('Laurent')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(asked).toEqual([]);

    await userEvent.click(aside.getByText('References'));
    const section = within(
      aside.getByRole('region', { name: 'Referenced by' })
    );
    const line = (table: string) =>
      section.getByText(table).closest('a, div') as HTMLElement;
    const articles = (count: string) =>
      expect(line('article').textContent).toBe(`article · auteur_id${count}`);

    await waitFor(() => articles('4'));
    expect(line('article_revision').textContent).toBe(
      'article_revision · auteur_id9'
    );
    const href = line('article').getAttribute('href') ?? '';
    expect(new URL(href, 'http://app').searchParams.get('where')).toBe(
      '`auteur_id` = 4'
    );

    // known empty: nothing to open
    expect(line('media').tagName).toBe('DIV');
    expect(line('media').textContent).toBe('media · auteur_id0');

    // refused, its rows may still be readable on their page
    expect(line('commentaire').tagName).toBe('A');
    expect(within(line('commentaire')).getByText('?').title).toMatch(
      /command denied/
    );

    // the switch keeps the keys until the grid is clicked again
    const grid = canvasElement.querySelector<HTMLElement>('[tabindex="0"]');
    await userEvent.click(within(grid as HTMLElement).getByText('Laurent'));

    // the row opened is counted at once, those ↓ crosses only once it stops
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await waitFor(() => articles('1'));
    expect(
      asked
        .filter(({ table }) => table === 'article')
        .map(({ key }) => key[0].value)
    ).toEqual([4, 6]);
  },
};

/** The keys pointing at `categorie` on the dev dataset, one of them from `categorie` itself. */
const TO_CATEGORIE = [
  ['article', 'categorie_id'],
  ['categorie', 'parent_id'],
].map(([table, column]) => ({
  constraintName: `fk_${table}_${column}`,
  table,
  column,
  referencedDatabase: 'shop',
  referencedTable: 'categorie',
  referencedColumn: 'id',
}));

/** On a self-join, a list per side, each headed by the row its keys point at. */
export const ReferencedByOnSelfJoin: Story = {
  args: {
    // `SELECT p.id, p.nom, c.id, c.nom FROM categorie c JOIN categorie p ON p.id = c.parent_id`
    rows: [[1, 'Actualité', 2, 'Politique']] as unknown as Array<ResultRow>,
    fields: ['id', 'nom', 'id', 'nom'].map((name) =>
      tableField(
        'shop',
        'categorie',
        name,
        name === 'id' ? FieldKind.Number : FieldKind.String
      )
    ),
    rowsAsArray: true,
  },
  decorators: [
    (Story) => (
      <ForeignKeysContextProvider foreignKeys={TO_CATEGORIE} database="shop">
        <Story />
      </ForeignKeysContextProvider>
    ),
  ],
  beforeEach: ReferencedBy.beforeEach,
  play: async ({ canvasElement }) => {
    await userEvent.click(eyes(canvasElement)[0]);
    await waitFor(() => expect(panel(canvasElement)).not.toBeNull());
    const aside = within(panel(canvasElement) as HTMLElement);

    await userEvent.click(aside.getByText('References'));

    for (const id of [1, 2]) {
      const section = within(
        aside.getByRole('region', { name: `Pointing at categorie ${id}` })
      );
      const href =
        section.getByText('article').closest('a')?.getAttribute('href') ?? '';

      expect(new URL(href, 'http://app').searchParams.get('where')).toBe(
        `\`categorie_id\` = ${id}`
      );
    }
  },
};
