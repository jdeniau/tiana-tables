import type { Meta, StoryObj } from '@storybook/react-vite';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import type { ResultRow } from '../../../sql/types';
import ChartPanel from './ChartPanel';

function makeField(name: string, kind: FieldKind): ResultField {
  return { name, kind, origin: null };
}

const FIELDS = [
  makeField('day', FieldKind.Date),
  makeField('signups', FieldKind.Number),
  // DECIMAL comes back as a string with mysql2's default options — the story
  // keeps it that way, so the panel is exercised on the real shape
  makeField('revenue', FieldKind.Number),
];

// the shape this feature exists for: `SELECT day, COUNT(*), SUM(price)
// FROM … GROUP BY day`, queried with `rowsAsArray`
const ROWS = Array.from({ length: 30 }, (_, index) => [
  `2026-01-${String(index + 1).padStart(2, '0')}`,
  40 + Math.round(30 * Math.sin(index / 3)),
  (500 + 220 * Math.cos(index / 4)).toFixed(2),
]) as unknown as Array<ResultRow>;

const meta: Meta<typeof ChartPanel> = {
  component: ChartPanel,
  decorators: [
    (Story) => (
      <div style={{ height: '80vh' }}>
        <Story />
      </div>
    ),
  ],
  args: {
    result: ROWS,
    fields: FIELDS,
    rowsAsArray: true,
  },
};

export default meta;

type Story = StoryObj<typeof ChartPanel>;

export const Default: Story = {};

export const SingleSeries: Story = {
  args: {
    fields: FIELDS.slice(0, 2),
    result: ROWS.map((row) =>
      (row as unknown as Array<unknown>).slice(0, 2)
    ) as unknown as Array<ResultRow>,
  },
};

/** A categorical X axis rather than a temporal one. */
export const Categorical: Story = {
  args: {
    fields: [makeField('country', FieldKind.String), FIELDS[1]],
    result: [
      ['France', 128],
      ['Belgium', 74],
      ['Canada', 96],
      ['Japan', 51],
    ] as unknown as Array<ResultRow>,
  },
};
