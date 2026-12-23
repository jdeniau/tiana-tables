import { type ComponentProps, useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import connectionDecorator from '../../../../../.storybook/decorators/connectionDecorator';
import reactRouterDecorator from '../../../../../.storybook/decorators/reactRouterDecorator';
import { AllColumnsContextProvider } from '../../../../contexts/AllColumnsContext';
import { DatabaseContext } from '../../../../contexts/DatabaseContext';
import {
  ForeignKeysContextProvider,
  useForeignKeysContext,
} from '../../../../contexts/ForeignKeysContext';
import { NotEditableReason } from '../../../../sql/columnEditing';
import type { ColumnDetail } from '../../../../sql/dialect/metadata';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import { tableField } from '../../../../sql/resultField.testing';
import type { SelectLabelsRequest } from '../../../../sql/selectLabels';
import type { SqlError } from '../../../../sql/sqlError';
import type { TableKeys } from '../../../../sql/tableKeys';
import type { ResultRow, WriteResult } from '../../../../sql/types';
import { UpdateCellStatus } from '../../../../sql/updateCell';
import RawSqlResult, {
  type AnsweredOutcome,
  type SqlActionReturnTypes,
  StatementOutcome,
} from './RowDataPacketResult';
import { patchRun } from './patchRun';

const RAN_AT = Temporal.Instant.from('2026-12-18T16:52:05Z');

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

/** a result nothing of which can be written */
const NO_TABLE_KEYS: TableKeys = {
  byTable: {},
  withoutTable: NotEditableReason.UnknownColumn,
  viewFields: [],
};

const SELECT: StatementOutcome = {
  sql: 'SELECT id, name FROM employe LIMIT 10;',
  result: [ROWS, FIELDS],
  hasLimit: true,
  durationMs: 42,
  ranAt: RAN_AT,
  tableKeys: NO_TABLE_KEYS,
};

const UPDATE: StatementOutcome = {
  sql: "UPDATE employe SET name = 'Ada Lovelace' WHERE id = 1;",
  result: [WRITTEN, []],
  hasLimit: false,
  durationMs: 7,
  ranAt: RAN_AT,
  tableKeys: NO_TABLE_KEYS,
};

const FAILED: StatementOutcome = {
  sql: 'SELECT * FROM nope;',
  error: ERROR,
};

const COUNT: StatementOutcome = {
  sql: 'SELECT count(*) AS total FROM employe;',
  result: [
    [{ total: 3 }] as Array<ResultRow>,
    [{ name: 'total', origin: null, kind: FieldKind.Number }],
  ],
  hasLimit: false,
  durationMs: 3,
  ranAt: RAN_AT,
  tableKeys: NO_TABLE_KEYS,
};

/** the statement an outcome answers, as the editor names it: the first of its text, without its `;` */
const statementOf = ({ sql }: StatementOutcome) => `0:${sql.replace(/;$/, '')}`;

/** a run of the editor, each statement run under an id of its own */
function runOf(
  outcomes: Array<StatementOutcome>,
  runId = 'run'
): SqlActionReturnTypes {
  const failed = outcomes.find(({ error }) => error);

  return {
    outcomes: outcomes.map((outcome, index) => ({
      ...outcome,
      statement: statementOf(outcome),
      runId: `${runId}/${index}`,
      kept: [],
    })),
    failedStatement: failed && statementOf(failed),
    runId,
  };
}

function ranWith(outcomes: Array<StatementOutcome>) {
  return { data: runOf(outcomes), submitting: false };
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
  args: ranWith([SELECT, UPDATE, COUNT]),
};

/** a run stops at the first error, and opens on it wherever the caret is */
export const StoppedOnAnError: Story = {
  args: {
    ...ranWith([SELECT, UPDATE, FAILED]),
    caretStatement: statementOf(SELECT),
  },
  play: async ({ canvas }) => {
    expect(canvas.getByRole('button', { current: true })).toHaveTextContent(
      'SELECT * FROM nope;'
    );
  },
};

/** a run without failure opens on the statement the caret is in */
export const OpensOnTheCaret: Story = {
  args: {
    ...ranWith([SELECT, COUNT, UPDATE]),
    caretStatement: statementOf(COUNT),
  },
  play: async ({ canvas }) => {
    expect(canvas.getByRole('button', { current: true })).toHaveTextContent(
      'SELECT count(*) AS total FROM employe;'
    );
  },
};

/** the result panel as the SQL page drives it: the caret moves between statements, runs go and answer */
function WithCaret(props: ComponentProps<typeof RawSqlResult>) {
  const [run, setRun] = useState(props.data);
  // the run on its way, shown once it answers
  const [pending, setPending] = useState<SqlActionReturnTypes>();
  const [caretStatement, setCaretStatement] = useState<string>();
  const statements = [SELECT, COUNT, UPDATE];

  return (
    <>
      <div>
        {statements.map((outcome) => (
          <button
            key={outcome.sql}
            type="button"
            onClick={() => setCaretStatement(statementOf(outcome))}
          >
            Caret on {outcome.sql}
          </button>
        ))}
        <button type="button" onClick={() => setCaretStatement('0:SELECT 1')}>
          Caret on a statement never run
        </button>
        <button
          type="button"
          onClick={() =>
            setPending(
              run && {
                outcomes: run.outcomes.with(
                  1,
                  runOf([COUNT], 'again').outcomes[0]
                ),
                runId: 'again',
              }
            )
          }
        >
          Run the count again
        </button>
        <button
          type="button"
          onClick={() => setPending(runOf([SELECT, COUNT, FAILED], 'failed'))}
        >
          Run them all, stopping at an error
        </button>
        <button
          type="button"
          onClick={() => {
            setRun(pending);
            setPending(undefined);
          }}
        >
          The run answers
        </button>
      </div>
      <RawSqlResult
        {...props}
        data={run}
        submitting={pending !== undefined}
        caretStatement={caretStatement}
      />
    </>
  );
}

/**
 * The tab follows the caret onto a statement that has a result, and stays where it is on one that has none.
 * A statement run again starts afresh, the others keep their grid and the rows selected in them.
 * A run that fails opens on its failure, until the caret reaches another statement.
 */
export const FollowsTheCaret: Story = {
  args: ranWith([SELECT, COUNT]),
  render: (args) => <WithCaret {...args} />,
  play: async ({ canvas }) => {
    const shownTab = () => canvas.getByRole('button', { current: true });

    await userEvent.click(
      canvas.getByRole('button', { name: /Caret on SELECT count/ })
    );
    expect(shownTab()).toHaveTextContent('SELECT count(*)');

    await userEvent.click(
      canvas.getByRole('button', { name: /Caret on a statement never run/ })
    );
    expect(shownTab()).toHaveTextContent('SELECT count(*)');

    await userEvent.click(
      canvas.getByRole('button', { name: /Caret on SELECT id, name/ })
    );
    expect(shownTab()).toHaveTextContent('SELECT id, name');

    // a row selected in the first result: Shift selects from the last click
    const user = userEvent.setup();
    await user.click(canvas.getByText('Grace'));
    await user.keyboard('{Shift>}');
    await user.click(canvas.getByText('Grace'));
    await user.keyboard('{/Shift}');
    expect(canvas.getByText(/^1 row \/ 3 rows/)).toBeInTheDocument();

    const grid = canvas.getByText('Grace').closest('table');
    await userEvent.click(
      canvas.getByRole('button', { name: 'Run the count again' })
    );
    // the loading grid hides the results while it runs
    expect(grid).not.toBeVisible();

    await userEvent.click(
      canvas.getByRole('button', { name: 'The run answers' })
    );
    expect(canvas.getByText('Grace').closest('table')).toBe(grid);
    expect(canvas.getByText(/^1 row \/ 3 rows/)).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Run them all, stopping at an error' })
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'The run answers' })
    );
    expect(shownTab()).toHaveTextContent('SELECT * FROM nope;');

    await userEvent.click(
      canvas.getByRole('button', { name: /Caret on SELECT count/ })
    );
    expect(shownTab()).toHaveTextContent('SELECT count(*)');
  },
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
  ranAt: RAN_AT,
  tableKeys: NO_TABLE_KEYS,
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

/** an article per tag it holds: article 1 shows on two rows */
const BY_TAG: StatementOutcome = {
  sql: 'SELECT a.id, a.chapo, t.nom AS tag FROM article a JOIN article_tag at ON at.article_id = a.id JOIN tag t ON t.id = at.tag_id;',
  result: [
    [
      [1, 'Un fil', 'presse'],
      [2, 'Une trame', 'presse'],
      [1, 'Un fil', 'tissu'],
    ] as unknown as Array<ResultRow>,
    [
      tableField('db', 'article', 'id', FieldKind.Number),
      tableField('db', 'article', 'chapo', FieldKind.String),
      { ...tableField('db', 'tag', 'nom', FieldKind.String), name: 'tag' },
    ],
  ],
  hasLimit: false,
  durationMs: 9,
  ranAt: RAN_AT,
  tableKeys: {
    byTable: {
      article: { primaryKey: ['id'] },
      tag: { reason: NotEditableReason.KeyNotInResult },
    },
    withoutTable: NotEditableReason.UnknownColumn,
    viewFields: [],
  },
};

/** a result whose writes land, patched into the run as the SQL page does */
function EditableResult(props: ComponentProps<typeof RawSqlResult>) {
  const [run, setRun] = useState(props.data);
  const foreignKeys = useForeignKeysContext();

  useEffect(() => {
    window.sql = {
      ...window.sql,
      updateCell: async ({ newValue }) => ({
        status: UpdateCellStatus.Updated,
        value: newValue,
      }),
    };
  }, []);

  return (
    <RawSqlResult
      {...props}
      data={run}
      onValueUpdated={(statement, { column, rowKey }, value) =>
        setRun((previous) =>
          previous && column.origin && rowKey
            ? patchRun(
                previous,
                statement,
                'db',
                column.origin,
                rowKey,
                value,
                foreignKeys.getTablesReachedFrom(column.origin)
              )
            : previous
        )
      }
    />
  );
}

/**
 * A cell is written in the column and the row it is read from, whatever its alias:
 * every row of the result holding that row shows the new value, and the rows selected stay selected.
 * Right-click a `chapo` to set it to NULL; a `tag` is read-only, its key left out of the result.
 */
export const WrittenCell: Story = {
  args: { ...ranWith([BY_TAG]), rowsAsArray: true },
  decorators: [
    (Story) => (
      <DatabaseContext value={{ database: 'db', setDatabase: () => {} }}>
        <AllColumnsContextProvider
          allColumns={[
            { ...auteurColumn('id'), table: 'article' },
            { ...auteurColumn('chapo'), table: 'article', nullable: true },
          ]}
        >
          <Story />
        </AllColumnsContextProvider>
      </DatabaseContext>
    ),
  ],
  render: (args) => <EditableResult {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // the cell of the first row: a click renders it anew
    const written = () => canvas.getAllByText('Un fil')[0];

    // Shift selects the rows from the last click: here, that one row
    const user = userEvent.setup();
    await user.click(written());
    await user.keyboard('{Shift>}');
    await user.click(written());
    await user.keyboard('{/Shift}');
    expect(canvas.getByText(/^1 row \/ 3 rows/)).toBeInTheDocument();

    await userEvent.pointer({ keys: '[MouseRight]', target: written() });
    await userEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Set to NULL/,
      })
    );

    await waitFor(() =>
      expect(canvas.queryAllByText('(NULL)')).toHaveLength(2)
    );
    expect(canvas.getByText('Une trame')).toBeInTheDocument();
    expect(canvas.getByText(/^1 row \/ 3 rows/)).toBeInTheDocument();
  },
};

/** an article beside its category, and how many rows it groups */
const BY_CATEGORY: StatementOutcome = {
  sql: 'SELECT a.id, a.categorie_id, count(*) AS total, c.id, c.nom FROM article a JOIN categorie c ON c.id = a.categorie_id GROUP BY a.id;',
  result: [
    [
      [2, 4, 1, 4, 'International'],
      [3, 18, 1, 18, 'Numérique'],
    ] as unknown as Array<ResultRow>,
    [
      tableField('db', 'article', 'id', FieldKind.Number),
      tableField('db', 'article', 'categorie_id', FieldKind.Number),
      { name: 'total', origin: null, kind: FieldKind.Number },
      tableField('db', 'categorie', 'id', FieldKind.Number),
      tableField('db', 'categorie', 'nom', FieldKind.String),
    ],
  ],
  hasLimit: false,
  durationMs: 7,
  ranAt: RAN_AT,
  tableKeys: {
    byTable: {
      article: { primaryKey: ['id'] },
      categorie: { primaryKey: ['id'] },
    },
    withoutTable: NotEditableReason.UnknownColumn,
    viewFields: [],
  },
};

/**
 * Writing a foreign key leaves the rest of the row as it ran: the category it pointed to, and the count.
 * Those cells are faded, with a tooltip, until the query runs again. Right-click the first `categorie_id` to set it to NULL.
 */
export const StaleJoinedCells: Story = {
  args: { ...ranWith([BY_CATEGORY]), rowsAsArray: true },
  decorators: [
    (Story) => (
      <DatabaseContext value={{ database: 'db', setDatabase: () => {} }}>
        <ForeignKeysContextProvider
          foreignKeys={[
            {
              constraintName: 'fk_article_categorie',
              table: 'article',
              column: 'categorie_id',
              referencedDatabase: 'db',
              referencedTable: 'categorie',
              referencedColumn: 'id',
            },
          ]}
          database="db"
        >
          <AllColumnsContextProvider
            allColumns={[
              { ...auteurColumn('id'), table: 'article' },
              {
                ...auteurColumn('categorie_id'),
                table: 'article',
                nullable: true,
              },
            ]}
          >
            <Story />
          </AllColumnsContextProvider>
        </ForeignKeysContextProvider>
      </DatabaseContext>
    ),
  ],
  render: (args) => <EditableResult {...args} />,
  play: async ({ canvasElement }) => {
    const staleCells = () =>
      [...canvasElement.querySelectorAll<HTMLElement>('td[data-stale]')].map(
        (cell) => ({
          row: cell.closest('tr')?.dataset.rowId,
          text: cell.textContent,
          title: cell.title,
          opacity: getComputedStyle(cell.firstElementChild ?? cell).opacity,
        })
      );
    const categoryOfFirstRow = canvasElement.querySelectorAll<HTMLElement>(
      'tr[data-row-id="0"] td'
    )[1];

    expect(staleCells()).toEqual([]);

    await userEvent.pointer({
      keys: '[MouseRight]',
      target: categoryOfFirstRow,
    });
    await userEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Set to NULL/,
      })
    );

    await waitFor(() => expect(staleCells()).toHaveLength(3));
    const tooltip = 'Read before the last write: run the query again';
    expect(staleCells()).toEqual([
      { row: '0', text: '1', title: tooltip, opacity: '0.3' },
      { row: '0', text: '4', title: tooltip, opacity: '0.3' },
      { row: '0', text: 'International', title: tooltip, opacity: '0.3' },
    ]);
    expect(categoryOfFirstRow).toHaveTextContent('(NULL)');

    // the key of categorie, read before the write, may lead to another row
    await userEvent.dblClick(
      canvasElement.querySelectorAll<HTMLElement>('tr[data-row-id="0"] td')[4]
    );
    expect(
      await within(document.body).findByText(
        /Read-only: read before the last write to its row/
      )
    ).toBeTruthy();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(
      canvasElement.querySelector<HTMLElement>(
        'tr[data-row-id="0"] button[aria-pressed]'
      ) as HTMLElement
    );
    const panel = await waitFor(() => {
      const aside = canvasElement.querySelector('aside');
      expect(aside).not.toBeNull();

      return aside as HTMLElement;
    });
    expect(
      [...panel.querySelectorAll<HTMLElement>('[data-stale]')].map((value) => ({
        text: value.textContent,
        title: value.title,
        opacity: getComputedStyle(value).opacity,
      }))
    ).toEqual([
      { text: '1', title: tooltip, opacity: '0.3' },
      { text: '4', title: tooltip, opacity: '0.3' },
      { text: 'International', title: tooltip, opacity: '0.3' },
    ]);
  },
};

/** the articles, read by their key */
const ARTICLES: AnsweredOutcome = {
  sql: 'SELECT id, titre, prix FROM article;',
  result: [
    [
      [1, 'Le Fil', 12],
      [2, 'La Trame', 8],
      [3, 'La Navette', 5],
    ] as unknown as Array<ResultRow>,
    [
      tableField('db', 'article', 'id', FieldKind.Number),
      tableField('db', 'article', 'titre', FieldKind.String),
      tableField('db', 'article', 'prix', FieldKind.Number),
    ],
  ],
  hasLimit: false,
  durationMs: 4,
  ranAt: RAN_AT,
  tableKeys: {
    byTable: { article: { primaryKey: ['id'] } },
    withoutTable: NotEditableReason.UnknownColumn,
    viewFields: [],
  },
};

/** the articles a minute later: 1 costs more, 2 is gone, 4 is new */
const ARTICLES_LATER: AnsweredOutcome = {
  ...ARTICLES,
  result: [
    [
      [1, 'Le Fil', 14],
      [3, 'La Navette', 5],
      [4, 'La Bobine', 3],
    ] as unknown as Array<ResultRow>,
    ARTICLES.result[1],
  ],
  ranAt: RAN_AT.add({ minutes: 1 }),
};

/** the statement run again: what it answers now, and what it answered before, latest first */
function rerunOf(
  current: AnsweredOutcome,
  kept: ReadonlyArray<AnsweredOutcome> = [ARTICLES]
): SqlActionReturnTypes {
  const run = runOf([current], 'again');

  return {
    ...run,
    outcomes: run.outcomes.map((outcome) => ({ ...outcome, kept })),
  };
}

const IN_DATABASE: Story['decorators'] = [
  (Story) => (
    <DatabaseContext value={{ database: 'db', setDatabase: () => {} }}>
      <Story />
    </DatabaseContext>
  ),
];

/** the change each row of the grid shows, `same` for a row drawn as it ran */
const changesShown = (canvasElement: HTMLElement) =>
  Array.from(
    canvasElement.querySelectorAll<HTMLElement>('tr[data-row-id]'),
    (row) => row.dataset.change ?? 'same'
  );

/**
 * The result kept from the run before is compared with the current one, row by row on the article's key:
 * a changed price shows what it was, a row gone stays struck out where it was, a new one is marked.
 * « Changes » hides the rows that did not change, the cross ends the comparison.
 */
export const ComparedByKey: Story = {
  args: { data: rerunOf(ARTICLES_LATER), submitting: false, rowsAsArray: true },
  decorators: IN_DATABASE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    expect(changesShown(canvasElement)).toEqual(['same', 'same', 'same']);

    // a selection is dropped: the rows it named moved
    await userEvent.click(canvas.getByText('Le Fil'));
    await userEvent.keyboard('{Shift>}');
    await userEvent.click(canvas.getByText('Le Fil'));
    await userEvent.keyboard('{/Shift}');
    expect(canvas.getByText(/^1 row \/ 3 rows/)).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: /^Compare with \d{1,2}:52:05/ })
    );

    expect(changesShown(canvasElement)).toEqual([
      'changed',
      'removed',
      'same',
      'added',
    ]);
    expect(canvas.getByTitle('1 row added')).toHaveTextContent('+1');
    expect(canvas.getByTitle('1 row removed')).toHaveTextContent('−1');
    expect(canvas.getByTitle('1 row changed')).toHaveTextContent('~1');
    expect(
      canvas.getByText(/^Rows matched by primary key · kept result: /)
    ).toBeInTheDocument();
    expect(canvas.getByText(/^3 rows · /)).toBeInTheDocument();
    expect(canvasElement.querySelector('[data-selected]')).toBeNull();
    expect(canvas.queryByText(/LIMIT/)).toBeNull();

    await userEvent.click(canvas.getByText('Changes'));
    expect(changesShown(canvasElement)).toEqual([
      'changed',
      'removed',
      'added',
    ]);
    expect(canvas.getByText('1 unchanged row hidden')).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Stop comparing' })
    );
    expect(changesShown(canvasElement)).toEqual(['same', 'same', 'same']);
    expect(canvasElement.querySelector('[data-selected]')).toBeNull();
    expect(canvas.queryByTitle('1 row added')).toBeNull();
    // one result kept: no other date to pick
    expect(canvas.queryByRole('button', { name: 'Other dates' })).toBeNull();
  },
};

/**
 * Each run keeps what the statement answered: the button compares with the latest result kept,
 * its caret lists them all and compares with the one picked, the square marking it.
 * Pressed, the button stops the comparison.
 */
export const ComparedWithAnEarlierDate: Story = {
  args: {
    data: rerunOf(ARTICLES_LATER, [
      { ...ARTICLES_LATER, ranAt: RAN_AT.add({ seconds: 30 }) },
      ARTICLES,
    ]),
    submitting: false,
    rowsAsArray: true,
  },
  decorators: IN_DATABASE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: /^Compare with \d{1,2}:52:35/ })
    );
    expect(
      canvas.getByText(/^Nothing changed since \d{1,2}:52:35/)
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByRole('button', { name: 'Other dates' }));
    await userEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /\d{1,2}:52:05\b.* · 3 rows$/,
      })
    );

    expect(changesShown(canvasElement)).toEqual([
      'changed',
      'removed',
      'same',
      'added',
    ]);
    const compared = canvas.getByRole('button', {
      name: /^Compared with \d{1,2}:52:05/,
    });
    expect(compared).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(compared);
    expect(changesShown(canvasElement)).toEqual(['same', 'same', 'same']);
    expect(
      canvas.getByRole('button', { name: /^Compare with \d{1,2}:52:35/ })
    ).toHaveAttribute('aria-pressed', 'false');
  },
};

/**
 * Without a key in the result, rows are matched on all their values: the changed price reads as a row removed and one added.
 * The `LIMIT` is named in the band, since a row leaving its window reads as removed.
 */
export const ComparedByContent: Story = {
  args: {
    data: rerunOf(
      { ...ARTICLES_LATER, hasLimit: true, tableKeys: NO_TABLE_KEYS },
      [{ ...ARTICLES, tableKeys: NO_TABLE_KEYS }]
    ),
    submitting: false,
    rowsAsArray: true,
  },
  decorators: IN_DATABASE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: /^Compare with/ })
    );

    // the kept rows before the first one matched lead the result
    expect(changesShown(canvasElement)).toEqual([
      'removed',
      'removed',
      'added',
      'same',
      'added',
    ]);
    expect(canvas.getByTitle('2 rows added')).toHaveTextContent('+2');
    expect(canvas.getByTitle('0 rows changed')).toHaveTextContent('~0');
    expect(
      canvas.getByText(/^No primary key in the result: /)
    ).toBeInTheDocument();
    expect(canvas.getByText(/^The query has a LIMIT: /)).toBeInTheDocument();
  },
};

/** the same rows as before: the band says so */
export const NothingChanged: Story = {
  args: { data: rerunOf(ARTICLES), submitting: false, rowsAsArray: true },
  decorators: IN_DATABASE,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: /^Compare with/ })
    );

    expect(
      canvas.getByText(/^Nothing changed since \d{1,2}:52:05/)
    ).toBeInTheDocument();
    expect(canvas.queryByText(/^Rows matched/)).toBeNull();
  },
};

/** a column added since the run before: the rows are shown as they ran */
export const ColumnsChanged: Story = {
  args: {
    data: rerunOf(ARTICLES_LATER, [
      {
        ...ARTICLES,
        result: [ARTICLES.result[0], ARTICLES.result[1].slice(0, 2)],
      },
    ]),
    submitting: false,
    rowsAsArray: true,
  },
  decorators: IN_DATABASE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: /^Compare with/ })
    );

    expect(
      canvas.getByText(/^The columns changed since .*: nothing to compare\.$/)
    ).toBeInTheDocument();
    expect(changesShown(canvasElement)).toEqual(['same', 'same', 'same']);
  },
};

/** a cell compared cannot be written: double-click a `titre` */
export const ReadOnlyWhileCompared: Story = {
  args: { data: rerunOf(ARTICLES_LATER), submitting: false, rowsAsArray: true },
  decorators: [
    (Story) => (
      <AllColumnsContextProvider
        allColumns={[
          { ...auteurColumn('id'), table: 'article' },
          { ...auteurColumn('titre'), table: 'article', nullable: true },
        ]}
      >
        <Story />
      </AllColumnsContextProvider>
    ),
    ...IN_DATABASE,
  ],
  render: (args) => <EditableResult {...args} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: /^Compare with/ })
    );
    await userEvent.dblClick(canvas.getByText('La Navette'));

    expect(
      await within(document.body).findByText(/^Read-only while comparing/)
    ).toBeTruthy();
  },
};
