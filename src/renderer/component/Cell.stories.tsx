import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { expect } from 'storybook/test';
import { ConnectionContext } from '../../contexts/ConnectionContext';
import { DatabaseContext } from '../../contexts/DatabaseContext';
import { FieldKind } from '../../sql/resultField';
import Cell from './Cell';

const meta: Meta<typeof Cell> = {
  component: Cell,
  decorators: [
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

              return Promise.resolve([
                [{ Name: 'foo' }, { Name: 'bar' }, { Name: 'baz' }],
              ]);
            },
          }}
        >
          <Story />
        </DatabaseContext>
      </ConnectionContext>
    ),
  ],
  parameters: {
    controls: { exclude: ['type'] },
  },
};

export default meta;
type Story = StoryObj<typeof Cell>;

/*
 *👇 Render functions are a framework specific feature to allow you control on how the component renders.
 * See https://storybook.js.org/docs/api/csf
 * to learn how to use render functions.
 */
export const WithNULLValue: Story = {
  args: {
    kind: FieldKind.String,
    value: null,
  },
  argTypes: {
    value: { control: { type: undefined } },
  },
};

export const WithStringType: Story = {
  args: {
    kind: FieldKind.String,
    value: 'VARCHAR value',
  },
};

/** A colour is drawn after its text, by CSS: what a selection of the cell takes is the text alone. */
export const WithColor: Story = {
  args: {
    kind: FieldKind.String,
    value: '#8a5fa8',
  },
  play: async ({ canvas }) => {
    const cell = canvas.getByText('#8a5fa8');

    expect(getComputedStyle(cell, '::after').backgroundColor).toBe(
      'rgb(138, 95, 168)'
    );
    expect(cell.textContent).toBe('#8a5fa8');
  },
};

/** A foreign key on a colour keeps its label, drawn in the place of the swatch. */
export const WithColorAndLabel: Story = {
  args: {
    kind: FieldKind.String,
    value: '#8a5fa8',
    label: 'Culture',
  },
  play: async ({ canvas }) => {
    const after = getComputedStyle(canvas.getByText('#8a5fa8'), '::after');

    expect(after.content).toBe('"Culture"');
    expect(after.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  },
};

export const WithLongStringType: Story = {
  args: {
    kind: FieldKind.String,
    value:
      'This is a very long string that should be truncated to fit the cell width.',
  },
};

export const WithTooLongStringType: Story = {
  args: {
    kind: FieldKind.String,
    value:
      'This is a too long string (more than 300 char), without title.' +
      'x'.repeat(300),
  },
};

export const WithNumberType: Story = {
  args: {
    kind: FieldKind.Number,
    value: 123.45,
  },
};

export const WithDateType: Story = {
  args: {
    kind: FieldKind.Date,
    value: '2020-01-01',
  },
};

export const WithDatetimeType: Story = {
  args: {
    kind: FieldKind.DateTime,
    value: '2020-01-01 12:00:00',
  },
};

export const WithTextType: Story = {
  args: {
    kind: FieldKind.Text,
    value: 'TEXT value',
  },
};

// What a real JSON column looks like: the server's text, spacing included,
// as both drivers hand it over.
export const WithJSONType: Story = {
  args: {
    kind: FieldKind.Json,
    value:
      '{"backgroundColor": "red", "tags": ["a", "b"], "nested": {"count": 2}}',
  },
};

// A JSON scalar is its JSON text too, quotes included.
export const WithJSONScalar: Story = {
  args: {
    kind: FieldKind.Json,
    value: '"a scalar string, not an object"',
  },
};

export const WithENUMType: Story = {
  args: {
    kind: FieldKind.Text,
    value: 'ENUM value',
  },
};

// A `BLOB`, a `VARBINARY` or a `BIT`: bytes, with no encoding to read them by,
// shown as the hexadecimal literal a server accepts back.
export const WithBinaryType: Story = {
  args: {
    kind: FieldKind.Binary,
    value: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
};

// Past 150 bytes the literal is cut: the cell clips long before, and each byte
// costs two characters.
export const WithLongBinaryType: Story = {
  args: {
    kind: FieldKind.Binary,
    value: new Uint8Array(1000).map((_, index) => index % 256),
  },
};

// `TIME` is answered as `HH:MM:SS` and not as a Date — a duration has no day to
// sit on. It used to throw, and the throw blanked the whole grid.
export const WithTimeType: Story = {
  args: {
    kind: FieldKind.Time,
    value: '123:45:56',
  },
};

// A `GEOMETRY` column, answered as a plain object: no kind describes it, and
// the shape of the value is what gets it rendered.
export const WithUnknownType: Story = {
  args: {
    kind: FieldKind.Unknown,
    value: { x: 1, y: 2 },
  },
};

export const WithForeignKey: Story = {
  args: {
    kind: FieldKind.Number,
    value: 8,
    link: <a href="#link">LINK</a>,
  },
};
