import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { DateDisplay } from '../../configuration/dateDisplay';
import { testables } from '../../contexts/DateDisplayContext';
import { FieldKind } from '../../sql/resultField';
import { tableField } from '../../sql/resultField.testing';
import type { DateDisplaySegment, ServerZone } from '../utils/dateZones';
import DateDisplaySwitch from './DateDisplaySwitch';
import { RegionHeader, RegionName, RegionTools } from './Style/Region';
import { RegionSegmented } from './Style/RegionSegmented';

const { DateDisplayContext } = testables;

const PUBLISHED_AT = tableField(
  'db',
  'article',
  'publie_le',
  FieldKind.DateTime
);

/** the switch where it lives, at the right of a region header, holding the zone picked */
function Demo({
  segments,
  serverZone,
}: {
  segments: Array<DateDisplaySegment>;
  serverZone: ServerZone;
}) {
  const [display, setDisplay] = useState(DateDisplay.Server);

  return (
    <DateDisplayContext
      value={{ display, segments, shift: null, serverZone, setDisplay }}
    >
      <RegionHeader>
        <RegionName>Result</RegionName>
        <RegionTools>
          <DateDisplaySwitch fields={[PUBLISHED_AT]} />
          <RegionSegmented
            value="data"
            options={[
              { label: 'Data', value: 'data' },
              { label: 'Chart', value: 'chart' },
            ]}
          />
        </RegionTools>
      </RegionHeader>
    </DateDisplayContext>
  );
}

const meta: Meta<typeof Demo> = {
  component: Demo,
  args: {
    serverZone: { label: 'Europe/Paris', zone: 'Europe/Paris' },
    segments: [
      {
        display: DateDisplay.Server,
        zoneLabel: 'Europe/Paris',
        disabled: false,
      },
      { display: DateDisplay.Utc, zoneLabel: null, disabled: false },
      {
        display: DateDisplay.Local,
        zoneLabel: 'America/New_York',
        disabled: false,
      },
    ],
  },
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof Demo>;

/** The select shows the zone in use; its list holds every zone, the IANA names as they are. */
export const ThreeZones: Story = {
  play: async ({ canvas, userEvent }) => {
    expect(canvas.getByText('Server')).toHaveTextContent(
      'Server · Europe/Paris'
    );

    await userEvent.click(canvas.getByRole('combobox', { name: 'Dates' }));
    expect(await within(document.body).findByText('Local')).toHaveTextContent(
      'Local · America/New_York'
    );
    await userEvent.click(within(document.body).getByText('UTC'));
    // the pointer leaves the option the list hid, which closes its tooltip
    await userEvent.hover(canvas.getByText('Result'));

    expect(canvas.getByText('UTC')).toBeInTheDocument();
    expect(canvas.queryByText('Server')).toBeNull();
  },
};

/** A server naming its zone `EDT` gives no rules to convert with: the other zones are greyed, and say why. */
export const UnresolvedServerZone: Story = {
  args: {
    serverZone: { label: 'EDT', zone: null },
    segments: [
      { display: DateDisplay.Server, zoneLabel: 'EDT', disabled: false },
      { display: DateDisplay.Utc, zoneLabel: null, disabled: true },
      {
        display: DateDisplay.Local,
        zoneLabel: 'America/New_York',
        disabled: true,
      },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Dates' }));
    await userEvent.hover(await within(document.body).findByText('Local'));

    expect(
      await within(document.body).findByText(/^The server names its zone “EDT”/)
    ).toBeInTheDocument();
  },
};
