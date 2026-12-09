import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import connectionDecorator from '../../../../../.storybook/decorators/connectionDecorator';
import reactRouterDecorator from '../../../../../.storybook/decorators/reactRouterDecorator';
import { AllColumnsContextProvider } from '../../../../contexts/AllColumnsContext';
import { DatabaseContext } from '../../../../contexts/DatabaseContext';
import { ForeignKeysContextProvider } from '../../../../contexts/ForeignKeysContext';
import type { ColumnDetail } from '../../../../sql/dialect/metadata';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import { tableField } from '../../../../sql/resultField.testing';
import type { SelectLabelsRequest } from '../../../../sql/selectLabels';
import type { SqlError } from '../../../../sql/sqlError';
import type { ResultRow, WriteResult } from '../../../../sql/types';
import RawSqlResult, { StatementOutcome } from './RowDataPacketResult';

const FIELDS: Array<ResultField> = [
  tableField('db', 'employe', 'id', FieldKind.Number),
  tableField('db', 'employe', 'name', FieldKind.String),
];

const ROWS = [
  { id: 1, name: 'Ada' },
  { id: 2, name: 'Grace' },
  { id: 3, name: 'Margaret' },
] as Array<ResultRow>;

const WRITTEN: WriteResult = { affectedRows: 3, insertId: 42 };

const ERROR: SqlError = {
  name: 'Error',
  message: "Table 'shop.nope' doesn't exist",
  kind: 'sql',
  code: 'ER_NO_SUCH_TABLE',
  errno: 1146,
  sqlState: '42S02',
};

const SELECT: StatementOutcome = {
  sql: 'SELECT id, name FROM employe LIMIT 10;',
  result: [ROWS, FIELDS],
  hasLimit: true,
  durationMs: 42,
};

const UPDATE: StatementOutcome = {
  sql: "UPDATE employe SET name = 'Ada Lovelace' WHERE id = 1;",
  result: [WRITTEN, []],
  hasLimit: false,
  durationMs: 7,
};

const FAILED: StatementOutcome = {
  sql: 'SELECT * FROM nope;',
  error: ERROR,
};

function ranWith(outcomes: Array<StatementOutcome>) {
  return { data: { outcomes }, submitting: false };
}

const meta: Meta<typeof RawSqlResult> = {
  component: RawSqlResult,
  decorators: [
    reactRouterDecorator,
    connectionDecorator,
    (Story) => (
      <ForeignKeysContextProvider foreignKeys={[]} database="db">
        <AllColumnsContextProvider allColumns={[]}>
          <div
            style={{ height: '90vh', display: 'flex', flexDirection: 'column' }}
          >
            <Story />
          </div>
        </AllColumnsContextProvider>
      </ForeignKeysContextProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof RawSqlResult>;

/** one statement: the result panel is the only thing on screen */
export const OneStatement: Story = {
  args: ranWith([SELECT]),
};

/** every statement of the editor: one tab each, named after the query */
export const SeveralStatements: Story = {
  args: ranWith([SELECT, UPDATE, SELECT]),
};

/** a run stops at the first error, and opens on it */
export const StoppedOnAnError: Story = {
  args: ranWith([SELECT, UPDATE, FAILED]),
};

/** an editor holding only comments has nothing to run */
export const NothingToRun: Story = {
  args: ranWith([]),
};

/** a column of `auteur`, the table the labels are read from */
const auteurColumn = (name: string): ColumnDetail => ({
  table: 'auteur',
  name,
  nullable: false,
  generated: false,
  binary: false,
  hasJsonType: false,
  allowedValues: [],
  multiValued: false,
});

/** a thousand articles, each by an author of its own: every page of a hundred rows asks its own keys */
const BY_AUTHOR: StatementOutcome = {
  sql: 'SELECT id, auteur_id FROM article;',
  result: [
    Array.from({ length: 1000 }, (_, index) => [
      index + 1,
      index + 1,
    ]) as unknown as Array<ResultRow>,
    [
      tableField('db', 'article', 'id', FieldKind.Number),
      tableField('db', 'article', 'auteur_id', FieldKind.Number),
    ],
  ],
  hasLimit: false,
  durationMs: 12,
};

/** the first key of each request for labels, in the order they were sent */
const askedPages: Array<unknown> = [];

/** the label after the key of a row, as the grid sets it */
const labelOfRow = (canvas: HTMLElement, index: number): string | undefined =>
  canvas.querySelector<HTMLElement>(`tr[data-row-id="${index}"] [data-label]`)
    ?.dataset.label;

/**
 * `auteur_id` is followed by the name of its author, as on the table page.
 * Only the pages of a hundred rows the grid has shown are asked, once the scroll stops, and a page seen again asks nothing.
 */
export const WithForeignKeyLabels: Story = {
  args: { ...ranWith([BY_AUTHOR]), rowsAsArray: true, displayAfterByTable: {} },
  decorators: [
    (Story) => (
      <DatabaseContext value={{ database: 'db', setDatabase: () => {} }}>
        <ForeignKeysContextProvider
          foreignKeys={[
            {
              constraintName: 'fk_article_auteur',
              table: 'article',
              column: 'auteur_id',
              referencedDatabase: 'db',
              referencedTable: 'auteur',
              referencedColumn: 'id',
            },
          ]}
          database="db"
        >
          <AllColumnsContextProvider
            allColumns={[auteurColumn('id'), auteurColumn('nom')]}
          >
            <Story />
          </AllColumnsContextProvider>
        </ForeignKeysContextProvider>
      </DatabaseContext>
    ),
  ],
  beforeEach: () => {
    askedPages.length = 0;
    window.sql = {
      ...window.sql,
      selectLabels: async ({ keys }: SelectLabelsRequest) => {
        askedPages.push(keys[0]);

        return {
          kind: FieldKind.String,
          labels: keys.map((key) => ({ key, label: `Auteur ${key}` })),
        };
      },
    };
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(labelOfRow(canvasElement, 0)).toBe('Auteur 1'));
    expect(askedPages).toEqual([1]);

    const scroller = canvasElement.querySelector('table')?.parentElement;
    const rowHeight =
      canvasElement.querySelector('tbody tr')?.getBoundingClientRect().height ??
      0;

    scroller?.scrollTo({ top: 500 * rowHeight });
    await waitFor(() =>
      expect(labelOfRow(canvasElement, 500)).toBe('Auteur 501')
    );
    expect(askedPages).toEqual([1, 501]);

    scroller?.scrollTo({ top: 0 });
    // past the 150 ms the grid waits for the scroll to stop
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(labelOfRow(canvasElement, 0)).toBe('Auteur 1');
    expect(askedPages).toEqual([1, 501]);
  },
};
