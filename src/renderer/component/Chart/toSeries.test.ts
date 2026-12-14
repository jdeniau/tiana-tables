import { describe, expect, test } from 'vitest';
import { FieldKind, type ResultField } from '../../../sql/resultField';
import type { ResultRow } from '../../../sql/types';
import type { ChartConfig } from './chartConfig';
import {
  MAX_POINTS,
  toAxisLabel,
  toBarData,
  toLineSeries,
  toNumber,
} from './toSeries';

function field(name: string, kind: FieldKind): ResultField {
  return { name, kind, origin: null };
}

const FIELDS = [
  field('day', FieldKind.Date),
  field('total', FieldKind.Number),
  field('revenue', FieldKind.Number),
];

const CONFIG: ChartConfig = { kind: 'line', x: 0, y: [1, 2] };

// what the raw SQL page gets: `rowsAsArray`, so rows are arrays
const ROWS = [
  ['2026-01-01', 3, '10.50'],
  ['2026-01-02', 5, '20.25'],
] as unknown as Array<ResultRow>;

describe('toNumber', () => {
  test.each([
    [12, 12],
    [0, 0],
    [-3.5, -3.5],
    // DECIMAL and NEWDECIMAL come back as strings with mysql2's defaults
    ['10.50', 10.5],
    ['0', 0],
    [10n, 10],
  ])('%o -> %o', (value, expected) => {
    expect(toNumber(value)).toBe(expected);
  });

  test.each([[null], [undefined], [''], ['   '], ['abc'], [NaN], [Infinity]])(
    '%o has no numeric value',
    (value) => {
      expect(toNumber(value)).toBeNull();
    }
  );
});

describe('toAxisLabel', () => {
  test('a date is written as the grid shows it', () => {
    expect(
      toAxisLabel('2026-01-02 15:04:05.123456', FieldKind.DateTime, null)
    ).toBe('2026-01-02 15:04:05');
  });

  test('a date follows the zone of the date switch', () => {
    expect(
      toAxisLabel('2026-01-02 15:04:05', FieldKind.DateTime, {
        from: 'UTC',
        to: 'Asia/Kolkata',
      })
    ).toBe('2026-01-02 20:34:05');
  });

  test('a string of another kind is left alone', () => {
    expect(
      toAxisLabel('2026-01-02 15:04:05.123456', FieldKind.String, null)
    ).toBe('2026-01-02 15:04:05.123456');
  });

  test('a NULL label is empty, never the string "null"', () => {
    expect(toAxisLabel(null, FieldKind.DateTime, null)).toBe('');
  });
});

describe('toLineSeries', () => {
  test('one series per plotted column, DECIMAL coerced', () => {
    const { series, isTruncated } = toLineSeries({
      dateShift: null,
      rows: ROWS,
      fields: FIELDS,
      config: CONFIG,
      rowsAsArray: true,
    });

    expect(isTruncated).toBe(false);
    expect(series).toEqual([
      {
        id: 'total',
        data: [
          { x: '2026-01-01', y: 3 },
          { x: '2026-01-02', y: 5 },
        ],
      },
      {
        id: 'revenue',
        data: [
          { x: '2026-01-01', y: 10.5 },
          { x: '2026-01-02', y: 20.25 },
        ],
      },
    ]);
  });

  test('reads rows by column name when they are objects', () => {
    const rows = [
      {
        day: '2026-01-01',
        total: 3,
        revenue: '10.50',
      },
    ] as unknown as Array<ResultRow>;

    const { series } = toLineSeries({
      dateShift: null,
      rows,
      fields: FIELDS,
      config: CONFIG,
      rowsAsArray: false,
    });

    expect(series[0].data).toEqual([{ x: '2026-01-01', y: 3 }]);
  });

  test('a NULL is a hole in the series, not a zero', () => {
    const rows = [
      ['2026-01-01', 3, null],
      ['2026-01-02', null, '1'],
    ] as unknown as Array<ResultRow>;

    const { series } = toLineSeries({
      dateShift: null,
      rows,
      fields: FIELDS,
      config: CONFIG,
      rowsAsArray: true,
    });

    expect(series[0].data).toEqual([{ x: '2026-01-01', y: 3 }]);
    expect(series[1].data).toEqual([{ x: '2026-01-02', y: 1 }]);
  });

  test('reports a truncation rather than hiding it', () => {
    const rows = Array.from({ length: MAX_POINTS + 10 }, (_, index) => [
      '2026-01-01',
      index,
      '1',
    ]) as unknown as Array<ResultRow>;

    const { series, isTruncated } = toLineSeries({
      dateShift: null,
      rows,
      fields: FIELDS,
      config: CONFIG,
      rowsAsArray: true,
    });

    expect(isTruncated).toBe(true);
    expect(series[0].data).toHaveLength(MAX_POINTS);
  });
});

describe('toBarData', () => {
  test('flat rows keyed by column name', () => {
    expect(
      toBarData({
        dateShift: null,
        rows: ROWS,
        fields: FIELDS,
        config: { ...CONFIG, kind: 'bar' },
        rowsAsArray: true,
      })
    ).toEqual({
      indexBy: 'day',
      keys: ['total', 'revenue'],
      isTruncated: false,
      data: [
        { day: '2026-01-01', total: 3, revenue: 10.5 },
        { day: '2026-01-02', total: 5, revenue: 20.25 },
      ],
    });
  });

  test('a NULL leaves the key out rather than writing a zero', () => {
    const rows = [['2026-01-01', null, '1']] as unknown as Array<ResultRow>;

    const { data } = toBarData({
      dateShift: null,
      rows,
      fields: FIELDS,
      config: { ...CONFIG, kind: 'bar' },
      rowsAsArray: true,
    });

    expect(data).toEqual([{ day: '2026-01-01', revenue: 1 }]);
  });
});
