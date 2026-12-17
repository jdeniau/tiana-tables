/**
 * @vitest-environment happy-dom
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from 'styled-components';
import { describe, expect, test } from 'vitest';
import { DateDisplay } from '../../configuration/dateDisplay';
import { DEFAULT_THEME } from '../../configuration/themes';
import { testables } from '../../contexts/DateDisplayContext';
import { FieldKind } from '../../sql/resultField';
import Cell from './Cell';

const { DateDisplayContext } = testables;

function renderCell(kind: FieldKind, value: unknown): string {
  return renderToStaticMarkup(
    <ThemeProvider theme={DEFAULT_THEME}>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <Cell kind={kind} value={value as any} />
    </ThemeProvider>
  );
}

describe('JSON cells', () => {
  // the server's text (mysql2's `jsonStrings`), spaced as MariaDB stored it
  test('the text is shown as the server wrote it', () => {
    expect(renderCell(FieldKind.Json, '{"a": 1, "b": ["x"]}')).toContain(
      '{&quot;a&quot;: 1, &quot;b&quot;: [&quot;x&quot;]}'
    );
  });

  // the quotes of a JSON scalar string are part of its text
  test('a JSON scalar string keeps its quotes', () => {
    expect(renderCell(FieldKind.Json, '"foo"')).toContain('>&quot;foo&quot;<');
  });

  test('a long payload is cut down to the readable part', () => {
    const rendered = renderCell(
      FieldKind.Json,
      JSON.stringify({ a: 'x'.repeat(2000) })
    );

    expect(rendered).toContain(
      `>{&quot;a&quot;:&quot;${'x'.repeat(994)}\u2026<`
    );
  });
});

/**
 * The three kinds the grid used to throw on, and the two shapes it used to
 * hand React whole. Each blanked the grid: the cell threw, and the error
 * boundary took the table down with it.
 */
describe('a value the grid has no rendering of', () => {
  // a duration has no day to sit on, so mysql2 answers `HH:MM:SS`
  test('a TIME column shows the string it was answered', () => {
    expect(renderCell(FieldKind.Time, '12:34:56')).toContain('>12:34:56<');
  });

  // measured: `BIT(8)` holding b'10101010' answers one byte
  test('a BIT column shows its bytes', () => {
    expect(renderCell(FieldKind.Binary, new Uint8Array([0xaa]))).toContain(
      '>0xAA<'
    );
  });

  // measured: `POINT(1 2)` answers `{ x: 1, y: 2 }`, which React refuses
  test('a GEOMETRY column shows the object it was answered', () => {
    expect(renderCell(FieldKind.Unknown, { x: 1, y: 2 })).toContain(
      '{&quot;x&quot;:1,&quot;y&quot;:2}'
    );
  });

  test('a type nothing here knows still renders', () => {
    expect(renderCell(FieldKind.Unknown, 42)).toContain('>42<');
    expect(renderCell(FieldKind.Boolean, true)).toContain('>true<');
  });
});

describe('the order of the tiers', () => {
  /**
   * The reason the shape is asked before the kind. `TEXT` and `BLOB` are one
   * wire type, so a `BLOB` of a raw query — where no collation correction can
   * reach, a `CAST` having none — arrives with the kind of a text column.
   */
  test('bytes win over a kind that says text', () => {
    const bytes = new Uint8Array([0x62, 0x6c, 0x6f, 0x62]);

    expect(renderCell(FieldKind.Text, bytes)).toContain('>0x626C6F62<');
  });

  test('a long value of bytes is cut down, and says so', () => {
    const rendered = renderCell(
      FieldKind.Binary,
      new Uint8Array(1000).fill(0xff)
    );

    expect(rendered).toContain(`>0x${'FF'.repeat(500)}\u2026<`);
  });

  // the server's text, which only the kind tells from any other string
  test('a date column formats the text the server answered', () => {
    expect(
      renderCell(FieldKind.DateTime, '2026-09-11 14:03:09.123456')
    ).toContain('>2026-09-11 14:03:09<');
  });

  describe('in the zone of the date switch', () => {
    const inZone = (display: DateDisplay, to: string, value: string) =>
      renderToStaticMarkup(
        <ThemeProvider theme={DEFAULT_THEME}>
          <DateDisplayContext
            value={{
              display,
              segments: [],
              shift: { from: 'UTC', to },
              serverZone: { label: 'UTC', zone: 'UTC' },
              setDisplay: () => {},
            }}
          >
            <Cell kind={FieldKind.DateTime} value={value} />
          </DateDisplayContext>
        </ThemeProvider>
      );

    // the offset changes with summer time, so it is the value's own
    test('local time carries its offset', () => {
      const winter = inZone(
        DateDisplay.Local,
        'Europe/Paris',
        '2025-12-23 01:02:26'
      );
      const summer = inZone(
        DateDisplay.Local,
        'Europe/Paris',
        '2025-07-01 01:02:26'
      );

      expect(winter).toContain('data-offset="UTC+01:00"');
      expect(winter).toContain('>2025-12-23 02:02:26<');
      expect(summer).toContain('data-offset="UTC+02:00"');
    });

    test('UTC carries no offset', () => {
      expect(
        inZone(DateDisplay.Utc, 'UTC', '2025-12-23 01:02:26')
      ).not.toContain('data-offset');
    });
  });

  // MySQL's `0000-00-00`, which Temporal refuses
  test('a date Temporal refuses is drawn as the server wrote it', () => {
    expect(renderCell(FieldKind.Date, '0000-00-00')).toContain('>0000-00-00<');
  });

  // a `VARCHAR` keeps the colour of a string, which a `TEXT` does not have
  test('a string still reads its kind', () => {
    expect(renderCell(FieldKind.String, 'x')).not.toBe(
      renderCell(FieldKind.Text, 'x')
    );
  });
});

describe('a value that is a colour', () => {
  test.each([FieldKind.String, FieldKind.Text])(
    'a %s column gives it to the swatch, whatever its case',
    (kind) => {
      expect(renderCell(kind, '#8a5fa8')).toContain('data-color="#8a5fa8"');
      expect(renderCell(kind, '#8A5FA8')).toContain('data-color="#8A5FA8"');
    }
  );

  test.each([
    '8a5fa8',
    '#8a5fa',
    '#8a5fa80',
    '#8a5fag',
    'in #8a5fa8',
    '#8a5fa8 ',
  ])('%j is a text', (value) => {
    expect(renderCell(FieldKind.String, value)).not.toContain('data-color');
  });
});
