import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import dataRouterDecorator from '../../../../.storybook/decorators/dataRouterDecorator';
import { ConnectionColorKind } from '../../../configuration/connectionColor';
import { DEFAULT_LOCALE } from '../../../configuration/locale';
import { DEFAULT_THEME } from '../../../configuration/themes';
import type { EncryptedConnectionObject } from '../../../configuration/type';
import { testables } from '../../../contexts/ConfigurationContext';
import { ConnectionContext } from '../../../contexts/ConnectionContext';
import { DatabaseEngine } from '../../../sql/engine';
import ConnectionPage from './ConnectionPage';

const { ConfigurationContext } = testables;

const LONG_PATH =
  '/home/me/Documents/projects/2026/field-notes/archive/notes.db';

const SHOP: EncryptedConnectionObject = {
  name: 'shop',
  engine: DatabaseEngine.PostgreSQL,
  slug: 'shop',
  host: 'localhost',
  port: 5432,
  user: 'postgres',
  password: '',
  database: 'shop',
  color: { kind: ConnectionColorKind.Palette, slot: 'base0B' },
  appState: {
    activeDatabase: 'public',
    configByDatabase: {
      public: {
        activeTable: 'orders',
        tables: {},
        openTables: ['orders', 'customers', 'order_lines'],
      },
    },
  },
};

const NOTES: EncryptedConnectionObject = {
  name: 'notes',
  engine: DatabaseEngine.SQLite,
  slug: 'notes',
  file: LONG_PATH,
};

/** `count` servers of a client, as a team that runs several keeps them. */
function client(name: string, count: number): Array<EncryptedConnectionObject> {
  return ['prod', 'staging', 'preprod', 'replica', 'analytics']
    .slice(0, count)
    .map((stage) => ({
      name: `${name} ${stage}`,
      engine: DatabaseEngine.MySQL,
      slug: `${name}-${stage}`.toLowerCase().replace(/\s+/g, '-'),
      host: `${stage}.${name.toLowerCase().replace(/\s+/g, '-')}.example`,
      port: 3306,
      user: 'app',
      password: '',
      group: name,
    }));
}

/** The configuration holding `connections`, its setters spied on. */
function withConnections(
  connections: Array<EncryptedConnectionObject>
): Decorator {
  return function WithConnections(Story) {
    return (
      <ConfigurationContext
        value={{
          configuration: {
            version: 1,
            theme: DEFAULT_THEME.name,
            locale: DEFAULT_LOCALE,
            connections: Object.fromEntries(
              connections.map((connection) => [connection.slug, connection])
            ),
          },
          addConnectionToConfig: (connection) => {
            action('addConnectionToConfig')(connection);
          },
          setActiveDatabase: (connectionName, value) => {
            action('setActiveDatabase')(connectionName, value);
          },
          setActiveTable: (connectionName, database, tableName) => {
            action('setActiveTable')(connectionName, database, tableName);
          },
          setPanelSize: (panel, size) => {
            action('setPanelSize')(panel, size);
          },
          setDateDisplay: (dateDisplay) => {
            action('setDateDisplay')(dateDisplay);
          },
          editConnection: (name, connection) => {
            action('editConnection')(name, connection);
          },
          deleteConnection: async (slug) => {
            action('deleteConnection')(slug);
          },
          changeLanguage: (language) => {
            action('changeLanguage')(language);
          },
        }}
      >
        <Story />
      </ConfigurationContext>
    );
  };
}

const meta: Meta<typeof ConnectionPage> = {
  component: ConnectionPage,
  decorators: [
    (Story) => (
      <div style={{ display: 'flex', height: '90vh' }}>
        <Story />
      </div>
    ),
    dataRouterDecorator,
    (Story) => (
      <ConnectionContext
        value={{
          currentConnectionSlug: null,
          connectionSlugList: [],
          addConnectionToList: async (connectionName) => {
            action('addConnectionToList')(connectionName);
          },
          closeConnection: (connectionName) => {
            action('closeConnection')(connectionName);
          },
        }}
      >
        <Story />
      </ConnectionContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ConnectionPage>;

/** The common case: a couple of connections, each telling where it was left. */
export const Few: Story = {
  decorators: [withConnections([SHOP, NOTES])],
  // a path too long for its card is cut at its start: the file name stays in view
  play: async ({ canvasElement }) => {
    // the card's link holds the whole path, shown wherever the mouse is on the card
    const link = await waitFor(() =>
      within(canvasElement).getByTitle(LONG_PATH)
    );
    const text = link.closest('.ant-card')!.querySelector('bdi');
    const address = text!.parentElement!;

    expect(text?.getBoundingClientRect().left).toBeLessThan(
      address.getBoundingClientRect().left
    );
    expect(text?.getBoundingClientRect().right).toBeLessThanOrEqual(
      address.getBoundingClientRect().right
    );

    // a click on the address opens the card, as anywhere else on it
    const { x, y, width, height } = address.getBoundingClientRect();

    expect(
      document.elementFromPoint(x + width / 2, y + height / 2)?.closest('a')
    ).toBe(link);

    // and a table kept open is a link of its own, over the card's
    const table = within(canvasElement).getByText('orders');
    const box = table.getBoundingClientRect();

    expect(
      document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    ).toBe(table);

    // the word in the foot is no link of its own: a click there opens the card
    const open = within(canvasElement).getAllByText('Open →')[0];
    const word = open.getBoundingClientRect();

    expect(
      document
        .elementFromPoint(word.x + word.width / 2, word.y + word.height / 2)
        ?.getAttribute('href')
    ).toBe('/connections/shop');
  },
};

/** A team's list: compact cards, in groups. */
export const Many: Story = {
  decorators: [
    withConnections([
      SHOP,
      NOTES,
      ...client('Client A', 5),
      ...client('Client B', 4),
      ...client('Tiana dev', 2),
    ]),
  ],
  // the keyboard goes from the filter to the cards with Tab
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cards = await waitFor(() => {
      const found = canvasElement.querySelectorAll('a[aria-busy]');

      expect(found).toHaveLength(13);

      return [...found];
    });

    canvas.getByRole('textbox').focus();
    await userEvent.tab();

    expect(document.activeElement).toBe(cards[0]);
    // and the whole card shows where it is, not the name alone
    const ring = (card: Element): string =>
      getComputedStyle(card.closest('.ant-card')!).boxShadow;

    await waitFor(() => expect(ring(cards[0])).not.toBe('none'));
    expect(ring(cards[1])).toBe('none');

    // a compact card cuts a long address inside its frame
    const notes = cards[1].closest('.ant-card')!;
    const address = notes.querySelector('bdi')!.parentElement!;

    expect(address.getBoundingClientRect().right).toBeLessThanOrEqual(
      notes.getBoundingClientRect().right
    );
  },
};

/** A digit opens its card at once; the card says so until the server answers. */
export const Pending: Story = {
  decorators: [withConnections([SHOP, NOTES])],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await waitFor(() => canvas.getByText('notes'));
    await userEvent.keyboard('2');

    await waitFor(() =>
      expect(
        canvasElement.querySelector('[aria-busy="true"]')?.textContent
      ).toBe('notes')
    );
    expect(canvas.getByText('Connecting…')).toBeVisible();
  },
};

/** Letters typed anywhere filter the list; the digits of the cards follow what is left. */
export const Filtered: Story = {
  decorators: [withConnections([SHOP, NOTES, ...client('Client A', 5)])],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await waitFor(() => canvas.getByText('notes'));
    await userEvent.keyboard('stag');

    expect(canvas.getByRole('textbox')).toHaveValue('stag');
    expect(
      [...canvasElement.querySelectorAll('a[aria-busy]')].map(
        (card) => card.textContent
      )
    ).toEqual(['Client A staging']);
    expect(canvasElement.querySelector('kbd')?.textContent).toBe('1');
  },
};

/** A connection URL pasted in the filter becomes a connection to name; the password asked when it holds none. */
export const PastedUrl: Story = {
  decorators: [withConnections([SHOP, NOTES, ...client('Client A', 5)])],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(await canvas.findByRole('textbox'));
    await userEvent.paste('postgres://app@db.lefil.example:5433/lefil');

    const card = await canvas.findByRole('article', {
      name: 'New connection from this URL',
    });

    expect(card).toHaveTextContent('app@db.lefil.example:5433/lefil');
    expect(within(card).getByLabelText('Name')).toHaveValue('db.lefil.example');
    expect(within(card).getByLabelText('Password')).toHaveValue('');
  },
};

/** The first launch: the poster, and the three ways to a first connection. */
export const FirstLaunch: Story = {
  decorators: [withConnections([])],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // the field takes a URL at once: nothing else on the page wants the keyboard
    expect(await canvas.findByLabelText('Connection URL')).toHaveFocus();
    expect(canvas.getAllByRole('link')).toHaveLength(3);
  },
};
