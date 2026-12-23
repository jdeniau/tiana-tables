/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from 'styled-components';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { DateDisplay } from '../../configuration/dateDisplay';
import { DEFAULT_THEME } from '../../configuration/themes';
import { testables } from '../../contexts/DateDisplayContext';
import { FieldKind, type ResultField } from '../../sql/resultField';
import { tableField } from '../../sql/resultField.testing';
import type { ServerZone } from '../utils/dateZones';
import DateDisplaySwitch from './DateDisplaySwitch';

const { DateDisplayContext } = testables;

// tells React this environment wraps its updates in `act`
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

interface Segment {
  display: DateDisplay;
  zoneLabel: string | null;
  disabled: boolean;
}

const SERVER: Segment = {
  display: DateDisplay.Server,
  zoneLabel: 'UTC',
  disabled: false,
};
const UTC: Segment = {
  display: DateDisplay.Utc,
  zoneLabel: null,
  disabled: false,
};
const LOCAL: Segment = {
  display: DateDisplay.Local,
  zoneLabel: 'Europe/Paris',
  disabled: false,
};

const UTC_SERVER: ServerZone = { label: 'UTC', zone: 'UTC' };

function switchOf(
  segments: Array<Segment>,
  fields: Array<ResultField>,
  serverZone = UTC_SERVER,
  setDisplay: (display: DateDisplay) => void = () => {}
) {
  return (
    <ThemeProvider theme={DEFAULT_THEME}>
      <DateDisplayContext
        value={{
          display: DateDisplay.Server,
          segments,
          shift: null,
          serverZone,
          setDisplay,
        }}
      >
        <DateDisplaySwitch fields={fields} />
      </DateDisplayContext>
    </ThemeProvider>
  );
}

function renderSwitch(
  segments: Array<Segment>,
  fields: Array<ResultField>
): string {
  return renderToStaticMarkup(switchOf(segments, fields));
}

const DATETIME = tableField('db', 't', 'at', FieldKind.DateTime);

let unmount: () => void = () => {};

afterEach(() => {
  act(() => unmount());
  document.body.innerHTML = '';
});

/** the switch rendered with its list of zones open, the zones listed by their text */
async function openSwitch(
  segments = [SERVER, UTC, LOCAL],
  serverZone = UTC_SERVER,
  setDisplay?: (display: DateDisplay) => void
): Promise<Array<HTMLElement>> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  unmount = () => root.unmount();

  act(() =>
    root.render(switchOf(segments, [DATETIME], serverZone, setDisplay))
  );
  await act(async () => {
    container
      .querySelector('[role="combobox"]')
      ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  });

  return [
    ...document.querySelectorAll<HTMLElement>(
      '.ant-select-item-option-content > span'
    ),
  ];
}

describe('DateDisplaySwitch', () => {
  test('shows the zone in use', () => {
    expect(renderSwitch([SERVER, LOCAL], [DATETIME])).toContain(' · UTC');
  });

  test('lists each zone, the IANA name as is', async () => {
    expect(
      (await openSwitch([SERVER, LOCAL])).map(({ textContent }) => textContent)
    ).toEqual(['Server · UTC', 'Local · Europe/Paris']);
  });

  // the setter writes the configuration through IPC, which clones its arguments
  test('hands the setter the zone picked alone', async () => {
    const setDisplay = vi.fn();
    const zones = await openSwitch(
      [SERVER, UTC, LOCAL],
      UTC_SERVER,
      setDisplay
    );

    act(() => {
      zones
        .find(({ textContent }) => textContent === 'UTC')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(setDisplay.mock.calls).toEqual([[DateDisplay.Utc]]);
  });

  // a `DATE` is not converted, so it has nothing to switch
  test('is left out of a result with no date-time', () => {
    expect(
      renderSwitch([SERVER, LOCAL], [{ ...DATETIME, kind: FieldKind.Date }])
    ).toBe('');
  });

  test('is left out when every zone is the same one', () => {
    expect(renderSwitch([SERVER], [DATETIME])).toBe('');
  });
});

describe('the tooltip of a zone', () => {
  // antd opens a tooltip on hover, after its delay
  async function hover(
    label: string,
    segments = [SERVER, UTC, LOCAL],
    serverZone = UTC_SERVER
  ): Promise<string | undefined> {
    const zones = await openSwitch(segments, serverZone);

    await act(async () => {
      zones
        .find((zone) => zone.textContent?.startsWith(label))
        ?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 300));
    });

    return document.querySelector('.ant-tooltip-container')?.textContent;
  }

  // a DATETIME holds no zone: converting it takes the server's
  test("UTC and local time say they read a zoneless date-time in the server's zone", async () => {
    expect(await hover('Local')).toBe(
      'Dates with no time zone (DATETIME, timestamp) are read as the server’s time (UTC), then converted.'
    );
  });

  test("the server's time converts nothing, so it says nothing", async () => {
    expect(await hover('Server')).toBeUndefined();
  });

  // a MariaDB whose machine runs in New York names its zone `EDT`
  test("a greyed zone says why the server's zone converts nothing", async () => {
    const greyed = (segment: Segment) => ({ ...segment, disabled: true });

    expect(
      await hover(
        'Local',
        [{ ...SERVER, zoneLabel: 'EDT' }, greyed(UTC), greyed(LOCAL)],
        { label: 'EDT', zone: null }
      )
    ).toBe(
      'The server names its zone “EDT”, which gives no rules to convert dates with, summer time included. Set its time zone to a name, such as America/New_York.'
    );
  });
});
