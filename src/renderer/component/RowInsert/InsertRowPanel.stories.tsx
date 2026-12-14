import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import connectionDecorator from '../../../../.storybook/decorators/connectionDecorator';
import { AllColumnsContextProvider } from '../../../contexts/AllColumnsContext';
import { DatabaseContext } from '../../../contexts/DatabaseContext';
import { ForeignKeysContextProvider } from '../../../contexts/ForeignKeysContext';
import type {
  ColumnDetail,
  TableStructureRow,
} from '../../../sql/dialect/metadata';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import { tableField } from '../../../sql/resultField.testing';
import type { SelectLabelsRequest } from '../../../sql/selectLabels';
import { InsertRowPanel } from './InsertRowPanel';

const column = (
  Column: string,
  Type: string,
  overrides: Partial<TableStructureRow> = {}
): TableStructureRow => ({
  Column,
  Type,
  Null: 'NO',
  Key: '',
  Default: null,
  Extra: '',
  Collation: null,
  Comment: '',
  References: null,
  ...overrides,
});

/** `article` as MariaDB describes it */
const STRUCTURE: Array<TableStructureRow> = [
  column('id', 'int(11)', { Key: 'PRI', Extra: 'auto_increment' }),
  column('titre', 'varchar(120)'),
  column('slug', 'varchar(160)', { Key: 'UNI' }),
  column('statut', "enum('brouillon','relu','publie')", {
    Default: "'brouillon'",
  }),
  column('auteur_id', 'int(11)', {
    Null: 'YES',
    Key: 'MUL',
    Default: 'NULL',
    References: 'auteur.id',
  }),
  column('chapo', 'text', { Null: 'YES', Default: 'NULL' }),
  column('vues', 'int(11)', { Default: '0' }),
  column('publie_le', 'datetime', { Default: 'current_timestamp()' }),
  column('longueur', 'int(11)', {
    Null: 'YES',
    Default: 'NULL',
    Extra: 'VIRTUAL GENERATED',
  }),
  column('empreinte', 'varbinary(16)', { Null: 'YES', Default: 'NULL' }),
];

/** the kinds that pick an editor other than a text box */
const KINDS: Record<string, FieldKind> = {
  vues: FieldKind.Number,
  publie_le: FieldKind.DateTime,
};

const FIELDS: Array<ResultField> = STRUCTURE.map(({ Column }) =>
  tableField('shop', 'article', Column, KINDS[Column] ?? FieldKind.String)
);

const detail = (
  table: string,
  name: string,
  overrides: Partial<ColumnDetail> = {}
): ColumnDetail => ({
  table,
  name,
  nullable: false,
  generated: false,
  binary: false,
  hasJsonType: false,
  allowedValues: [],
  multiValued: false,
  ...overrides,
});

/** what `information_schema` adds to the structure, by column */
const DETAILS: Record<string, Partial<ColumnDetail>> = {
  statut: { allowedValues: ['brouillon', 'relu', 'publie'] },
  longueur: { generated: true },
  empreinte: { binary: true },
};

const COLUMNS: Array<ColumnDetail> = [
  ...STRUCTURE.map(({ Column }) => detail('article', Column, DETAILS[Column])),
  detail('auteur', 'id'),
  detail('auteur', 'nom'),
];

/** What `window.sql.selectLabels` answers: a name per author. */
async function authorNames({ keys }: SelectLabelsRequest) {
  return {
    kind: FieldKind.String,
    labels: keys.map((key) => ({ key, label: `Author ${key}` })),
  };
}

const meta: Meta<typeof InsertRowPanel> = {
  component: InsertRowPanel,
  args: {
    database: 'shop',
    tableName: 'article',
    fields: FIELDS,
    displayAfterByTable: {},
    onInsert: fn(async () => {}),
    onClose: fn(),
  },
  beforeEach: () => {
    window.sql = {
      ...window.sql,
      getTableStructure: async () => [STRUCTURE, []],
      selectLabels: authorNames,
    };
  },
  decorators: [
    connectionDecorator,
    (Story) => (
      <DatabaseContext value={{ database: 'shop', setDatabase: () => {} }}>
        <ForeignKeysContextProvider
          foreignKeys={[
            {
              constraintName: 'fk_article_auteur',
              table: 'article',
              column: 'auteur_id',
              referencedDatabase: 'shop',
              referencedTable: 'auteur',
              referencedColumn: 'id',
            },
          ]}
          database="shop"
        >
          <AllColumnsContextProvider allColumns={COLUMNS}>
            <div style={{ height: '90vh', width: 420, display: 'flex' }}>
              <Story />
            </div>
          </AllColumnsContextProvider>
        </ForeignKeysContextProvider>
      </DatabaseContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof InsertRowPanel>;

/** The field of a column, by its name. */
function fieldOf(canvasElement: HTMLElement, name: string): HTMLElement {
  return within(canvasElement).getByLabelText(name, {
    selector: 'textarea, input',
  });
}

/** The line of a column: its name, its type and its checkboxes. */
function lineOf(canvasElement: HTMLElement, name: string): HTMLElement {
  return within(canvasElement).getByText(name, { selector: 'span' })
    .parentElement as HTMLElement;
}

/**
 * Each column says what the server writes when it is left alone: the first
 * required one has the focus, typing leaves the default, NULL greys the field
 * and keeps its text, and Ctrl+Enter sends only what was given.
 */
export const Fields: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const titre = await waitFor(() => fieldOf(canvasElement, 'titre'));

    expect(canvas.getByText('article · 2 required')).toBeTruthy();
    await waitFor(() => expect(titre).toHaveFocus());
    expect(lineOf(canvasElement, 'slug').textContent).toContain(
      'required · unique · varchar(160)'
    );
    expect(lineOf(canvasElement, 'id').textContent).toContain(
      'int(11) · auto-increment'
    );
    expect(lineOf(canvasElement, 'statut').textContent).toContain(
      'enum · 3 values'
    );
    // what the server writes, read in the empty field
    expect(fieldOf(canvasElement, 'vues')).toHaveAttribute('placeholder', '0');
    expect(fieldOf(canvasElement, 'chapo')).toHaveAttribute(
      'placeholder',
      'NULL'
    );
    // a date is picked in the server's zone, said once above the fields
    expect(fieldOf(canvasElement, 'publie_le')).toHaveAttribute(
      'type',
      'datetime-local'
    );
    expect(canvas.getAllByText(/^Server time/)).toHaveLength(1);
    // a required column has no checkbox, and sends an empty text when left empty
    expect(within(lineOf(canvasElement, 'titre')).queryByRole('checkbox')).toBe(
      null
    );
    expect(fieldOf(canvasElement, 'titre')).toHaveAttribute(
      'placeholder',
      'empty string'
    );

    await userEvent.type(titre, 'Le Fil');

    const chapo = fieldOf(canvasElement, 'chapo');
    const chapoLine = within(lineOf(canvasElement, 'chapo'));
    await userEvent.type(chapo, 'Kept aside');
    expect(
      chapoLine.getByRole('checkbox', { name: 'Default' })
    ).not.toBeChecked();

    await userEvent.click(
      chapoLine.getByRole('checkbox', { name: 'Set to NULL' })
    );
    expect(chapo).toBeDisabled();
    await userEvent.click(
      chapoLine.getByRole('checkbox', { name: 'Set to NULL' })
    );
    expect(chapo).toHaveValue('Kept aside');
    await userEvent.click(
      chapoLine.getByRole('checkbox', { name: 'Set to NULL' })
    );

    // back to its default, a field forgets what was typed
    const vues = fieldOf(canvasElement, 'vues');
    await userEvent.type(vues, '12');
    await userEvent.click(
      within(lineOf(canvasElement, 'vues')).getByRole('checkbox', {
        name: 'Default',
      })
    );
    expect(vues).toHaveValue('');

    await userEvent.click(titre);
    await userEvent.keyboard('{Control>}{Enter}{/Control}');

    await waitFor(() =>
      expect(args.onInsert).toHaveBeenCalledWith([
        { column: 'titre', value: 'Le Fil' },
        { column: 'slug', value: '' },
        { column: 'chapo', value: null },
      ])
    );
  },
};

/** A key typed shows the label of the row it points at, as the grid does, the focus kept. */
export const ForeignKeyLabel: Story = {
  play: async ({ canvasElement }) => {
    const key = await waitFor(() =>
      within(canvasElement).getByLabelText('auteur_id', { selector: 'input' })
    );

    await userEvent.type(key, '4');

    await waitFor(() =>
      expect(within(canvasElement).getByText('Author 4')).toBeTruthy()
    );
    // the label appearing leaves the typing where it was
    expect(key).toHaveFocus();
  },
};

/** Refused, the row stays in the panel, under what the server answered. */
export const Refused: Story = {
  args: {
    onInsert: fn(async () => {
      throw {
        name: 'Error',
        message: "Field 'slug' doesn't have a default value",
        code: 'ER_NO_DEFAULT_FOR_FIELD',
        errno: 1364,
      };
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const titre = await waitFor(() => fieldOf(canvasElement, 'titre'));

    await userEvent.type(titre, 'Le Fil');
    await userEvent.click(canvas.getByRole('button', { name: /Insert/ }));

    await waitFor(() =>
      expect(
        canvas.getByText("Field 'slug' doesn't have a default value", {
          exact: false,
        })
      ).toBeTruthy()
    );
    expect(titre).toHaveValue('Le Fil');
    expect(canvas.getByRole('button', { name: /Insert/ })).toBeEnabled();
  },
};

/** Escape with the `keyCode` rc-select matches on, which `userEvent` never sets. */
function pressEscape(): void {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true,
    })
  );
}

/** Escape closes the panel, but not while a list is open on it. */
export const EscapeCloses: Story = {
  play: async ({ canvasElement, args }) => {
    const statut = await waitFor(() =>
      within(canvasElement).getByRole('combobox', { name: 'statut' })
    );

    await userEvent.click(statut);
    await waitFor(() =>
      expect(statut).toHaveAttribute('aria-expanded', 'true')
    );
    pressEscape();
    await waitFor(() =>
      expect(statut).toHaveAttribute('aria-expanded', 'false')
    );
    expect(args.onClose).not.toHaveBeenCalled();

    pressEscape();
    expect(args.onClose).toHaveBeenCalled();
  },
};

/**
 * A duplicate opens on the values of its row, the server's numbering and computing aside,
 * the focus on the one it would refuse; bytes are not copied, and say so.
 */
export const Duplicate: Story = {
  args: {
    source: {
      id: 42,
      titre: 'Le Fil',
      slug: 'le-fil',
      statut: 'publie',
      auteur_id: 4,
      chapo: null,
      vues: 120,
      publie_le: '2026-11-30 10:12:00',
      longueur: 6,
      empreinte: new Uint8Array([0xca, 0xfe]),
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const slug = await waitFor(() => fieldOf(canvasElement, 'slug'));

    await waitFor(() => expect(slug).toHaveFocus());
    expect(slug).toHaveValue('le-fil');
    expect(fieldOf(canvasElement, 'titre')).toHaveValue('Le Fil');
    expect(
      within(lineOf(canvasElement, 'id')).getByRole('checkbox', {
        name: 'Default',
      })
    ).toBeChecked();
    expect(
      within(lineOf(canvasElement, 'chapo')).getByRole('checkbox', {
        name: 'Set to NULL',
      })
    ).toBeChecked();
    expect(lineOf(canvasElement, 'empreinte').textContent).toContain(
      'varbinary(16) · not copied'
    );
    // the label of the key copied, as the grid shows it
    await waitFor(() => expect(canvas.getByText('Author 4')).toBeTruthy());

    await userEvent.clear(slug);
    await userEvent.type(slug, 'le-fil-2');
    await userEvent.keyboard('{Control>}{Enter}{/Control}');

    await waitFor(() =>
      expect(args.onInsert).toHaveBeenCalledWith([
        { column: 'titre', value: 'Le Fil' },
        { column: 'slug', value: 'le-fil-2' },
        { column: 'statut', value: 'publie' },
        { column: 'auteur_id', value: '4' },
        { column: 'chapo', value: null },
        { column: 'vues', value: '120' },
        { column: 'publie_le', value: '2026-11-30 10:12:00' },
      ])
    );
  },
};
